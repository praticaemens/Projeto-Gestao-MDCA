from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

STATUS = ("ativa", "encerrada")

SITUACAO_COERENTE = (
    "(status = 'ativa' AND data_saida IS NULL AND motivo_saida IS NULL) "
    "OR (status = 'encerrada' AND data_saida IS NOT NULL "
    "AND motivo_saida IS NOT NULL AND length(btrim(motivo_saida)) > 0)"
)


class Matricula(Base):
    """Crianca <-> ciclo (RN05), com data de entrada e, quando sai, data de
    saida e motivo (US-16, US-18). Nunca e excluida: encerrada, continua no
    historico da crianca com o periodo em que participou.

    `origem_matricula_id` liga a matricula a anterior quando ela nasce de uma
    transferencia ou de uma rematricula (US-18, US-19).

    Uma so ATIVA por (crianca, ciclo), garantida pelo indice parcial: depois
    de sair, a crianca pode voltar ao mesmo ciclo com outra matricula.
    """

    __tablename__ = "matricula"
    __table_args__ = (
        CheckConstraint("status IN ('ativa', 'encerrada')", name="status"),
        CheckConstraint(SITUACAO_COERENTE, name="situacao"),
        CheckConstraint("data_saida >= data_entrada", name="periodo"),
        CheckConstraint("origem_matricula_id <> id", name="origem"),
        Index("ix_matricula_ciclo_id_status", "ciclo_id", "status"),
        Index("ix_matricula_crianca_id", "crianca_id"),
        Index(
            "uq_matricula_ativa_crianca_ciclo",
            "crianca_id",
            "ciclo_id",
            unique=True,
            postgresql_where=text("status = 'ativa'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    crianca_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.crianca.id"), nullable=False
    )
    ciclo_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.ciclo.id"), nullable=False
    )
    data_entrada: Mapped[date] = mapped_column(Date, nullable=False)
    data_saida: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ativa", server_default=text("'ativa'")
    )
    motivo_saida: Mapped[str | None] = mapped_column(String(500))
    origem_matricula_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("pessoas.matricula.id")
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
