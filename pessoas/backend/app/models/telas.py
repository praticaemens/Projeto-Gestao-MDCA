"""Tabelas das telas do `mdca-telas` (spec 016, migration 0009).

Uma por tela que nao tinha backend: criancas, calendario, pedidos de acesso,
fichas e atendimentos. Regras que valem para todas:

- **nada se exclui** (RN01/RN13): crianca e desativada, evento e cancelado,
  ficha e imutavel. A `pessoas_app` nao tem DELETE em nenhuma delas;
- toda escrita gera auditoria (RN09), na mesma transacao;
- a Ficha de Evolucao e conteudo psicossocial (RN08): a auditoria dela nunca
  leva as respostas (`ENTIDADE_FICHA_PSICOSSOCIAL` em services/auditoria.py).
"""

from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    String,
    Text,
    func,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.dominio import (
    MODELOS_DE_FICHA,
    PORTAIS_SOLICITAVEIS,
    StatusAtendimento,
    StatusSolicitacao,
    TipoAtendimento,
    TipoEvento,
    check_em,
)


def _criado_em() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


def _atualizado_em() -> Mapped[datetime]:
    # Mantido por gatilho (definir_atualizado_em), como em projeto e usuario.
    return mapped_column(
        DateTime(timezone=True), server_default=func.now(), server_onupdate=FetchedValue(), nullable=False
    )


class Crianca(Base):
    """O minimo que a tela pede (minimizacao, constituicao secao 1): nome,
    nascimento, responsavel e o projeto em que esta. Cada crianca fica em um
    projeto por vez — e o que a tela "Adicionar crianca ao projeto" diz.

    Spec 004 (migration 0011): a crianca pode pertencer a uma `familia`, que
    guarda os responsaveis legais e o endereco de todos os irmaos. Opcional
    para as criancas ja cadastradas pelas telas sem familia; `responsavel`
    continua sendo o nome que a tela mostra. A participacao por periodo (varios
    projetos ao mesmo tempo, historico) fica na `matricula` (spec 005)."""

    __tablename__ = "crianca"
    __table_args__ = (
        CheckConstraint("ativo OR desativada_em IS NOT NULL", name="desativacao"),
        Index("ix_crianca_projeto_id", "projeto_id"),
        Index("ix_crianca_familia_id", "familia_id"),
        # Serve a deteccao de possivel duplicidade (spec 004, US-13).
        Index("ix_crianca_nascimento", "nascimento"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    nascimento: Mapped[date] = mapped_column(Date, nullable=False)
    responsavel: Mapped[str] = mapped_column(String(200), nullable=False)
    projeto_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=True)
    familia_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("familia.id"), nullable=True)
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    desativada_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    motivo_desativacao: Mapped[str | None] = mapped_column(Text, nullable=True)
    criado_em: Mapped[datetime] = _criado_em()
    atualizado_em: Mapped[datetime] = _atualizado_em()


class Evento(Base):
    """Evento do calendario. "Excluir" na tela e cancelar: o evento sai do
    calendario e fica no historico, com quem e quando (RN09)."""

    __tablename__ = "evento"
    __table_args__ = (
        CheckConstraint(check_em("tipo", list(TipoEvento)), name="tipo"),
        Index("ix_evento_projeto_id_data", "projeto_id", "data"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    data: Mapped[date] = mapped_column(Date, nullable=False)
    titulo: Mapped[str] = mapped_column(String(200), nullable=False)
    tipo: Mapped[str] = mapped_column(String(20), nullable=False, server_default=text("'evento'"))
    projeto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=False)
    criado_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    cancelado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    criado_em: Mapped[datetime] = _criado_em()
    atualizado_em: Mapped[datetime] = _atualizado_em()


class SolicitacaoAcesso(Base):
    """Pedido de acesso a outro portal. Quem decide e o `admin`; aprovar
    concede o papel na mesma transacao."""

    __tablename__ = "solicitacao_acesso"
    __table_args__ = (
        CheckConstraint(check_em("acesso", [p.value for p in PORTAIS_SOLICITAVEIS]), name="acesso"),
        CheckConstraint(check_em("status", list(StatusSolicitacao)), name="status"),
        Index("ix_solicitacao_acesso_usuario_id", "usuario_id"),
        # Um pedido pendente por pessoa e portal — o botao da tela ja trava,
        # o banco garante.
        Index(
            "uq_solicitacao_acesso_pendente",
            "usuario_id",
            "acesso",
            unique=True,
            postgresql_where=text("status = 'Pendente'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    acesso: Mapped[str] = mapped_column(String(20), nullable=False)
    justificativa: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default=text("'Pendente'"))
    papel_concedido: Mapped[str | None] = mapped_column(String(30), nullable=True)
    decidido_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    decidido_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    criado_em: Mapped[datetime] = _criado_em()


class FichaPreenchida(Base):
    """Ficha preenchida e imutavel: sem UPDATE para a `pessoas_app`. Correcao
    e uma ficha nova."""

    __tablename__ = "ficha_preenchida"
    __table_args__ = (
        CheckConstraint(check_em("modelo", MODELOS_DE_FICHA), name="modelo"),
        Index("ix_ficha_preenchida_modelo", "modelo"),
        Index("ix_ficha_preenchida_projeto_id", "projeto_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    modelo: Mapped[str] = mapped_column(String(30), nullable=False)
    projeto_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=True)
    # Ids de criancas ou de pessoas, conforme o alvo do modelo.
    alvos: Mapped[list[int]] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    valores: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    criado_por: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    criado_em: Mapped[datetime] = _criado_em()


class Atendimento(Base):
    """So o metadado do atendimento (data, quem, tipo, situacao). A tela pede
    a crianca como "primeiro nome e iniciais" — texto livre de proposito, sem
    ligar o atendimento ao cadastro completo da crianca."""

    __tablename__ = "atendimento"
    __table_args__ = (
        CheckConstraint(check_em("tipo", list(TipoAtendimento)), name="tipo"),
        CheckConstraint(check_em("status", list(StatusAtendimento)), name="status"),
        Index("ix_atendimento_psicologo_id", "psicologo_id"),
        Index("ix_atendimento_projeto_id", "projeto_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    data: Mapped[date] = mapped_column(Date, nullable=False)
    crianca: Mapped[str] = mapped_column(String(80), nullable=False)
    psicologo_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    projeto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=False)
    tipo: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    criado_em: Mapped[datetime] = _criado_em()
    atualizado_em: Mapped[datetime] = _atualizado_em()
