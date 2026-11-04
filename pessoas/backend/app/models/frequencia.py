"""Tabelas da frequencia (spec 006): educadores do ciclo, sessoes e presencas.

RN06: presenca e sempre de uma SESSAO (data concreta de um ciclo), nunca de
um projeto generico. RN07: a data da sessao e o momento do lancamento sao
campos distintos — e o momento e gravado pelo BANCO (`criado_em` e
`atualizado_em` ficam fora do GRANT), entao a aplicacao nao consegue forjar
"lancei no dia".
"""

from datetime import date, datetime, time

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    String,
    Table,
    Time,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

STATUS_SESSAO = ("prevista", "cancelada")
STATUS_PRESENCA = ("presente", "falta", "falta_justificada")

# Conjunto reescrito inteiro (como `dia_atividade`), por isso e uma das
# poucas tabelas com DELETE para a aplicacao.
ciclo_educador = Table(
    "ciclo_educador",
    Base.metadata,
    Column("ciclo_id", BigInteger, ForeignKey("pessoas.ciclo.id"), primary_key=True),
    Column("usuario_id", BigInteger, ForeignKey("pessoas.usuario.id"), primary_key=True),
    Column(
        "criado_em",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    ),
    Index("ix_ciclo_educador_usuario_id", "usuario_id"),
    schema="pessoas",
)


class Sessao(Base):
    """Uma data concreta de atividade do ciclo (US-20). Gerada a partir da
    grade (RN12) ou criada avulsa. Nunca e excluida: feriado e `cancelada`,
    com motivo."""

    __tablename__ = "sessao"
    __table_args__ = (
        CheckConstraint("status IN ('prevista', 'cancelada')", name="status"),
        CheckConstraint("hora_fim > hora_inicio", name="horario"),
        CheckConstraint(
            "(status = 'prevista' AND motivo_cancelamento IS NULL) "
            "OR (status = 'cancelada' AND motivo_cancelamento IS NOT NULL "
            "AND length(btrim(motivo_cancelamento)) > 0)",
            name="situacao",
        ),
        UniqueConstraint("ciclo_id", "data", "hora_inicio", name="uq_sessao_ciclo_data_hora"),
        Index("ix_sessao_ciclo_id_data", "ciclo_id", "data"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ciclo_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.ciclo.id"), nullable=False
    )
    data: Mapped[date] = mapped_column(Date, nullable=False)
    hora_inicio: Mapped[time] = mapped_column(Time, nullable=False)
    hora_fim: Mapped[time] = mapped_column(Time, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="prevista", server_default=text("'prevista'")
    )
    motivo_cancelamento: Mapped[str | None] = mapped_column(String(500))
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )


class Presenca(Base):
    """Presenca, falta ou falta justificada de uma matricula numa sessao
    (US-21). `criado_em` e o primeiro lancamento e `atualizado_em` o ultimo,
    ambos pelo banco; `registrado_por_usuario_id` e quem lancou por ultimo."""

    __tablename__ = "presenca"
    __table_args__ = (
        CheckConstraint(
            "status IN ('presente', 'falta', 'falta_justificada')", name="status"
        ),
        UniqueConstraint("sessao_id", "matricula_id", name="uq_presenca_sessao_matricula"),
        Index("ix_presenca_matricula_id", "matricula_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    sessao_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.sessao.id"), nullable=False
    )
    matricula_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.matricula.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    registrado_por_usuario_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.usuario.id"), nullable=False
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
