from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    FetchedValue,
    Identity,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Familia(Base):
    """Nucleo familiar (US-12). Irmaos penduram na MESMA familia, e e por isso
    que o contato do responsavel muda num lugar so para todos os filhos.

    Nunca e excluida (constituicao secao 4) e, por ora, nao tem estado
    ativo/inativo — pergunta em aberto #5 da spec 004.
    `observacoes` nao existe de proposito: texto livre sobre familia
    vulneravel, sem uso declarado, retido por 20 anos (minimizacao).
    """

    __tablename__ = "familia"
    __table_args__ = (
        CheckConstraint("length(btrim(nome_referencia)) > 0", name="nome_referencia"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    # Como a coordenacao chama a familia ("Familia Souza"). Nao e documento.
    nome_referencia: Mapped[str] = mapped_column(String(200), nullable=False)
    # Texto livre e opcional ate a MDCA responder a pergunta em aberto #2.
    endereco: Mapped[str | None] = mapped_column(String(300))
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
