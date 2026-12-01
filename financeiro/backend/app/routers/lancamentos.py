"""Lancamentos: lista filtrada, cadastro, edicao, exclusao com "desfazer",
exportacao CSV e comprovante."""

import csv
import io
from dataclasses import replace
from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeLancar, PodeVer
from app.core.db import get_db
from app.models.dominio import TipoLancamento
from app.models.financeiro import Categoria, Comprovante, ContaFinanceira, Lancamento
from app.models.compartilhado import projeto as projeto_pessoas
from app.schemas.lancamento import (
    LancamentoCriacao,
    LancamentoEdicao,
    LancamentoSaida,
    PaginaLancamentos,
    Totais,
)
from app.services import comprovantes, lancamentos
from app.services.acesso_projeto import aplicar_escopo, exigir_projeto, escopar_filtro_projeto
from app.services.filtros import FiltrosLancamento, filtros_lancamento, so_entradas, so_saidas

router = APIRouter(prefix="/lancamentos", tags=["lancamentos"])
Db = Annotated[Session, Depends(get_db)]
Filtros = Annotated[FiltrosLancamento, Depends(filtros_lancamento)]

TAMANHO_MAXIMO = 500
LIMITE_EXPORTACAO = 50_000


def _ordenados(filtros: FiltrosLancamento):
    # Mais recente primeiro, como a tela ordena.
    return filtros.aplicar(lancamentos.base()).order_by(Lancamento.data.desc(), Lancamento.id.desc())


def _obter_autorizado(
    db: Session, usuario, lancamento_id: int, *, excluido: bool = False, escrita: bool = False
):
    condicao = Lancamento.excluido_em.is_not(None) if excluido else Lancamento.excluido_em.is_(None)
    projeto_id = db.scalar(
        select(Lancamento.projeto_id).where(Lancamento.id == lancamento_id, condicao)
    )
    if projeto_id is not None:
        exigir_projeto(usuario, projeto_id, escrita=escrita or excluido)
    lanc = lancamentos.obter(db, lancamento_id, excluido=excluido)
    if projeto_id is None:
        exigir_projeto(usuario, lanc.projeto_id, escrita=escrita or excluido)
    return lanc


def _validar_conta_no_escopo(db: Session, usuario, conta_id: int) -> None:
    linha = db.execute(
        select(ContaFinanceira.id, ContaFinanceira.projeto_id).where(ContaFinanceira.id == conta_id)
    ).first()
    if linha is not None:
        exigir_projeto(usuario, linha.projeto_id, escrita=True)


@router.get("", response_model=PaginaLancamentos)
def listar(
    usuario: PodeVer,
    db: Db,
    filtros: Filtros,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=TAMANHO_MAXIMO)] = 50,
) -> PaginaLancamentos:
    filtros = replace(
        filtros, projeto=escopar_filtro_projeto(filtros.projeto, usuario)
    )
    agregados = filtros.aplicar(
        select(
            func.count(),
            func.coalesce(func.sum(so_entradas()), 0),
            func.coalesce(func.sum(so_saidas()), 0),
        )
        .select_from(Lancamento)
        .join(Categoria, Categoria.id == Lancamento.categoria_id)
        .join(ContaFinanceira, ContaFinanceira.id == Lancamento.conta_financeira_id)
    )
    total, entradas, saidas = db.execute(agregados).one()
    itens = db.scalars(_ordenados(filtros).limit(tamanho).offset((pagina - 1) * tamanho)).unique()
    return PaginaLancamentos(
        itens=[lancamentos.saida(lanc) for lanc in itens],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
        totais=Totais(entradas=entradas, saidas=saidas, saldo=entradas - saidas),
    )


def _celula(valor: object) -> str:
    """Neutraliza injecao de formula: planilha executa celula que comeca com
    `=`, `+`, `-` ou `@`. So texto livre passa por aqui; o valor numerico
    (que pode ser negativo) e escrito direto."""
    texto = "" if valor is None else str(valor)
    return "'" + texto if texto[:1] in ("=", "+", "-", "@", "\t", "\r") else texto


@router.get("/exportar", response_class=Response, responses={200: {"content": {"text/csv": {}}}})
def exportar(usuario: PodeVer, db: Db, filtros: Filtros) -> Response:
    """CSV com os mesmos filtros da lista e as colunas da tabela da tela.
    Separador `;` e BOM: e o que o Excel em portugues abre sem perguntar."""
    filtros = replace(
        filtros, projeto=escopar_filtro_projeto(filtros.projeto, usuario)
    )
    projetos_visiveis = aplicar_escopo(
        select(projeto_pessoas.c.id, projeto_pessoas.c.nome),
        projeto_pessoas.c.id,
        usuario,
    )
    nomes_projeto = dict(db.execute(projetos_visiveis).all())
    saida = io.StringIO()
    escritor = csv.writer(saida, delimiter=";", lineterminator="\r\n")
    escritor.writerow(
        ["Data", "Descrição", "Projeto", "Conta financeira", "Categoria", "Status",
         "Fonte de recursos", "Forma de pagamento", "Fornecedor/Doador", "Valor"]
    )
    for lanc in db.scalars(_ordenados(filtros).limit(LIMITE_EXPORTACAO)).unique():
        escritor.writerow(
            [
                lanc.data.strftime("%d/%m/%Y"),
                _celula(lanc.descricao),
                _celula(nomes_projeto.get(lanc.projeto_id, "Sem projeto") if lanc.projeto_id else "Sem projeto"),
                _celula(lanc.conta.nome),
                _celula(lanc.categoria.nome),
                lanc.status,
                lanc.fonte_recurso if lanc.tipo == TipoLancamento.ENTRADA else "",
                lanc.forma_pagamento,
                _celula("" if lancamentos.e_anonimo(lanc) else lanc.contato_nome),
                f"{lancamentos.com_sinal(lanc):.2f}".replace(".", ","),
            ]
        )
    return Response(
        content="﻿" + saida.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="lancamentos.csv"'},
    )


@router.post("", response_model=LancamentoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: LancamentoCriacao, usuario: PodeLancar, db: Db) -> LancamentoSaida:
    exigir_projeto(usuario, dados.projeto_id, escrita=True)
    _validar_conta_no_escopo(db, usuario, dados.conta_financeira_id)
    return lancamentos.saida(lancamentos.criar(db, dados.model_dump(exclude_none=True), usuario))


@router.get("/{lancamento_id}", response_model=LancamentoSaida)
def obter(lancamento_id: int, usuario: PodeVer, db: Db) -> LancamentoSaida:
    lanc = _obter_autorizado(db, usuario, lancamento_id)
    return lancamentos.saida(lanc)


@router.patch("/{lancamento_id}", response_model=LancamentoSaida)
def editar(lancamento_id: int, dados: LancamentoEdicao, usuario: PodeLancar, db: Db) -> LancamentoSaida:
    lanc = _obter_autorizado(db, usuario, lancamento_id, escrita=True)
    if dados.projeto_id is not None:
        exigir_projeto(usuario, dados.projeto_id, escrita=True)
    if dados.conta_financeira_id is not None:
        _validar_conta_no_escopo(db, usuario, dados.conta_financeira_id)
    return lancamentos.saida(lancamentos.editar(db, lanc, dados.model_dump(exclude_unset=True), usuario))


@router.delete("/{lancamento_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(lancamento_id: int, usuario: PodeLancar, db: Db) -> Response:
    """Exclusao logica: some das listas e dos totais, e pode ser desfeita com
    `POST /lancamentos/{id}/restaurar` (o "desfazer" do aviso da tela)."""
    lanc = _obter_autorizado(db, usuario, lancamento_id, escrita=True)
    lancamentos.excluir(db, lanc, usuario)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{lancamento_id}/restaurar", response_model=LancamentoSaida)
def restaurar(lancamento_id: int, usuario: PodeLancar, db: Db) -> LancamentoSaida:
    lanc = _obter_autorizado(db, usuario, lancamento_id, excluido=True, escrita=True)
    return lancamentos.saida(lancamentos.restaurar(db, lanc, usuario))


# ------------------------------------------------------------------ comprovante
@router.put("/{lancamento_id}/comprovante", response_model=LancamentoSaida)
async def anexar_comprovante(
    lancamento_id: int,
    usuario: PodeLancar,
    db: Db,
    arquivo: Annotated[UploadFile, File(description="PDF, JPG ou PNG, ate 10 MB")],
) -> LancamentoSaida:
    """Envia ou substitui o comprovante (multipart, campo `arquivo`)."""
    lanc = _obter_autorizado(db, usuario, lancamento_id, escrita=True)
    await comprovantes.anexar(db, alvo=lanc, entidade="lancamento", usuario_id=usuario.id, arquivo=arquivo)
    return lancamentos.saida(lancamentos.obter(db, lancamento_id))


@router.get(
    "/{lancamento_id}/comprovante",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}, "image/jpeg": {}, "image/png": {}}}},
)
def baixar_comprovante(lancamento_id: int, usuario: PodeVer, db: Db) -> Response:
    lanc = _obter_autorizado(db, usuario, lancamento_id)
    comprovante = db.scalar(select(Comprovante).where(Comprovante.lancamento_id == lancamento_id))
    return comprovantes.resposta_download(comprovante)


@router.delete("/{lancamento_id}/comprovante", response_model=LancamentoSaida)
def remover_comprovante(lancamento_id: int, usuario: PodeLancar, db: Db) -> LancamentoSaida:
    lanc = _obter_autorizado(db, usuario, lancamento_id, escrita=True)
    comprovantes.remover(db, alvo=lanc, entidade="lancamento", usuario_id=usuario.id)
    return lancamentos.saida(lancamentos.obter(db, lancamento_id))
