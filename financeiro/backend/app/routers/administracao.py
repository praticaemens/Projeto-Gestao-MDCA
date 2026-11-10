"""Acessos ao portal financeiro e trilha de auditoria — so administracao.

Desde a migration 0002 os papeis do financeiro (`tesouraria`, `diretoria`)
moram na `usuario_papel` unica. A `financeiro_app` so consegue conceder e
revogar esses dois: a politica de RLS recusa qualquer outro, inclusive `admin`.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import and_, delete, func, insert, select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar
from app.core.db import get_db
from app.core.erros import conflito, invalido, nao_encontrado
from app.models.compartilhado import log_auditoria, papel, usuario, usuario_papel
from app.models.dominio import PapelFinanceiro
from app.schemas.cadastros import AcessoPedido, AcessoSaida, RegistroAuditoria
from app.schemas.comum import Pagina
from app.services import auditoria

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]
PAPEIS_DO_MODULO = [p.value for p in PapelFinanceiro]


def _acessos(db: Session, usuario_id: int | None = None) -> list[AcessoSaida]:
    consulta = (
        select(
            usuario.c.id.label("usuario_id"), usuario.c.nome, usuario.c.email, usuario.c.ativo,
            func.array_agg(papel.c.codigo).label("papeis"),
            func.max(usuario_papel.c.concedido_em).label("concedido_em"),
        )
        .join(usuario_papel, usuario_papel.c.usuario_id == usuario.c.id)
        .join(papel, and_(papel.c.id == usuario_papel.c.papel_id, papel.c.codigo.in_(PAPEIS_DO_MODULO)))
        .group_by(usuario.c.id, usuario.c.nome, usuario.c.email, usuario.c.ativo)
    )
    if usuario_id is not None:
        consulta = consulta.where(usuario.c.id == usuario_id)
    return [
        AcessoSaida(**{**linha._mapping, "papeis": sorted(linha.papeis)})
        for linha in db.execute(consulta.order_by(usuario.c.nome))
    ]


def _papeis_atuais(db: Session, usuario_id: int) -> list[str]:
    return sorted(
        db.scalars(
            select(papel.c.codigo)
            .join(usuario_papel, usuario_papel.c.papel_id == papel.c.id)
            .where(usuario_papel.c.usuario_id == usuario_id, papel.c.codigo.in_(PAPEIS_DO_MODULO))
        )
    )


def _ids_dos_papeis(db: Session) -> dict[str, int]:
    return dict(db.execute(select(papel.c.codigo, papel.c.id).where(papel.c.codigo.in_(PAPEIS_DO_MODULO))).all())


@router.get("/acessos", response_model=list[AcessoSaida], tags=["acessos"])
def listar_acessos(_: PodeAdministrar, db: Db) -> list[AcessoSaida]:
    return _acessos(db)


@router.put("/acessos/{usuario_id}", response_model=AcessoSaida, tags=["acessos"])
def conceder_acesso(usuario_id: int, dados: AcessoPedido, atual: PodeAdministrar, db: Db) -> AcessoSaida:
    """Define os papeis do financeiro de alguem ja cadastrado no modulo pessoas
    (substitui os atuais). `admin` nao entra aqui: e do modulo pessoas.
    Ninguem altera o proprio acesso."""
    if usuario_id == atual.id:
        raise conflito("proprio_acesso", "Voce nao pode alterar o proprio acesso.")
    ativo = db.scalar(select(usuario.c.ativo).where(usuario.c.id == usuario_id))
    if ativo is None:
        raise invalido([{"campo": "usuarioId", "erro": "Usuario nao encontrado."}])
    if not ativo:
        raise invalido([{"campo": "usuarioId", "erro": "Usuario desativado no cadastro de pessoas."}])

    antes = _papeis_atuais(db, usuario_id)
    depois = sorted({p.value for p in dados.papeis})
    ids = _ids_dos_papeis(db)
    for codigo in set(antes) - set(depois):
        db.execute(
            delete(usuario_papel).where(
                usuario_papel.c.usuario_id == usuario_id, usuario_papel.c.papel_id == ids[codigo]
            )
        )
    for codigo in set(depois) - set(antes):
        db.execute(insert(usuario_papel).values(usuario_id=usuario_id, papel_id=ids[codigo]))
    auditoria.registrar(
        db, usuario_id=atual.id, acao="conceder_acesso", entidade="usuario_papel",
        entidade_id=usuario_id, antes={"papeis": antes}, depois={"papeis": depois},
    )
    db.commit()
    return _acessos(db, usuario_id)[0]


@router.delete("/acessos/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["acessos"])
def revogar_acesso(usuario_id: int, atual: PodeAdministrar, db: Db) -> Response:
    """Tira os papeis do financeiro. Os de pessoas (inclusive `admin`) ficam."""
    if usuario_id == atual.id:
        raise conflito("proprio_acesso", "Voce nao pode alterar o proprio acesso.")
    antes = _papeis_atuais(db, usuario_id)
    if not antes:
        raise nao_encontrado("Acesso")
    ids = _ids_dos_papeis(db)
    db.execute(
        delete(usuario_papel).where(
            usuario_papel.c.usuario_id == usuario_id,
            usuario_papel.c.papel_id.in_([ids[c] for c in antes]),
        )
    )
    auditoria.registrar(
        db, usuario_id=atual.id, acao="revogar_acesso", entidade="usuario_papel",
        entidade_id=usuario_id, antes={"papeis": antes},
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/auditoria", response_model=Pagina[RegistroAuditoria], tags=["auditoria"])
def listar_auditoria(
    _: PodeAdministrar,
    db: Db,
    entidade: Annotated[str | None, Query(max_length=30)] = None,
    entidade_id: Annotated[int | None, Query()] = None,
    usuario_id: Annotated[int | None, Query()] = None,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=200)] = 50,
) -> Pagina[RegistroAuditoria]:
    """Quem alterou o que no financeiro, com valores antigos e novos. Mais
    recente primeiro. So a trilha `modulo = 'financeiro'` — a de pessoas nem
    chega: a politica de RLS a esconde da financeiro_app."""
    condicoes = [log_auditoria.c.modulo == "financeiro"]
    if entidade:
        condicoes.append(log_auditoria.c.entidade == entidade)
    if entidade_id is not None:
        condicoes.append(log_auditoria.c.entidade_id == entidade_id)
    if usuario_id is not None:
        condicoes.append(log_auditoria.c.usuario_id == usuario_id)
    total = db.scalar(select(func.count()).select_from(log_auditoria).where(*condicoes))
    linhas = db.execute(
        select(log_auditoria, usuario.c.nome.label("usuario_nome"))
        .outerjoin(usuario, usuario.c.id == log_auditoria.c.usuario_id)
        .where(*condicoes)
        .order_by(log_auditoria.c.id.desc())
        .limit(tamanho)
        .offset((pagina - 1) * tamanho)
    ).all()
    return Pagina(
        itens=[
            RegistroAuditoria(
                id=r.id, ocorrido_em=r.ocorrido_em, usuario_id=r.usuario_id, usuario_nome=r.usuario_nome,
                acao=r.acao, entidade=r.entidade, entidade_id=r.entidade_id, antes=r.antes, depois=r.depois,
            )
            for r in linhas
        ],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
    )
