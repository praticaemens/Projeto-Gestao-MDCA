"""Atendimentos da Psicologia (spec 016) — so o metadado: data, quem foi
atendido (primeiro nome e iniciais), por quem, tipo e situacao. O conteudo do
atendimento e da spec 007 e nao passa por aqui.

`psicologo` registra e ve os proprios; `admin` e `coordenacao` veem a lista
(e o que o detalhe do projeto mostra), sem alterar."""

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.telas import Atendimento
from app.models.usuario import Usuario
from app.schemas.auth import UsuarioAutenticado
from app.schemas.telas import AtendimentoCriacao
from app.services.auditoria import foto, registrar_mudanca
from app.services.escopo import ForaDoEscopo, exigir_projeto, ve_projeto

CAMPOS = ("data", "crianca", "psicologo_id", "projeto_id", "tipo", "status")


def listar(db: Session, usuario: UsuarioAutenticado) -> list[tuple[Atendimento, str]]:
    consulta = (
        select(Atendimento, Usuario.nome)
        .join(Usuario, Usuario.id == Atendimento.psicologo_id)
        .order_by(Atendimento.data.desc(), Atendimento.id.desc())
    )
    if not usuario.permissoes.gerir:
        consulta = consulta.where(Atendimento.psicologo_id == usuario.id)
    return [(a, nome) for a, nome in db.execute(consulta).all()]


def criar(db: Session, autor: UsuarioAutenticado, dados: AtendimentoCriacao) -> Atendimento:
    exigir_projeto(db, dados.projeto_id, ativo=True)
    if not ve_projeto(db, autor, dados.projeto_id):
        raise ForaDoEscopo()
    atendimento = Atendimento(
        data=dados.data or date.today(),
        crianca=dados.crianca,
        psicologo_id=autor.id,
        projeto_id=dados.projeto_id,
        tipo=dados.tipo.value,
        status=dados.status.value,
    )
    db.add(atendimento)
    db.flush()
    registrar_mudanca(db, autor.id, "criar", "atendimento", atendimento.id, depois=foto(atendimento, CAMPOS))
    return atendimento


def mudar_status(db: Session, autor: UsuarioAutenticado, atendimento_id: int, status: str) -> Atendimento:
    atendimento = db.execute(
        select(Atendimento).where(Atendimento.id == atendimento_id).with_for_update()
    ).scalar_one_or_none()
    if atendimento is None or atendimento.psicologo_id != autor.id:
        raise ForaDoEscopo()
    antes = foto(atendimento, CAMPOS)
    atendimento.status = status
    db.flush()
    registrar_mudanca(db, autor.id, "atualizar", "atendimento", atendimento.id, antes=antes, depois=foto(atendimento, CAMPOS))
    return atendimento
