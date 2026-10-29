from datetime import date, datetime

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
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# O mesmo desenho em `crianca`: ou ativo sem data/motivo, ou inativo com os
# dois. Impede "inativo sem motivo" e "ativo com data de desativacao".
# O `IS NOT NULL` explicito nao e redundante: `length(btrim(NULL)) > 0` da
# NULL, e CHECK que da NULL PASSA — inativo sem motivo entraria.
SITUACAO_COERENTE = (
    "(ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL) "
    "OR (NOT ativo AND desativado_em IS NOT NULL "
    "AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)"
)


class Responsavel(Base):
    """Responsavel legal (US-12). Pertence a FAMILIA, nao a crianca: alterar
    o contato aqui vale para todos os irmaos.

    Pessoa nao se exclui (constituicao secao 4): quem deixa de responder pela
    crianca e desativado, com data do fato e motivo (RN07).
    `documento` nao existe: nenhuma das historias usa (minimizacao).
    """

    __tablename__ = "responsavel"
    __table_args__ = (
        CheckConstraint("length(btrim(nome)) > 0", name="nome"),
        # "Forma de contato" da US-12 no banco, nao so na API.
        CheckConstraint("telefone IS NOT NULL OR email IS NOT NULL", name="contato"),
        CheckConstraint(SITUACAO_COERENTE, name="situacao"),
        Index("ix_responsavel_familia_id", "familia_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    familia_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.familia.id"), nullable=False
    )
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    # Texto livre ate a MDCA responder a pergunta em aberto #3 da spec 004.
    parentesco: Mapped[str] = mapped_column(String(50), nullable=False)
    telefone: Mapped[str | None] = mapped_column(String(30))
    # Sem UNIQUE: dois adultos da mesma familia podem dividir um e-mail.
    email: Mapped[str | None] = mapped_column(String(320))
    ativo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    desativado_em: Mapped[date | None] = mapped_column(Date)
    motivo_desativacao: Mapped[str | None] = mapped_column(String(500))
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
