from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.models import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# Migration roda com DATABASE_URL_MIGRATIONS (role com privilegio de criar
# tabela), nunca com DATABASE_URL (pessoas_app, sem CREATE — ver
# tarefas.md Fase -1). Nunca hardcoded no alembic.ini nem lido direto aqui
# via os.environ (docs/PADROES_TECNICOS.md secao 1).
settings = get_settings()
# `set_main_option` grava no ConfigParser, que trata `%` como interpolacao.
# Uma senha percent-encoded na URL (`@` -> `%40`, comum e obrigatorio quando a
# senha tem caractere especial) faria o Alembic estourar com
# `InterpolationSyntaxError` — erro que nao menciona senha nem URL, exatamente
# na hora de uma rotacao de credencial, quando a pressa e maior.
config.set_main_option(
    "sqlalchemy.url", settings.migrations_database_url.replace("%", "%%")
)

SCHEMA_DESTE_MODULO = "pessoas"


def include_name(name, type_, parent_names):
    """Restringe o autogenerate ao schema deste modulo.

    Sem isto, `include_schemas=True` faz o Alembic refletir TODOS os schemas
    do banco — que aqui inclui o schema `financeiro` (de outro time) e os
    schemas internos do Supabase (`auth`, `storage`, `realtime`, `vault`).
    Como nenhum deles esta no nosso `target_metadata`, o autogenerate os
    interpreta como "tabelas removidas" e gera `op.drop_table` para cada uma:
    verificado empiricamente, 35 drops, incluindo `auth.users` e
    `storage.objects`. Rodar essa migration destruiria o projeto Supabase.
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
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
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
        # Se a conexao ja estiver em transacao AQUI, o Alembic marca
        # `_in_external_transaction` no `configure()` abaixo e o
        # `begin_transaction()` vira no-op: as migrations rodam, o log mostra
        # "Running upgrade", ninguem commita e tudo e desfeito no fim — sem
        # erro nenhum. Ja aconteceu. A fronteira e o `configure()`, nao o
        # `begin_transaction()`.
        assert not connection.in_transaction(), (
            "conexao ja em transacao antes de context.configure(): as "
            "migrations seriam desfeitas em silencio"
        )
        # version_table_schema="pessoas": este modulo e dono unico do schema
        # pessoas (constituicao secao 3) — a tabela de controle do Alembic
        # tambem mora la, nunca em public/financeiro.
        context.configure(connection=connection, **_opcoes_comuns())
        with context.begin_transaction():
            # SET LOCAL, e DENTRO da transacao do Alembic: uma migration
            # espera no maximo isto por um lock (um `pg_dump` do backup
            # segura ACCESS SHARE e penduraria o deploy, com a aplicacao na
            # fila atras do ALTER).
            # Ver o assert acima antes de mover isto de lugar.
            connection.exec_driver_sql("SET LOCAL lock_timeout = '10s'")
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
