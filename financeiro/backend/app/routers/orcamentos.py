"""Consulta e manutenção de limites anuais do Financeiro."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeLancar, PodeVer
from app.core.db import get_db
from app.core.erros import nao_encontrado
from app.models.financeiro import Orcamento
from app.schemas.orcamento import (
    AvaliacaoOrcamento,
    LancamentoOrcamentoPedido,
    LinhaOrcamento,
    OrcamentoCriacao,
    OrcamentoEdicao,
)
from app.services import orcamentos
from app.services.acesso_projeto import exigir_projeto

router = APIRouter(prefix="/orcamentos", tags=["orçamento"])
Db = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[LinhaOrcamento])
def listar(
    usuario: PodeVer,
    db: Db,
    exercicio: Annotated[int | None, Query(ge=2000, le=2100)] = None,
    projeto: Annotated[int | None, Query(gt=0)] = None,
) -> list[dict]:
    return orcamentos.listar(db, usuario, exercicio or date.today().year, projeto)


@router.post("", response_model=LinhaOrcamento, status_code=status.HTTP_201_CREATED)
def criar(dados: OrcamentoCriacao, usuario: PodeLancar, db: Db) -> dict:
    row = orcamentos.criar(db, dados.model_dump(), usuario)
    return next(x for x in orcamentos.listar(db, usuario, row.exercicio, row.projeto_id) if x["id"] == row.id)


@router.patch("/{orcamento_id}", response_model=LinhaOrcamento)
def editar(orcamento_id: int, dados: OrcamentoEdicao, usuario: PodeLancar, db: Db) -> dict:
    row = db.get(Orcamento, orcamento_id)
    if row is None:
        raise nao_encontrado("Orçamento")
    atualizado = orcamentos.editar(db, row, dados.model_dump(exclude_unset=True), usuario)
    return next(x for x in orcamentos.listar(db, usuario, atualizado.exercicio, atualizado.projeto_id)
                if x["id"] == atualizado.id)


@router.post("/avaliar-lancamento", response_model=AvaliacaoOrcamento)
def avaliar_lancamento(dados: LancamentoOrcamentoPedido, usuario: PodeVer, db: Db) -> dict:
    exigir_projeto(usuario, dados.projeto_id)
    return orcamentos.avaliar(db, dados.projeto_id, dados.categoria_id, dados.exercicio, dados.valor)

