from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    String,
    Text,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

TIPOS = ("edital_externo", "projeto_da_casa", "a_definir")


class Projeto(Base):
    """Permanente (RN03): a edicao anual e o `ciclo`. Nunca e excluido — vira
    `ativo = false` e continua referenciavel pelo financeiro, inclusive anos
    depois (../../specs/002-projetos-e-ciclos/plano.md secao 2.1).

    `eixo_atuacao_id` e FK ESCALAR, um eixo por projeto: nunca virar tabela de
    juncao, que quebraria a superficie prometida no CONTRATO-PROJETO-CICLO.md.
    """

    __tablename__ = "projeto"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('edital_externo', 'projeto_da_casa', 'a_definir')", name="tipo"
        ),
        Index("ix_projeto_eixo_atuacao_id", "eixo_atuacao_id"),
        Index("ix_projeto_responsavel_id", "responsavel_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    # VARCHAR + CHECK, nao ENUM: o terceiro tipo real ainda e desconhecido
    # (CONTEXTO_MDCA.md 5.6 #1) e precisa entrar sem ALTER TYPE.
    tipo: Mapped[str] = mapped_column(String(30), nullable=False)
    eixo_atuacao_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.eixo_atuacao.id"), nullable=False
    )
    descricao: Mapped[str | None] = mapped_column(Text)
    # US-05: quem responde pelo projeto (e quem recebe a pendencia de
    # renovacao, US-06). Obrigatorio na criacao pela API; NULL no banco so
    # para os projetos criados antes da migration 0008.
    responsavel_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("pessoas.usuario.id")
    )
    ativo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
