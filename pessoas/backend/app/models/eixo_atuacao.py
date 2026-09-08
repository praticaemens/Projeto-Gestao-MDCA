from sqlalchemy import BigInteger, Identity, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class EixoAtuacao(Base):
    """Vocabulario compartilhado de eixo de atuacao. Nao e uma US isolada —
    ver plano.md 001 secao 2.1 para o porque desta tabela existir aqui."""

    __tablename__ = "eixo_atuacao"
    __table_args__ = (UniqueConstraint("codigo", name="uq_eixo_atuacao_codigo"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo: Mapped[str] = mapped_column(String(30), nullable=False)
    nome: Mapped[str] = mapped_column(String(80), nullable=False)
