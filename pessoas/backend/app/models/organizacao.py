from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Identity,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Organizacao(Base):
    """Linha unica (a MDCA) — ver plano.md 001 secao 2.2 para o padrao
    singleton (CHECK + UNIQUE em `singleton`). Nunca criar uma segunda
    linha via codigo; US-01 so faz UPDATE nesta."""

    __tablename__ = "organizacao"
    __table_args__ = (
        CheckConstraint("singleton", name="ck_organizacao_singleton"),
        CheckConstraint(
            "capacidade_maxima_atendimento > 0",
            name="ck_organizacao_capacidade_positiva",
        ),
        UniqueConstraint("singleton", name="uq_organizacao_singleton"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    capacidade_maxima_atendimento: Mapped[int] = mapped_column(Integer, nullable=False)
    horario_funcionamento: Mapped[str | None] = mapped_column(String(200))
    singleton: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
