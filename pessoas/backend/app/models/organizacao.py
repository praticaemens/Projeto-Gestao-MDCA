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
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Organizacao(Base):
    """Linha unica (a MDCA) — ver plano.md 001 secao 2.2 para o padrao
    singleton (CHECK + UNIQUE em `singleton`). Nunca criar uma segunda
    linha via codigo; US-01 so faz UPDATE nesta."""

    __tablename__ = "organizacao"
    # Nomes CURTOS de proposito: a naming_convention de core/db.py ja prefixa
    # com "ck_<tabela>_". Passar o nome completo aqui produzia
    # `ck_organizacao_ck_organizacao_singleton` (o token %(constraint_name)s
    # interpola o que for passado). Corrigido pela migration 0003.
    __table_args__ = (
        CheckConstraint("singleton", name="singleton"),
        CheckConstraint(
            "capacidade_maxima_atendimento > 0",
            name="capacidade_positiva",
        ),
        UniqueConstraint("singleton", name="uq_organizacao_singleton"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    capacidade_maxima_atendimento: Mapped[int] = mapped_column(Integer, nullable=False)
    horario_funcionamento: Mapped[str | None] = mapped_column(String(200))
    # server_default (nao so `default=`): `default` e Python-side, so vale via
    # ORM. O banco tem DEFAULT true (migration 0001) — sem declarar aqui, os
    # dois lados descrevem schemas diferentes e um autogenerate com
    # compare_server_default=True proporia remover o DEFAULT do banco.
    singleton: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    # onupdate: sem isto o campo fica eternamente igual a `criado_em` e mente
    # em tela — US-01 (PATCH /organizacao) e uma atualizacao de verdade.
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
