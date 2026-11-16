"""Atendimentos da Psicologia (spec 016) — so o metadado. `psicologo`
registra e altera os proprios; admin e coordenacao so leem a lista."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAtender, UsuarioLogado
from app.core.db import get_db
from app.core.erros import erro, invalido, nao_encontrado
from app.models.telas import Atendimento
from app.schemas.telas import AtendimentoCriacao, AtendimentoEdicao, AtendimentoSaida
from app.services import atendimentos as servico
from app.services.escopo import ForaDoEscopo, ProjetoNaoEncontrado

router = APIRouter(tags=["atendimentos"])
Db = Annotated[Session, Depends(get_db)]


def _saida(a: Atendimento, psicologo: str) -> AtendimentoSaida:
    return AtendimentoSaida(
        id=a.id, data=a.data, crianca=a.crianca, psicologo_id=a.psicologo_id, psicologo=psicologo,
        projeto_id=a.projeto_id, tipo=a.tipo, status=a.status,
    )


@router.get("/atendimentos", response_model=list[AtendimentoSaida])
def listar(usuario: UsuarioLogado, db: Db) -> list[AtendimentoSaida]:
    if not (usuario.permissoes.atender or usuario.permissoes.gerir):
        raise erro(status.HTTP_403_FORBIDDEN, "sem_permissao", "Atendimentos sao restritos a psicologia.")
    return [_saida(a, nome) for a, nome in servico.listar(db, usuario)]


@router.post("/atendimentos", response_model=AtendimentoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: AtendimentoCriacao, usuario: PodeAtender, db: Db) -> AtendimentoSaida:
    try:
        atendimento = servico.criar(db, usuario, dados)
    except ProjetoNaoEncontrado:
        raise invalido([{"campo": "projetoId", "erro": "Projeto inexistente ou inativo."}]) from None
    except ForaDoEscopo:
        raise nao_encontrado("Projeto") from None
    db.commit()
    db.refresh(atendimento)
    return _saida(atendimento, usuario.nome)


@router.patch("/atendimentos/{atendimento_id}", response_model=AtendimentoSaida)
def editar(atendimento_id: int, dados: AtendimentoEdicao, usuario: PodeAtender, db: Db) -> AtendimentoSaida:
    try:
        atendimento = servico.mudar_status(db, usuario, atendimento_id, dados.status.value)
    except ForaDoEscopo:
        raise nao_encontrado("Atendimento") from None
    db.commit()
    db.refresh(atendimento)
    return _saida(atendimento, usuario.nome)
