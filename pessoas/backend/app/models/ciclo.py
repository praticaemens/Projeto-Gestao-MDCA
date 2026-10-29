from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    Integer,
    SmallInteger,
    String,
    func,
    select,
    text,
)
from sqlalchemy.orm import Mapped, aliased, column_property, mapped_column

from app.core.db import Base

STATUS = ("planejado", "em_execucao", "encerrado")


class Ciclo(Base):
    """Edicao anual de um projeto (RN03). Renovar um projeto cria um ciclo
    novo apontando para o anterior em `renovacao_de_ciclo_id` (RN04) — a
    continuidade e essa referencia, nunca o ano.

    Sem UNIQUE (projeto_id, ano) de proposito: pergunta em aberto #1 da spec —
    ninguem confirmou se a MDCA roda duas turmas do mesmo projeto no ano.
    """

    __tablename__ = "ciclo"
    __table_args__ = (
        CheckConstraint(
            "status IN ('planejado', 'em_execucao', 'encerrado')", name="status"
        ),
        CheckConstraint("data_fim >= data_inicio", name="vigencia"),
        CheckConstraint("vagas > 0", name="vagas"),
        # Sanidade de digitacao, nao regra de negocio: barra `ano = 20255`.
        CheckConstraint("ano BETWEEN 2000 AND 2100", name="ano"),
        CheckConstraint("renovacao_de_ciclo_id <> id", name="renovacao"),
        Index("ix_ciclo_projeto_id", "projeto_id"),
        Index("ix_ciclo_status", "status"),
        # RN04/US-07: um ciclo e renovado no maximo uma vez — a continuidade
        # e uma cadeia, nao uma arvore. Indice parcial: NULL (ciclo que nao
        # renova ninguem) pode repetir a vontade.
        Index(
            "uq_ciclo_renovacao_de_ciclo_id",
            "renovacao_de_ciclo_id",
            unique=True,
            postgresql_where=text("renovacao_de_ciclo_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    projeto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.projeto.id"), nullable=False
    )
    ano: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    data_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    data_fim: Mapped[date] = mapped_column(Date, nullable=False)
    vagas: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="planejado",
        server_default=text("'planejado'"),
    )
    renovacao_de_ciclo_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("pessoas.ciclo.id")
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

    if TYPE_CHECKING:
        # column_property atribuida no fim do arquivo (precisa da classe pronta).
        foi_renovado: bool

    @property
    def pendente_renovacao(self) -> bool:
        """US-06: encerrado e ainda sem ciclo que o continue."""
        return self.status == "encerrado" and not self.foi_renovado


# Definido fora da classe porque precisa da classe pronta para o alias.
_renovador = aliased(Ciclo)
Ciclo.foi_renovado = column_property(  # type: ignore[assignment]
    select(_renovador.id).where(_renovador.renovacao_de_ciclo_id == Ciclo.id).exists()
)
