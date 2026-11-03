"""Acessos ao portal financeiro e trilha de auditoria — so administracao."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar
from app.core.db import get_db
from app.core.erros import conflito, invalido, nao_encontrado
from app.models.financeiro import AcessoUsuario, LogAuditoria
from app.models.pessoas import usuario
from app.schemas.cadastros import AcessoPedido, AcessoSaida, RegistroAuditoria
from app.schemas.comum import Pagina
from app.services import auditoria

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]


def _acessos(db: Session, usuario_id: int | None = None) -> list[AcessoSaida]:
    consulta = select(
        AcessoUsuario.usuario_id, AcessoUsuario.papel, AcessoUsuario.concedido_em,
        usuario.c.nome, usuario.c.email, usuario.c.ativo,
    ).join(usuario, usuario.c.id == AcessoUsuario.usuario_id)
    if usuario_id is not None:
        consulta = consulta.where(AcessoUsuario.usuario_id == usuario_id)
    return [AcessoSaida(**linha._mapping) for linha in db.execute(consulta.order_by(usuario.c.nome))]


@router.get("/acessos", response_model=list[AcessoSaida], tags=["acessos"])
def listar_acessos(_: PodeAdministrar, db: Db) -> list[AcessoSaida]:
    return _acessos(db)


@router.put("/acessos/{usuario_id}", response_model=AcessoSaida, tags=["acessos"])
def conceder_acesso(usuario_id: int, dados: AcessoPedido, atual: PodeAdministrar, db: Db) -> AcessoSaida:
    """Concede ou troca o papel de alguem ja cadastrado no modulo pessoas.
    Ninguem altera o proprio acesso: e como se perde o ultimo admin."""
    if usuario_id == atual.id:
        raise conflito("proprio_acesso", "Voce nao pode alterar o proprio acesso.")
    ativo = db.scalar(select(usuario.c.ativo).where(usuario.c.id == usuario_id))
    if ativo is None:
        raise invalido([{"campo": "usuarioId", "erro": "Usuario nao encontrado."}])
    if not ativo:
        raise invalido([{"campo": "usuarioId", "erro": "Usuario desativado no cadastro de pessoas."}])

    acesso = db.get(AcessoUsuario, usuario_id)
    antes = {"papel": acesso.papel} if acesso else None
    if acesso is None:
        acesso = AcessoUsuario(usuario_id=usuario_id, papel=dados.papel, concedido_por=atual.id)
        db.add(acesso)
    else:
        acesso.papel, acesso.concedido_por, acesso.concedido_em = dados.papel, atual.id, func.now()
    db.flush()
    auditoria.registrar(
        db, usuario_id=atual.id, acao="conceder_acesso", entidade="acesso_usuario",
        entidade_id=usuario_id, antes=antes, depois={"papel": str(dados.papel)},
    )
    db.commit()
    return _acessos(db, usuario_id)[0]


@router.delete("/acessos/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["acessos"])
def revogar_acesso(usuario_id: int, atual: PodeAdministrar, db: Db) -> Response:
    if usuario_id == atual.id:
        raise conflito("proprio_acesso", "Voce nao pode alterar o proprio acesso.")
    acesso = db.get(AcessoUsuario, usuario_id)
    if acesso is None:
        raise nao_encontrado("Acesso")
    auditoria.registrar(
        db, usuario_id=atual.id, acao="revogar_acesso", entidade="acesso_usuario",
        entidade_id=usuario_id, antes={"papel": acesso.papel},
    )
    db.delete(acesso)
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
    """Quem alterou o que, com valores antigos e novos. Mais recente primeiro."""
    condicoes = []
    if entidade:
        condicoes.append(LogAuditoria.entidade == entidade)
    if entidade_id is not None:
        condicoes.append(LogAuditoria.entidade_id == entidade_id)
    if usuario_id is not None:
        condicoes.append(LogAuditoria.usuario_id == usuario_id)
    total = db.scalar(select(func.count()).select_from(LogAuditoria).where(*condicoes))
    linhas = db.execute(
        select(LogAuditoria, usuario.c.nome)
        .outerjoin(usuario, usuario.c.id == LogAuditoria.usuario_id)
        .where(*condicoes)
        .order_by(LogAuditoria.id.desc())
        .limit(tamanho)
        .offset((pagina - 1) * tamanho)
    ).all()
    return Pagina(
        itens=[
            RegistroAuditoria(
                id=r.id, ocorrido_em=r.ocorrido_em, usuario_id=r.usuario_id, usuario_nome=nome,
                acao=r.acao, entidade=r.entidade, entidade_id=r.entidade_id, antes=r.antes, depois=r.depois,
            )
            for r, nome in linhas
        ],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
    )
