from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    ForeignKey,
    SmallInteger,
    Table,
    func,
)

from app.core.db import Base

usuario_papel = Table(
    "usuario_papel",
    Base.metadata,
    Column(
        "usuario_id", BigInteger, ForeignKey("pessoas.usuario.id"), primary_key=True
    ),
    Column("papel_id", SmallInteger, ForeignKey("pessoas.papel.id"), primary_key=True),
    Column(
        "concedido_em",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    ),
    schema="pessoas",
)
# Concessao/revogacao de papel: sempre um INSERT/DELETE atomico por linha,
# via services/usuarios.py::conceder_papel/revogar_papel — nunca um
# "substituir conjunto completo" (ver plano.md 001 secao 2.6, item 1).
