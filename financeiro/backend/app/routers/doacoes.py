"""Consulta privada de entradas classificadas como doações."""

import csv
import io
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeVer
from app.core.db import get_db
from app.models.dominio import FormaPagamento
from app.schemas.doacao import PaginaDoacoes
from app.services import doacoes
from app.services.acesso_projeto import escopar_filtro_projeto

router = APIRouter(prefix="/doacoes", tags=["doacoes"])
Db = Annotated[Session, Depends(get_db)]


def _filtros(
    projeto: str | None = None,
    inicio: date | None = None,
    fim: date | None = None,
    doador: Annotated[str | None, Query(description="pessoa, instituicao, anonimo ou nao_informado")] = None,
    valor_minimo: Annotated[Decimal | None, Query(ge=0)] = None,
    valor_maximo: Annotated[Decimal | None, Query(ge=0)] = None,
    pagamento: FormaPagamento | None = None,
) -> doacoes.FiltroDoacoes:
    return doacoes.filtros_doacoes(
        projeto=projeto, inicio=inicio, fim=fim, doador=doador,
        valor_minimo=valor_minimo, valor_maximo=valor_maximo, pagamento=pagamento,
    )


def _autorizados(filtros: doacoes.FiltroDoacoes, usuario: PodeVer) -> doacoes.FiltroDoacoes:
    from dataclasses import replace

    return replace(filtros, projeto=escopar_filtro_projeto(filtros.projeto, usuario))


@router.get("", response_model=PaginaDoacoes)
def listar(
    usuario: PodeVer,
    db: Db,
    filtros: Annotated[doacoes.FiltroDoacoes, Depends(_filtros)],
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=500)] = 50,
) -> PaginaDoacoes:
    filtros = _autorizados(filtros, usuario)
    return doacoes.listar(db, usuario, filtros, pagina=pagina, tamanho=tamanho)


def _celula(valor: object) -> str:
    texto = "" if valor is None else str(valor)
    return "'" + texto if texto[:1] in ("=", "+", "-", "@", "\t", "\r") else texto


@router.get("/exportar", response_class=Response, responses={200: {"content": {"text/csv": {}}}})
def exportar(
    usuario: PodeVer,
    db: Db,
    filtros: Annotated[doacoes.FiltroDoacoes, Depends(_filtros)],
) -> Response:
    filtros = _autorizados(filtros, usuario)
    identificar = "admin" in usuario.papeis or "tesouraria" in usuario.papeis
    saida = io.StringIO()
    escritor = csv.writer(saida, delimiter=";", lineterminator="\r\n")
    escritor.writerow(["Data", "Projeto", "Categoria", "Descrição", "Forma de pagamento", "Tipo de doador", "Doador", "Documento", "Valor"])
    for lanc in doacoes.selecionar_csv(db, usuario, filtros):
        tipo = lanc.tipo_doador or "nao_informado"
        identificavel = identificar and tipo != "anonimo" and not lanc.doador_anonimo
        escritor.writerow([
            lanc.data.strftime("%d/%m/%Y"),
            lanc.projeto_id,
            _celula(lanc.categoria.nome),
            _celula("Doação anônima" if tipo == "anonimo" or lanc.doador_anonimo else lanc.descricao),
            lanc.forma_pagamento,
            tipo,
            _celula(lanc.contato_nome if identificavel else ""),
            _celula(lanc.contato_documento if identificavel else ""),
            f"{Decimal(lanc.valor):.2f}".replace(".", ","),
        ])
    return Response(
        content="\ufeff" + saida.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="doacoes.csv"'},
    )
