from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.core.db import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

settings = get_settings()
# `.replace("%", "%%")`: o ConfigParser trata `%` como interpolacao, e uma
# senha percent-encoded na URL faria o Alembic estourar com um erro que nao
# menciona senha nem URL — justamente durante uma rotacao de credencial.
config.set_main_option(
    "sqlalchemy.url", settings.migrations_database_url.replace("%", "%%")
)

SCHEMA_DESTE_MODULO = "financeiro"


def include_name(name, type_, parent_names):
    """Restringe o autogenerate a este schema.

    **Nao remova.** Com `include_schemas=True` e sem este filtro, o Alembic
    reflete TODOS os schemas do banco — o `pessoas` (do outro time) e os
    internos do Supabase (`auth`, `storage`, `realtime`, `vault`). Como
    nenhum esta no `target_metadata`, o autogenerate os le como "tabelas
    removidas" e gera um `op.drop_table` para cada uma. O time de pessoas
    verificou isso empiricamente: 35 drops, incluindo `auth.users`. Rodar
    essa migration destruiria o projeto Supabase inteiro, dos dois modulos.
    """
    if type_ == "schema":
        return name == SCHEMA_DESTE_MODULO
    return True


def _opcoes_comuns() -> dict:
    return {
        "target_metadata": target_metadata,
        "version_table_schema": SCHEMA_DESTE_MODULO,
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
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, **_opcoes_comuns())
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
