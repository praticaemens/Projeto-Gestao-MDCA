from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401  (registra as tabelas no metadata)
from app.core.config import get_settings
from app.core.db import TABELAS_DO_MODULO, Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

settings = get_settings()
# `%` -> `%%`: o ConfigParser interpreta `%`, e uma senha percent-encoded
# quebraria o Alembic com erro que nao fala de senha.
config.set_main_option("sqlalchemy.url", settings.migrations_database_url.replace("%", "%%"))


# Tabela de versao deste modulo no `public`. A de pessoas e a
# `alembic_version_pessoas`: com um nome so, os dois historicos disputariam a
# mesma linha.
TABELA_DE_VERSAO = "alembic_version_financeiro"


def include_name(name, type_, parent_names):
    """Restringe o autogenerate as tabelas DESTE modulo.

    **Nao remova.** Desde a migration 0002 os dois modulos dividem o `public`.
    Sem uma lista, o autogenerate le as tabelas de pessoas (e as do Supabase:
    `auth`, `storage`, `vault`) como "tabelas removidas" e gera um
    `op.drop_table` para cada uma — o time de pessoas verificou: 35 drops,
    incluindo `auth.users`. Rodar isso destroi o banco dos dois modulos. A
    lista mora em `app/core/db.py::TABELAS_DO_MODULO`.
    """
    if type_ == "schema":
        return name is None  # so o schema padrao, `public`
    if type_ == "table":
        return name in TABELAS_DO_MODULO
    return True


def include_object(objeto, nome, tipo, refletido, comparado_com):
    """O outro lado do filtro: as tabelas de pessoas que estao no metadata so
    para as FKs resolverem (`app/models/compartilhado.py`) nunca viram
    `create_table` numa migration daqui."""
    if tipo == "table":
        return nome in TABELAS_DO_MODULO
    return True


def _opcoes_comuns() -> dict:
    return {
        "target_metadata": target_metadata,
        "version_table": TABELA_DE_VERSAO,
        "include_name": include_name,
        "include_object": include_object,
    }


def _trazer_tabela_de_versao(connection) -> None:
    """Mudanca unica: ate a 0002 a tabela de versao era
    `financeiro.alembic_version`. Sem trazer ela ANTES de rodar, o Alembic
    acharia o banco vazio e tentaria aplicar a 0001 de novo. Renomeia antes de
    mover: no `public` pode existir uma `alembic_version` criada a mao."""
    connection.exec_driver_sql(
        f"""
        DO $$
        BEGIN
            IF to_regclass('financeiro.alembic_version') IS NOT NULL
               AND to_regclass('public.{TABELA_DE_VERSAO}') IS NULL THEN
                ALTER TABLE financeiro.alembic_version RENAME TO {TABELA_DE_VERSAO};
                -- O indice da PK tem o mesmo nome nos dois modulos.
                ALTER TABLE financeiro.{TABELA_DE_VERSAO}
                    RENAME CONSTRAINT alembic_version_pkc TO {TABELA_DE_VERSAO}_pkc;
                ALTER TABLE financeiro.{TABELA_DE_VERSAO} SET SCHEMA public;
            END IF;
        END
        $$
        """
    )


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
        with connection.begin():
            _trazer_tabela_de_versao(connection)
        context.configure(connection=connection, **_opcoes_comuns())
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
