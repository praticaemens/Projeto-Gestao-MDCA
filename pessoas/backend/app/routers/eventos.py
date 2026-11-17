"""Calendario (spec 016). Le quem ve criancas (o calendario e dos projetos);
cria e cancela admin, coordenacao ou quem e membro do projeto do evento.
"Excluir" e cancelar; desfazer e reativar."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeVerCriancas
from app.core.db import get_db
from app.core.erros import erro, invalido, nao_encontrado
from app.schemas.telas import EventoCriacao, EventoSaida
from app.services import eventos as servico
from app.services.escopo import ForaDoEscopo, ProjetoNaoEncontrado

router = APIRouter(tags=["calendario"])
Db = Annotated[Session, Depends(get_db)]

SEM_PERMISSAO = erro(
    status.HTTP_403_FORBIDDEN, "sem_permissao", "So a coordenacao ou a equipe do projeto mexe nos eventos dele."
)


@router.get("/eventos", response_model=list[EventoSaida])
def listar(
    usuario: PodeVerCriancas,
    db: Db,
    de: Annotated[date | None, Query()] = None,
    ate: Annotated[date | None, Query()] = None,
) -> list[EventoSaida]:
    return [EventoSaida.model_validate(e) for e in servico.listar(db, usuario, de, ate)]


@router.post("/eventos", response_model=EventoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: EventoCriacao, usuario: PodeVerCriancas, db: Db) -> EventoSaida:
    try:
        evento = servico.criar(db, usuario, dados)
    except ProjetoNaoEncontrado:
        raise invalido([{"campo": "projetoId", "erro": "Projeto inexistente ou inativo."}]) from None
    except servico.SemPermissaoNoProjeto:
        raise SEM_PERMISSAO from None
    db.commit()
    db.refresh(evento)
    return EventoSaida.model_validate(evento)


def _definir(evento_id: int, cancelado: bool, usuario, db: Session) -> EventoSaida:
    try:
        evento = servico.definir_cancelado(db, usuario, evento_id, cancelado)
    except ForaDoEscopo:
        raise nao_encontrado("Evento") from None
    except servico.SemPermissaoNoProjeto:
        raise SEM_PERMISSAO from None
    db.commit()
    db.refresh(evento)
    return EventoSaida.model_validate(evento)


@router.post("/eventos/{evento_id}/cancelar", response_model=EventoSaida)
def cancelar(evento_id: int, usuario: PodeVerCriancas, db: Db) -> EventoSaida:
    return _definir(evento_id, True, usuario, db)


@router.post("/eventos/{evento_id}/reativar", response_model=EventoSaida)
def reativar(evento_id: int, usuario: PodeVerCriancas, db: Db) -> EventoSaida:
    return _definir(evento_id, False, usuario, db)
