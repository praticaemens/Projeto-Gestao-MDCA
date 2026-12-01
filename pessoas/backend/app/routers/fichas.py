"""Fichas (spec 016). Sem PATCH nem DELETE: ficha preenchida e imutavel.
Quem le o que esta em `app/services/fichas.py` (Ficha de Evolucao: RN08)."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodePreencherFichas
from app.core.db import get_db
from fastapi import status as http

from app.core.erros import erro, invalido, nao_encontrado
from app.schemas.telas import FichaCriacao, FichaSaida
from app.services import fichas as servico
from app.services.escopo import ForaDoEscopo, ProjetoNaoEncontrado

router = APIRouter(tags=["fichas"])
Db = Annotated[Session, Depends(get_db)]


@router.get("/fichas", response_model=list[FichaSaida])
def listar(usuario: PodePreencherFichas, db: Db) -> list[FichaSaida]:
    return [FichaSaida.model_validate(f) for f in servico.listar(db, usuario)]


@router.post("/fichas", response_model=FichaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: FichaCriacao, usuario: PodePreencherFichas, db: Db) -> FichaSaida:
    try:
        ficha = servico.criar(db, usuario, dados)
    except servico.AlvoInvalido as e:
        db.rollback()
        raise invalido([{"campo": "alvos", "erro": str(e)}], str(e)) from None
    except (ForaDoEscopo, ProjetoNaoEncontrado):
        db.rollback()
        raise nao_encontrado("Projeto ou alvo") from None
    except servico.SoPsicologia:
        # 403 e nao 404: o 404 do escopo esconde a EXISTENCIA de um projeto ou
        # alvo. Aqui nao ha o que esconder — o modelo de ficha veio do proprio
        # pedido, e a pessoa precisa saber que o perfil dela nao escreve isso.
        db.rollback()
        raise erro(
            http.HTTP_403_FORBIDDEN,
            "sem_permissao",
            "Ficha de evolucao e preenchida pela psicologia.",
        ) from None
    db.commit()
    db.refresh(ficha)
    return FichaSaida.model_validate(ficha)
