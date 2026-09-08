from sqlalchemy import BigInteger, Column, ForeignKey, Table

from app.core.db import Base

organizacao_eixo = Table(
    "organizacao_eixo",
    Base.metadata,
    Column(
        "organizacao_id",
        BigInteger,
        ForeignKey("pessoas.organizacao.id"),
        primary_key=True,
    ),
    Column(
        "eixo_atuacao_id",
        BigInteger,
        ForeignKey("pessoas.eixo_atuacao.id"),
        primary_key=True,
    ),
    schema="pessoas",
)
