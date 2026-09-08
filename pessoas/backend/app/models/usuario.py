from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Identity,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Usuario(Base):
    """Ver plano.md 001 secao 2.5. `email` e unico por `lower(trim(email))`
    (indice de expressao — normalizacao NFC+lower+trim acontece em
    app/core/security.py::normalizar_email, o indice e so a garantia de
    ultima linha). `senha_hash` nunca aparece em log_auditoria.detalhes_json
    (ver app/services/auditoria.py::CAMPOS_NUNCA_LOGADOS)."""

    __tablename__ = "usuario"
    __table_args__ = (
        Index("uq_usuario_email", text("lower(trim(email))"), unique=True),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    senha_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
