"""Pedidos de acesso a outro portal (spec 016). Qualquer pessoa logada pede
para si e ve os proprios pedidos; o `admin` ve todos e decide."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar, UsuarioLogado
from app.core.db import get_db
from app.core.erros import conflito, invalido, nao_encontrado
from app.models.telas import SolicitacaoAcesso
from app.models.usuario import Usuario
from app.schemas.telas import Aprovacao, SolicitacaoCriacao, SolicitacaoSaida
from app.services import solicitacoes as servico
from app.services import usuarios

router = APIRouter(tags=["solicitacoes"])
Db = Annotated[Session, Depends(get_db)]


def _saida(pedido: SolicitacaoAcesso, usuario: Usuario) -> SolicitacaoSaida:
    return SolicitacaoSaida(
        id=pedido.id, usuario_id=usuario.id, nome=usuario.nome, email=usuario.email, acesso=pedido.acesso,
        justificativa=pedido.justificativa, status=pedido.status, papel_concedido=pedido.papel_concedido,
        criado_em=pedido.criado_em,
    )


@router.get("/solicitacoes", response_model=list[SolicitacaoSaida])
def listar(usuario: UsuarioLogado, db: Db) -> list[SolicitacaoSaida]:
    return [_saida(p, u) for p, u in servico.listar(db, usuario)]


@router.post("/solicitacoes", response_model=SolicitacaoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: SolicitacaoCriacao, usuario: UsuarioLogado, db: Db) -> SolicitacaoSaida:
    try:
        pedido = servico.criar(db, usuario, dados)
    except servico.PedidoPendenteJaExiste:
        db.rollback()
        raise conflito("pedido_pendente", "Voce ja tem um pedido pendente para este portal.") from None
    db.commit()
    db.refresh(pedido)
    return _saida(pedido, db.get(Usuario, usuario.id))


def _decidir(pedido_id: int, aprovar: bool, papel: str | None, autor, db: Session) -> SolicitacaoSaida:
    try:
        pedido = servico.decidir(db, autor, pedido_id, aprovar=aprovar, papel=papel)
    except servico.PedidoNaoEncontrado:
        raise nao_encontrado("Pedido") from None
    except servico.PedidoJaDecidido:
        raise conflito("pedido_ja_decidido", "Este pedido ja foi decidido.") from None
    except servico.PapelForaDoPortal:
        raise invalido([{"campo": "papel", "erro": "Esse papel nao abre o portal pedido."}]) from None
    except usuarios.OperacaoConcorrente:
        db.rollback()
        raise conflito("operacao_concorrente", "Outra alteracao estava em andamento. Tente de novo.") from None
    db.commit()
    db.refresh(pedido)
    return _saida(pedido, db.get(Usuario, pedido.usuario_id))


@router.post("/solicitacoes/{pedido_id}/aprovar", response_model=SolicitacaoSaida)
def aprovar(pedido_id: int, autor: PodeAdministrar, db: Db, dados: Aprovacao | None = None) -> SolicitacaoSaida:
    return _decidir(pedido_id, True, dados.papel if dados else None, autor, db)


@router.post("/solicitacoes/{pedido_id}/recusar", response_model=SolicitacaoSaida)
def recusar(pedido_id: int, autor: PodeAdministrar, db: Db) -> SolicitacaoSaida:
    return _decidir(pedido_id, False, None, autor, db)
