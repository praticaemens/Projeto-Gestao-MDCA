"""Pedidos de acesso a outro portal (spec 016). Quem pede e o proprio
usuario; quem decide e o `admin`. Aprovar concede o papel na MESMA transacao
— se a concessao falhar, o pedido continua pendente."""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.dominio import PAPEIS_POR_PORTAL, PAPEL_PADRAO_DO_PORTAL, Portal, StatusSolicitacao
from app.models.telas import SolicitacaoAcesso
from app.models.usuario import Usuario
from app.schemas.auth import UsuarioAutenticado
from app.schemas.telas import SolicitacaoCriacao
from app.services import usuarios
from app.services.auditoria import foto, registrar_mudanca

CAMPOS = ("acesso", "status", "papel_concedido")


class PedidoPendenteJaExiste(Exception):
    pass


class PedidoNaoEncontrado(Exception):
    pass


class PedidoJaDecidido(Exception):
    pass


class PapelForaDoPortal(Exception):
    pass


def listar(db: Session, usuario: UsuarioAutenticado) -> list[tuple[SolicitacaoAcesso, Usuario]]:
    consulta = (
        select(SolicitacaoAcesso, Usuario)
        .join(Usuario, Usuario.id == SolicitacaoAcesso.usuario_id)
        .order_by(SolicitacaoAcesso.criado_em.desc(), SolicitacaoAcesso.id.desc())
    )
    if not usuario.permissoes.administrar:
        consulta = consulta.where(SolicitacaoAcesso.usuario_id == usuario.id)
    return [(s, u) for s, u in db.execute(consulta).all()]


def criar(db: Session, autor: UsuarioAutenticado, dados: SolicitacaoCriacao) -> SolicitacaoAcesso:
    # INSERT so com as colunas concedidas (GRANT por coluna, migration 0009);
    # ON CONFLICT no indice unico parcial: o segundo pedido pendente nao entra.
    novo_id = db.execute(
        pg_insert(SolicitacaoAcesso)
        .values(usuario_id=autor.id, acesso=dados.acesso, justificativa=dados.justificativa or None)
        .on_conflict_do_nothing(
            index_elements=["usuario_id", "acesso"], index_where=SolicitacaoAcesso.status == "Pendente"
        )
        .returning(SolicitacaoAcesso.id)
    ).scalar_one_or_none()
    if novo_id is None:
        raise PedidoPendenteJaExiste()
    pedido = db.get(SolicitacaoAcesso, novo_id)
    registrar_mudanca(db, autor.id, "solicitar_acesso", "solicitacao_acesso", pedido.id, depois=foto(pedido, CAMPOS))
    return pedido


def decidir(
    db: Session, autor: UsuarioAutenticado, pedido_id: int, *, aprovar: bool, papel: str | None = None
) -> SolicitacaoAcesso:
    pedido = db.execute(
        select(SolicitacaoAcesso).where(SolicitacaoAcesso.id == pedido_id).with_for_update()
    ).scalar_one_or_none()
    if pedido is None:
        raise PedidoNaoEncontrado()
    if pedido.status != StatusSolicitacao.PENDENTE:
        raise PedidoJaDecidido()
    antes = foto(pedido, CAMPOS)
    if aprovar:
        portal = Portal(pedido.acesso)
        papel = papel or PAPEL_PADRAO_DO_PORTAL[portal]
        if papel not in PAPEIS_POR_PORTAL[portal]:
            raise PapelForaDoPortal()
        usuarios.conceder_papel(db, autor_id=autor.id, usuario_id=pedido.usuario_id, papel_codigo=papel)
        pedido.papel_concedido = papel
    pedido.status = StatusSolicitacao.APROVADO if aprovar else StatusSolicitacao.RECUSADO
    pedido.decidido_por = autor.id
    pedido.decidido_em = datetime.now(UTC)
    db.flush()
    registrar_mudanca(
        db, autor.id, "aprovar_acesso" if aprovar else "recusar_acesso", "solicitacao_acesso", pedido.id,
        antes=antes, depois=foto(pedido, CAMPOS),
    )
    return pedido
