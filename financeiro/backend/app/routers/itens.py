"""Inventario, bens patrimoniais, baixa, comprovantes e patrimonio total (E1: US 7-12)."""

from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar, PodeLancar, PodeVer
from app.core.db import get_db
from app.models.dominio import StatusItem, TipoItem
from app.models.financeiro import Categoria, Comprovante, Item, Lancamento
from app.schemas.item import (
    ItemBaixa,
    ItemCriacao,
    ItemEdicao,
    ItemSaida,
    PaginaItens,
    ResumoPatrimonio,
)
from app.services import comprovantes, itens
from app.services.acesso_projeto import exigir_projeto, escopar_filtro_projeto
from app.services.filtros import ler_projeto

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]


def _obter_autorizado(db: Session, usuario, item_id: int, *, escrita: bool = False) -> Item:
    projeto_id = db.scalar(select(Item.projeto_id).where(Item.id == item_id))
    if projeto_id is not None:
        exigir_projeto(usuario, projeto_id, escrita=escrita)
    item = itens.obter(db, item_id)
    if projeto_id is None:
        exigir_projeto(usuario, item.projeto_id, escrita=escrita)
    return item


def _validar_lancamento_no_escopo(db: Session, usuario, lancamento_id: int | None) -> None:
    if lancamento_id is None:
        return
    linha = db.execute(
        select(Lancamento.id, Lancamento.projeto_id).where(Lancamento.id == lancamento_id)
    ).first()
    if linha is not None:
        exigir_projeto(usuario, linha.projeto_id, escrita=True)


@router.get("/itens", response_model=PaginaItens, tags=["inventario"])
def listar_itens(
    usuario: PodeVer,
    db: Db,
    tipo: Annotated[TipoItem | None, Query()] = None,
    categoria_id: Annotated[int | None, Query()] = None,
    projeto: Annotated[str | None, Query(description="id, 'geral' ou 'todos'")] = None,
    status_item: Annotated[StatusItem | None, Query(alias="status")] = None,
    busca: Annotated[str | None, Query(max_length=100)] = None,
    referencia: Annotated[date | None, Query(description="data base da depreciacao")] = None,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=500)] = 50,
) -> PaginaItens:
    filtro_projeto = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    busca_limpa = (busca or "").strip() or None
    consulta_base = itens.aplicar_filtros(
        itens.base(),
        tipo=tipo,
        categoria_id=categoria_id,
        filtro_projeto=filtro_projeto,
        status=status_item,
        busca=busca_limpa,
    )
    agregado = itens.aplicar_filtros(
        select(
            func.count(),
            func.coalesce(func.sum(Item.quantidade * Item.valor_unitario), 0),
        )
        .select_from(Item)
        .join(Categoria, Categoria.id == Item.categoria_id),
        tipo=tipo,
        categoria_id=categoria_id,
        filtro_projeto=filtro_projeto,
        status=status_item,
        busca=busca_limpa,
    )
    total, valor_total_filtrado = db.execute(agregado).one()
    registros = db.scalars(
        consulta_base.order_by(Item.data_aquisicao.desc(), Item.id.desc())
        .limit(tamanho)
        .offset((pagina - 1) * tamanho)
    ).unique()
    return PaginaItens(
        itens=[itens.saida(i, referencia=referencia) for i in registros],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
        valor_total_filtrado=Decimal(valor_total_filtrado),
    )


@router.post("/itens", response_model=ItemSaida, status_code=status.HTTP_201_CREATED, tags=["inventario"])
def criar_item(dados: ItemCriacao, usuario: PodeLancar, db: Db) -> ItemSaida:
    exigir_projeto(usuario, dados.projeto_id, escrita=True)
    _validar_lancamento_no_escopo(db, usuario, dados.lancamento_id)
    return itens.saida(itens.criar(db, dados.model_dump(exclude_none=True), usuario))


@router.get("/itens/{item_id}", response_model=ItemSaida, tags=["inventario"])
def obter_item(
    item_id: int,
    usuario: PodeVer,
    db: Db,
    referencia: Annotated[date | None, Query(description="data base da depreciacao")] = None,
) -> ItemSaida:
    item = _obter_autorizado(db, usuario, item_id)
    return itens.saida(item, referencia=referencia)


@router.patch("/itens/{item_id}", response_model=ItemSaida, tags=["inventario"])
def editar_item(item_id: int, dados: ItemEdicao, usuario: PodeLancar, db: Db) -> ItemSaida:
    item = _obter_autorizado(db, usuario, item_id, escrita=True)
    if "projeto_id" in dados.model_fields_set:
        exigir_projeto(usuario, dados.projeto_id, escrita=True)
    if "lancamento_id" in dados.model_fields_set:
        _validar_lancamento_no_escopo(db, usuario, dados.lancamento_id)
    return itens.saida(itens.editar(db, item, dados.model_dump(exclude_unset=True), usuario))


@router.post("/itens/{item_id}/baixa", response_model=ItemSaida, tags=["inventario"])
def baixar_item(item_id: int, dados: ItemBaixa, usuario: PodeAdministrar, db: Db) -> ItemSaida:
    item = _obter_autorizado(db, usuario, item_id, escrita=True)
    return itens.saida(itens.baixar(db, item, dados.model_dump(exclude_none=True), usuario))


@router.put("/itens/{item_id}/comprovante", response_model=ItemSaida, tags=["inventario"])
async def anexar_comprovante(
    item_id: int,
    usuario: PodeLancar,
    db: Db,
    arquivo: Annotated[UploadFile, File(description="PDF, JPG ou PNG, ate 10 MB")],
) -> ItemSaida:
    item = _obter_autorizado(db, usuario, item_id, escrita=True)
    await comprovantes.anexar(db, alvo=item, entidade="item", usuario_id=usuario.id, arquivo=arquivo)
    return itens.saida(itens.obter(db, item_id))


@router.get(
    "/itens/{item_id}/comprovante",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}, "image/jpeg": {}, "image/png": {}}}},
    tags=["inventario"],
)
def baixar_comprovante(item_id: int, usuario: PodeVer, db: Db) -> Response:
    _obter_autorizado(db, usuario, item_id)
    comprovante = db.scalar(select(Comprovante).where(Comprovante.item_id == item_id))
    return comprovantes.resposta_download(comprovante)


@router.delete("/itens/{item_id}/comprovante", response_model=ItemSaida, tags=["inventario"])
def remover_comprovante(item_id: int, usuario: PodeLancar, db: Db) -> ItemSaida:
    item = _obter_autorizado(db, usuario, item_id, escrita=True)
    comprovantes.remover(db, alvo=item, entidade="item", usuario_id=usuario.id)
    return itens.saida(itens.obter(db, item_id))


@router.get("/patrimonio/resumo", response_model=ResumoPatrimonio, tags=["patrimonio"])
def patrimonio_resumo(
    usuario: PodeVer,
    db: Db,
    projeto: Annotated[str | None, Query(description="id, 'geral' ou 'todos'")] = None,
    referencia: Annotated[date | None, Query(description="data base da depreciacao")] = None,
) -> ResumoPatrimonio:
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    return itens.resumo_patrimonio(db, filtro, referencia=referencia)
