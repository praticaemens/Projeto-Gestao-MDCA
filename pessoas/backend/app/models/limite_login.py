from datetime import datetime

from sqlalchemy import DateTime, Index, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class LimiteLogin(Base):
    """Contador atomico de rate limit de login (nao e log_auditoria — nao e
    RN09, nao tem retencao de 20 anos). Ver plano.md 001 secao 2.8: o
    incremento e sempre um UPSERT unico (INSERT ... ON CONFLICT DO UPDATE
    ... RETURNING contador), nunca um SELECT COUNT seguido de INSERT."""

    __tablename__ = "limite_login"
    __table_args__ = (Index("ix_limite_login_janela", "janela_inicio"),)

    chave: Mapped[str] = mapped_column(String(80), primary_key=True)
    janela_inicio: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), primary_key=True
    )
    # server_default e o que realmente vale aqui: o incremento e SQL cru
    # (UPSERT), nao passa pelo ORM, entao depende do DEFAULT do banco — e o
    # banco tem (migration 0001). Sem declarar, os dois lados divergem.
    contador: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
