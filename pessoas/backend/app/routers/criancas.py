"""Criancas (spec 016). Ler: quem ve criancas, filtrado pelos projetos de que
e membro (admin e coordenacao veem todas). Escrever: admin e coordenacao.
Sem rota de exclusao (RN01): `PATCH {ativo: false, motivo}` desativa."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeGerir, PodeVerCriancas
from app.core.db import get_db
from app.core.erros import invalido, nao_encontrado
from app.schemas.telas import CriancaCriacao, CriancaEdicao, CriancaSaida
from app.services import criancas as servico
from app.services.escopo import ForaDoEscopo, ProjetoNaoEncontrado

router = APIRouter(tags=["criancas"])
Db = Annotated[Session, Depends(get_db)]


def _projeto_invalido(db: Session):
    db.rollback()
    return invalido([{"campo": "projetoId", "erro": "Projeto inexistente ou inativo."}])


@router.get("/criancas", response_model=list[CriancaSaida])
def listar(
    usuario: PodeVerCriancas, db: Db, incluir_inativas: Annotated[bool, Query(alias="incluirInativas")] = False
) -> list[CriancaSaida]:
    return [CriancaSaida.model_validate(c) for c in servico.listar(db, usuario, incluir_inativas=incluir_inativas)]


@router.post("/criancas", response_model=CriancaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: CriancaCriacao, usuario: PodeGerir, db: Db) -> CriancaSaida:
    try:
        crianca = servico.criar(db, usuario, dados)
    except ProjetoNaoEncontrado:
        raise _projeto_invalido(db) from None
    db.commit()
    db.refresh(crianca)
    return CriancaSaida.model_validate(crianca)


@router.patch("/criancas/{crianca_id}", response_model=CriancaSaida)
def editar(crianca_id: int, dados: CriancaEdicao, usuario: PodeGerir, db: Db) -> CriancaSaida:
    try:
        crianca = servico.editar(db, usuario, crianca_id, dados)
    except ForaDoEscopo:
        raise nao_encontrado("Crianca") from None
    except ProjetoNaoEncontrado:
        raise _projeto_invalido(db) from None
    db.commit()
    db.refresh(crianca)
    return CriancaSaida.model_validate(crianca)
