from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

PAPEIS_NO_PROJETO = ("coordenador", "educador", "membro", "fiscal", "leitura")


class ProjetoMembro(Base):
    """Quem participa de cada projeto, e em que papel. Veio do schema `public`
    montado no Supabase (2026-11-10). **Ainda sem rota nem spec**: a tabela
    existe para o modelo ficar igual ao do banco; a regra de uso (quem pode
    incluir, se restringe o que a pessoa ve) e da spec que a adotar."""

    __tablename__ = "projeto_membro"
    __table_args__ = (
        CheckConstraint(
            "papel IN ('coordenador', 'educador', 'membro', 'fiscal', 'leitura')", name="papel"
        ),
        Index("ix_projeto_membro_usuario_id", "usuario_id"),
    )

    projeto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("projeto.id"), primary_key=True
    )
    usuario_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("usuario.id"), primary_key=True
    )
    papel: Mapped[str] = mapped_column(
        String(20), server_default=text("'membro'"), nullable=False
    )
    adicionado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    adicionado_por: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("usuario.id"), nullable=True
    )
