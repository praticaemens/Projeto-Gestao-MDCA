"""Pedidos de verba (docs/PEDIDOS_DE_VERBA.md).

| Rota                                 | quem                                   |
|--------------------------------------|----------------------------------------|
| GET  /pedidos-verba, /{id}, /categorias | quem pede (seus projetos), quem aprova (todos) |
| POST /pedidos-verba                  | coordenacao, educador, psicologo, admin (projetos de que e membro) |
| POST /pedidos-verba/{id}/cancelar    | quem pediu (ou admin), so pendente     |
| POST /pedidos-verba/{id}/aprovar     | tesouraria, diretoria, admin — cria o lancamento `A pagar` |
| POST /pedidos-verba/{id}/rejeitar    | tesouraria, diretoria, admin — motivo obrigatorio |

Ninguem decide o proprio pedido (409 `autoaprovacao`). Sem rota de exclusao.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAprovarVerba, PodePedirVerba, PodeVerPedidos
from app.core.db import get_db
from app.models.dominio import StatusPedidoVerba, TipoCategoria
from app.models.financeiro import Categoria
from app.schemas.pedido_verba import (
    CategoriaDoPedido,
    PaginaPedidosVerba,
    PedidoVerbaAprovacao,
    PedidoVerbaCriacao,
    PedidoVerbaDecisao,
    PedidoVerbaSaida,
)
from app.services import pedidos_verba as servico

router = APIRouter(prefix="/pedidos-verba", tags=["pedidos de verba"])
Db = Annotated[Session, Depends(get_db)]


@router.get("", response_model=PaginaPedidosVerba)
def listar(
    usuario: PodeVerPedidos,
    db: Db,
    situacao: Annotated[StatusPedidoVerba | None, Query(alias="status")] = None,
    projeto: Annotated[int | None, Query(gt=0)] = None,
    meus: bool = False,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=100)] = 20,
) -> dict:
    return servico.listar(
        db, usuario, status_=situacao, projeto_id=projeto, meus=meus, pagina=pagina, tamanho=tamanho
    )


@router.get("/categorias", response_model=list[CategoriaDoPedido])
def categorias(_: PodeVerPedidos, db: Db) -> list[Categoria]:
    """As categorias que um pedido pode usar (saida, ativas). Rota propria
    porque `GET /categorias` exige o portal (`ver`), e quem pede nao o tem."""
    return list(
        db.scalars(
            select(Categoria)
            .where(Categoria.tipo == TipoCategoria.SAIDA, Categoria.ativa.is_(True))
            .order_by(Categoria.nome)
        )
    )


@router.post("", response_model=PedidoVerbaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: PedidoVerbaCriacao, usuario: PodePedirVerba, db: Db) -> dict:
    return servico.saida(db, servico.criar(db, usuario, dados.model_dump()))


@router.get("/{pedido_id}", response_model=PedidoVerbaSaida)
def obter(pedido_id: int, usuario: PodeVerPedidos, db: Db) -> dict:
    return servico.saida(db, servico.obter_visivel(db, usuario, pedido_id))


@router.post("/{pedido_id}/cancelar", response_model=PedidoVerbaSaida)
def cancelar(pedido_id: int, dados: PedidoVerbaDecisao, usuario: PodeVerPedidos, db: Db) -> dict:
    return servico.saida(db, servico.cancelar(db, usuario, pedido_id, dados.motivo))


@router.post("/{pedido_id}/aprovar", response_model=PedidoVerbaSaida)
def aprovar(pedido_id: int, dados: PedidoVerbaAprovacao, usuario: PodeAprovarVerba, db: Db) -> dict:
    return servico.saida(db, servico.aprovar(db, usuario, pedido_id, dados.model_dump()))


@router.post("/{pedido_id}/rejeitar", response_model=PedidoVerbaSaida)
def rejeitar(pedido_id: int, dados: PedidoVerbaDecisao, usuario: PodeAprovarVerba, db: Db) -> dict:
    return servico.saida(db, servico.rejeitar(db, usuario, pedido_id, dados.motivo))
