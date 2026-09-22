from datetime import datetime, time

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    SmallInteger,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class DiaAtividade(Base):
    """Dia da semana e horario em que um ciclo ocorre (RN12). As sessoes da
    spec 004 sao geradas a partir daqui.

    `dia_semana` segue ISO 8601 (1 = segunda ... 7 = domingo), que e o que
    `EXTRACT(ISODOW FROM data)` devolve — assim a geracao de sessoes compara
    sem conversao. "0 ou 1 para segunda?" e o tipo de detalhe que vira bug
    silencioso, por isso esta escrito.

    Sem `atualizado_em`: a grade e reescrita (DELETE + INSERT), nao editada —
    e por isso esta e a unica tabela da spec com DELETE para a aplicacao.
    """

    __tablename__ = "dia_atividade"
    __table_args__ = (
        CheckConstraint("dia_semana BETWEEN 1 AND 7", name="dia_semana"),
        CheckConstraint("hora_fim > hora_inicio", name="horario"),
        UniqueConstraint(
            "ciclo_id",
            "dia_semana",
            "hora_inicio",
            name="uq_dia_atividade_ciclo_dia_hora",
        ),
        Index("ix_dia_atividade_ciclo_id", "ciclo_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ciclo_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.ciclo.id"), nullable=False
    )
    dia_semana: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    hora_inicio: Mapped[time] = mapped_column(Time, nullable=False)
    hora_fim: Mapped[time] = mapped_column(Time, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
