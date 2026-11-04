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

APROVACOES_EXTERNAS = ("nao_depende", "aguardando", "aprovada", "dispensada")
STATUS = ("aguardando", "admitido", "encerrado")

# Cada status carrega exatamente o que lhe cabe. O `IS NOT NULL` explicito no
# motivo nao e redundante: `length(btrim(NULL)) > 0` da NULL, e CHECK que da
# NULL passa (o mesmo defeito que o teste da spec 004 pegou).
SITUACAO_COERENTE = (
    "(status = 'aguardando' AND crianca_id IS NULL AND admitido_em IS NULL "
    "AND encerrado_em IS NULL AND motivo_encerramento IS NULL) "
    "OR (status = 'admitido' AND crianca_id IS NOT NULL AND admitido_em IS NOT NULL "
    "AND encerrado_em IS NULL AND motivo_encerramento IS NULL) "
    "OR (status = 'encerrado' AND crianca_id IS NULL AND admitido_em IS NULL "
    "AND encerrado_em IS NOT NULL AND motivo_encerramento IS NOT NULL "
    "AND length(btrim(motivo_encerramento)) > 0)"
)


class FilaEspera(Base):
    """Candidato a vaga (US-09). Deliberadamente enxuto e separado de
    `crianca` (RN02): para a fila, o nome basta — decisao do cliente,
    alinhada a minimizacao da LGPD. Vira `crianca` so na promocao explicita.

    `aprovacao_externa = 'aguardando'` (ex.: CRAS) nao impede a fila nem a
    promocao, mas bloqueia a MATRICULA (RN11, spec 005).

    Nunca e excluido (constituicao secao 4): quem desiste e encerrado com
    data e motivo.
    """

    __tablename__ = "fila_espera"
    __table_args__ = (
        CheckConstraint("length(btrim(nome)) > 0", name="nome"),
        CheckConstraint(
            "aprovacao_externa IN ('nao_depende', 'aguardando', 'aprovada', 'dispensada')",
            name="aprovacao_externa",
        ),
        CheckConstraint("status IN ('aguardando', 'admitido', 'encerrado')", name="status"),
        CheckConstraint(SITUACAO_COERENTE, name="situacao"),
        Index("ix_fila_espera_status_entrou_em", "status", "entrou_em"),
        # Uma crianca vem de no maximo um candidato.
        Index(
            "uq_fila_espera_crianca_id",
            "crianca_id",
            unique=True,
            postgresql_where=text("crianca_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    # Texto livre (telefone ou e-mail): dado de quem ainda nao e atendido.
    contato_responsavel: Mapped[str | None] = mapped_column(String(200))
    projeto_interesse_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("pessoas.projeto.id")
    )
    entrou_em: Mapped[date] = mapped_column(Date, nullable=False)
    aprovacao_externa: Mapped[str] = mapped_column(
        String(20), nullable=False, default="nao_depende", server_default=text("'nao_depende'")
    )
    aprovacao_externa_em: Mapped[date | None] = mapped_column(Date)
    aprovacao_externa_obs: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="aguardando", server_default=text("'aguardando'")
    )
    crianca_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("pessoas.crianca.id"))
    admitido_em: Mapped[date | None] = mapped_column(Date)
    encerrado_em: Mapped[date | None] = mapped_column(Date)
    motivo_encerramento: Mapped[str | None] = mapped_column(String(500))
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
