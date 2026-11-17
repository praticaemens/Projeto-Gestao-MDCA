from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    FetchedValue,
    Identity,
    String,
    UniqueConstraint,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Usuario(Base):
    """Ver plano.md 001 secao 2.5. A coluna `email` guarda a forma ja
    normalizada (app/core/security.py::normalizar_email): ASCII, minuscula,
    dominio em punycode. O banco recusa qualquer outra (CHECK abaixo,
    migration 0004) — por isso a unicidade e
    um UNIQUE simples. `senha_hash` nunca aparece em
    log_auditoria.detalhes_json (app/services/auditoria.py::CAMPOS_NUNCA_LOGADOS)."""

    __tablename__ = "usuario"
    # Mesmo texto da migration 0004 — ela e a fonte; migration nao importa
    # model. Nome curto: a naming_convention prefixa "ck_usuario_".
    __table_args__ = (
        UniqueConstraint("email", name="uq_usuario_email"),
        CheckConstraint(
            r"email = lower(email)"
            r" AND length(email) <= 254"
            r" AND email ~ '^[a-z0-9!#$%&''*+/=?^_`{|}~.-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'"
            r" AND email !~ '^\.' AND email !~ '\.\.' AND email !~ '\.@'",
            name="email_normalizado",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    senha_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # server_default alem de `default=`: ver comentario equivalente em
    # organizacao.py — `default` sozinho nao existe no banco.
    ativo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    # Opcional, so para o aniversario no calendario (migration 0009).
    nascimento: Mapped[date | None] = mapped_column(Date, nullable=True)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    # Mantido por trigger no banco (migration 0004), nao pelo ORM: um UPDATE
    # em SQL cru tambem precisa atualizar o campo. FetchedValue avisa o ORM
    # de que o valor muda no servidor. pessoas_app nao pode escrever nesta
    # coluna (privilegio por coluna, mesma migration).
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
