from collections.abc import Generator

from sqlalchemy import MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

# Fixada ANTES da primeira migration (plano.md 001, secao 1) — sem isso o
# autogenerate do Alembic cria nomes de constraint/indice dificeis de
# referenciar em migrations futuras.
NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

metadata = MetaData(schema="pessoas", naming_convention=NAMING_CONVENTION)


class Base(DeclarativeBase):
    metadata = metadata


settings = get_settings()
engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    """Uma Session por requisicao. E esta mesma Session que o helper de
    auditoria (services/auditoria.py::registrar) recebe como parametro —
    e o que garante a escrita de negocio e o registro de auditoria caindo
    na mesma transacao (plano.md 001, secao 5)."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
