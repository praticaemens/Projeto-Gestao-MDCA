from sqlalchemy import Identity, SmallInteger, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Papel(Base):
    """Lista fechada (constituicao secao 10, docs/PERSONAS.md). As 4 linhas
    sao seed da migration 0001 — nenhuma rota de API cria/edita/exclui
    `papel`. Ver plano.md 001 secao 2.4."""

    __tablename__ = "papel"
    __table_args__ = (UniqueConstraint("codigo", name="uq_papel_codigo"),)

    id: Mapped[int] = mapped_column(
        SmallInteger, Identity(always=True), primary_key=True
    )
    codigo: Mapped[str] = mapped_column(String(30), nullable=False)
    descricao: Mapped[str] = mapped_column(String(200), nullable=False)
