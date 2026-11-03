from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401  (registra as tabelas no metadata)
from app.core.config import get_settings
from app.core.db import SCHEMA, Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

settings = get_settings()
# `%` -> `%%`: o ConfigParser interpreta `%`, e uma senha percent-encoded
# quebraria o Alembic com erro que nao fala de senha.
config.set_main_option("sqlalchemy.url", settings.migrations_database_url.replace("%", "%%"))


def include_name(name, type_, parent_names):
    """Restringe o autogenerate ao schema `financeiro`.

    **Nao remova.** Sem este filtro o Alembic reflete `pessoas` (do outro
    time) e os schemas internos do Supabase, le todos como "tabelas
    removidas" e gera um `drop_table` para cada uma — 35 drops, verificado
    pelo time de pessoas. Rodar isso destroi o projeto Supabase inteiro.
    """
    if type_ == "schema":
        return name == SCHEMA
    return True


def _opcoes_comuns() -> dict:
    return {
        "target_metadata": target_metadata,
        "version_table_schema": SCHEMA,
        "include_schemas": True,
        "include_name": include_name,
    }


def run_migrations_offline() -> None:
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        **_opcoes_comuns(),
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}), prefix="sqlalchemy.", poolclass=pool.NullPool
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, **_opcoes_comuns())
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
