"""Sessao e metadata deste modulo.

Desde a migration 0002 o financeiro mora no schema `public`, ao lado do modulo
pessoas (CONTRATO-PROJETO-CICLO.md, 2026-11-10). O que separa o que e de cada
time deixou de ser o schema e passou a ser a lista `TABELAS_DO_MODULO`: e por
ela que o autogenerate do Alembic decide o que pode tocar. Ha teste que falha
se uma tabela do Base nao estiver nela, ou se estiver uma de pessoas.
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

# Sem `schema=`: o Alembic reflete o schema padrao como `None`, e um
# `schema="public"` explicito criaria diferenca onde nao ha.
metadata = MetaData(naming_convention=NAMING_CONVENTION)

# Tabelas DESTE modulo no `public`. Tabela fora desta lista (as de pessoas em
# `app/models/compartilhado.py`, as do Supabase) nunca entra numa migration
# daqui. Tabela nova do financeiro entra aqui no mesmo PR que a cria.
TABELAS_DO_MODULO = frozenset({
    "categoria", "conta_financeira", "lancamento", "comprovante", "orcamento", "item",
    "mapeamento_categoria_publica", "snapshot_transparencia", "pedido_verba",
})


class Base(DeclarativeBase):
    metadata = metadata


settings = get_settings()
# hide_parameters: sem isso a mensagem de um erro de banco leva os parametros
# do comando (nome de doador, descricao) para o log.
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
