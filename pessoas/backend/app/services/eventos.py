"""Eventos do calendario (spec 016). "Excluir" e cancelar: o evento some do
calendario e fica no historico. Desfazer e reativar."""

from datetime import UTC, date, datetime

from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from app.auth.permissoes import ve_tudo
from app.models.telas import Evento
from app.schemas.auth import UsuarioAutenticado
from app.schemas.telas import EventoCriacao
from app.services.auditoria import foto, registrar_mudanca
from app.services.escopo import ForaDoEscopo, exigir_projeto, projetos_visiveis, ve_projeto

CAMPOS = ("data", "titulo", "projeto_id", "cancelado_em")


class SemPermissaoNoProjeto(Exception):
    pass


def _pode_editar(db: Session, usuario: UsuarioAutenticado, projeto_id: int) -> bool:
    """Coordenacao e admin em qualquer projeto; quem e membro, no seu."""
    return ve_tudo(usuario.papeis) or ve_projeto(db, usuario, projeto_id)


def listar(db: Session, usuario: UsuarioAutenticado, de: date | None, ate: date | None) -> list[Evento]:
    consulta = select(Evento).where(Evento.cancelado_em.is_(None)).order_by(Evento.data, Evento.id)
    if de:
        consulta = consulta.where(Evento.data >= de)
    if ate:
        consulta = consulta.where(Evento.data <= ate)
    visiveis = projetos_visiveis(db, usuario)
    if visiveis is not None:
        consulta = consulta.where(Evento.projeto_id.in_(visiveis or {-1}))
    return list(db.scalars(consulta))


def criar(db: Session, autor: UsuarioAutenticado, dados: EventoCriacao) -> Evento:
    exigir_projeto(db, dados.projeto_id, ativo=True)
    if not _pode_editar(db, autor, dados.projeto_id):
        raise SemPermissaoNoProjeto()
    # INSERT so com as colunas concedidas (GRANT por coluna, migration 0009):
    # o ORM mandaria `cancelado_em = NULL` junto e o banco recusaria.
    novo_id = db.execute(
        insert(Evento)
        .values(data=dados.data, titulo=dados.titulo, projeto_id=dados.projeto_id, criado_por=autor.id)
        .returning(Evento.id)
    ).scalar_one()
    evento = db.get(Evento, novo_id)
    registrar_mudanca(db, autor.id, "criar", "evento", evento.id, depois=foto(evento, CAMPOS))
    return evento


def definir_cancelado(db: Session, autor: UsuarioAutenticado, evento_id: int, cancelado: bool) -> Evento:
    evento = db.execute(select(Evento).where(Evento.id == evento_id).with_for_update()).scalar_one_or_none()
    if evento is None or not ve_projeto(db, autor, evento.projeto_id):
        raise ForaDoEscopo()
    if not _pode_editar(db, autor, evento.projeto_id):
        raise SemPermissaoNoProjeto()
    if (evento.cancelado_em is not None) == cancelado:
        return evento
    antes = foto(evento, CAMPOS)
    evento.cancelado_em = datetime.now(UTC) if cancelado else None
    db.flush()
    registrar_mudanca(
        db, autor.id, "cancelar" if cancelado else "reativar", "evento", evento.id,
        antes=antes, depois=foto(evento, CAMPOS),
    )
    return evento
