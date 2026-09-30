"""Sessao e metadata deste modulo.

**`schema="financeiro"` e a linha mais importante do arquivo.** Ela e o que
garante que nenhum model deste modulo crie tabela no schema `pessoas`, que e
do outro time — regra do `CLAUDE.md` da raiz e do
`../../CONTRATO-PROJETO-CICLO.md`.
"""

from collections.abc import Generator

from sqlalchemy import MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

metadata = MetaData(schema="financeiro", naming_convention=NAMING_CONVENTION)


class Base(DeclarativeBase):
    metadata = metadata


settings = get_settings()
# hide_parameters: sem isso a mensagem de um erro de banco carrega os
# parametros do comando para o log.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    hide_parameters=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
