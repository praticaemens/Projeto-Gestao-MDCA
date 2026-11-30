"""Criancas (spec 016). Ler: quem ve criancas, filtrado pelos projetos de que
e membro (admin e coordenacao veem todas). Escrever: admin e coordenacao.
Sem rota de exclusao (RN01): `PATCH {ativo: false, motivo}` desativa.

Spec 004: `familiaId` (opcional) e o aviso de possivel duplicidade (409
`possivel_duplicidade`, com os ids parecidos em `detalhes`). A ficha completa
da crianca (familia, responsaveis, matriculas) e `GET /criancas/{id}`, em
routers/familias.py."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeGerir, PodeVerCriancas
from app.core.db import get_db
from app.core.erros import invalido, nao_encontrado
from app.schemas.telas import CriancaCriacao, CriancaEdicao, CriancaSaida
from app.services import criancas as servico
from app.services import familias, matriculas
from app.services.escopo import ForaDoEscopo, ProjetoNaoEncontrado

router = APIRouter(tags=["criancas"])
Db = Annotated[Session, Depends(get_db)]


def _projeto_invalido(db: Session):
    db.rollback()
    return invalido([{"campo": "projetoId", "erro": "Projeto inexistente ou inativo."}])


@contextmanager
def _regras_da_spec_004(db: Session) -> Iterator[None]:
    """Erros das regras da spec 004 e da 005 no envelope do contrato."""
    try:
        yield
    except familias.PossivelDuplicidade as erro:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": erro.codigo,
                "mensagem": str(erro),
                "detalhes": [{"criancaId": ident} for ident in erro.ids],
            },
        ) from None
    except (familias.ErroDeCadastro, matriculas.ErroDeMatricula) as erro:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"codigo": erro.codigo, "mensagem": str(erro)},
        ) from None


@router.get("/criancas", response_model=list[CriancaSaida])
def listar(
    usuario: PodeVerCriancas, db: Db, incluir_inativas: Annotated[bool, Query(alias="incluirInativas")] = False
) -> list[CriancaSaida]:
    return [CriancaSaida.model_validate(c) for c in servico.listar(db, usuario, incluir_inativas=incluir_inativas)]


@router.post("/criancas", response_model=CriancaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: CriancaCriacao, usuario: PodeGerir, db: Db) -> CriancaSaida:
    try:
        with _regras_da_spec_004(db):
            crianca = servico.criar(db, usuario, dados)
    except ProjetoNaoEncontrado:
        raise _projeto_invalido(db) from None
    db.commit()
    db.refresh(crianca)
    return CriancaSaida.model_validate(crianca)


@router.patch("/criancas/{crianca_id}", response_model=CriancaSaida)
def editar(crianca_id: int, dados: CriancaEdicao, usuario: PodeGerir, db: Db) -> CriancaSaida:
    try:
        with _regras_da_spec_004(db):
            crianca = servico.editar(db, usuario, crianca_id, dados)
    except ForaDoEscopo:
        raise nao_encontrado("Crianca") from None
    except ProjetoNaoEncontrado:
        raise _projeto_invalido(db) from None
    db.commit()
    db.refresh(crianca)
    return CriancaSaida.model_validate(crianca)
