"""Gestão autenticada de rótulos e leitura pública dos snapshots agregados."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar
from app.core.db import get_db
from app.core.erros import erro
from app.schemas.transparencia import (
    MapeamentoPublicoEntrada,
    MapeamentoPublicoSaida,
    ResultadoPublicacao,
    TransparenciaPublica,
)
from app.services import transparencia

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]


@router.get("/transparencia/publica", response_model=TransparenciaPublica, tags=["transparencia pública"])
def obter_transparencia_publica(db: Db) -> dict:
    """Origem pública sem sessão, limitada aos snapshots aprovados."""
    return transparencia.ler_publicacao(db)


@router.get(
    "/transparencia/categorias",
    response_model=list[MapeamentoPublicoSaida],
    tags=["transparencia"],
)
def listar_mapeamentos(_: PodeAdministrar, db: Db) -> list[dict]:
    return transparencia.listar_mapeamentos(db)


@router.put(
    "/transparencia/categorias/{categoria_id}",
    response_model=MapeamentoPublicoSaida,
    tags=["transparencia"],
)
def salvar_mapeamento(
    categoria_id: int, dados: MapeamentoPublicoEntrada, _: PodeAdministrar, db: Db
) -> dict:
    return transparencia.salvar_mapeamento(db, categoria_id, dados.rotulo_publico)


@router.delete(
    "/transparencia/categorias/{categoria_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["transparencia"],
)
def remover_mapeamento(categoria_id: int, _: PodeAdministrar, db: Db) -> Response:
    transparencia.remover_mapeamento(db, categoria_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/transparencia/publicar",
    response_model=ResultadoPublicacao,
    tags=["transparencia"],
)
def publicar_agora(_: PodeAdministrar, db: Db) -> dict:
    """Reprocessamento administrativo para manutenção; o job diário usa o mesmo serviço."""
    try:
        return transparencia.publicar_snapshots(db)
    except transparencia.MapeamentoPublicoAusente as ausente:
        db.rollback()
        raise erro(
            status.HTTP_409_CONFLICT,
            "categoria_sem_rotulo_publico",
            "A publicação foi mantida sem alterações. Existem categorias sem rótulo público.",
            detalhes=[{"categoriaId": categoria_id} for categoria_id in sorted(ausente.categorias)],
        ) from None
