from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.core.db import TABELAS_DO_MODULO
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

# Tabela de versao deste modulo no `public`. O financeiro tem a dele
# (`alembic_version_financeiro`): com um nome so, os dois historicos
# disputariam a mesma linha.
TABELA_DE_VERSAO = "alembic_version_pessoas"


def include_name(name, type_, parent_names):
    """Restringe o autogenerate as tabelas DESTE modulo.

    **Nao remova.** Desde a migration 0008 os dois modulos dividem o schema
    `public`, entao o filtro antigo por schema nao serve mais. Sem uma lista,
    o autogenerate le as tabelas do financeiro (e, com `include_schemas`, as
    do Supabase: `auth`, `storage`, `vault`) como "tabelas removidas" e gera
    um `op.drop_table` para cada uma — verificado empiricamente em 2026-09,
    35 drops, incluindo `auth.users`. Rodar isso destruiria o banco dos dois
    modulos. A lista mora em `app/core/db.py::TABELAS_DO_MODULO`.
    """
    if type_ == "schema":
        # So o schema padrao (`public`, que o Alembic chama de None). Os do
        # Supabase nunca sao refletidos.
        return name is None
    if type_ == "table":
        return name in TABELAS_DO_MODULO
    return True


def _opcoes_comuns() -> dict:
    return {
        "target_metadata": target_metadata,
        "version_table": TABELA_DE_VERSAO,
        "include_name": include_name,
    }


def _trazer_tabela_de_versao(connection) -> None:
    """Mudanca unica: ate a 0008, a tabela de versao era `pessoas.alembic_version`.
    Sem trazer ela para o novo nome ANTES de rodar, o Alembic acharia o banco
    vazio e tentaria aplicar da 0001 em diante sobre tabelas que ja existem.
    Renomeia antes de mover: no `public` pode existir uma `alembic_version`
    criada a mao, e o nome colidiria."""
    connection.exec_driver_sql(
        f"""
        DO $$
        BEGIN
            IF to_regclass('pessoas.alembic_version') IS NOT NULL
               AND to_regclass('public.{TABELA_DE_VERSAO}') IS NULL THEN
                ALTER TABLE pessoas.alembic_version RENAME TO {TABELA_DE_VERSAO};
                -- O indice da PK tem o mesmo nome nos dois modulos.
                ALTER TABLE pessoas.{TABELA_DE_VERSAO}
                    RENAME CONSTRAINT alembic_version_pkc TO {TABELA_DE_VERSAO}_pkc;
                ALTER TABLE pessoas.{TABELA_DE_VERSAO} SET SCHEMA public;
            ELSIF to_regclass('public.{TABELA_DE_VERSAO}') IS NULL
               AND to_regclass('pessoas.usuario') IS NULL
               AND to_regclass('public.usuario') IS NULL THEN
                -- Banco novo. A migration 0002 (ja aplicada em producao, nao
                -- se edita) faz `REVOKE ... ON pessoas.alembic_version`: uma
                -- view de compatibilidade sobre a tabela nova deixa o comando
                -- valer. A 0008_public apaga a view junto com o schema.
                CREATE TABLE public.{TABELA_DE_VERSAO} (
                    version_num VARCHAR(32) NOT NULL,
                    CONSTRAINT {TABELA_DE_VERSAO}_pkc PRIMARY KEY (version_num)
                );
                CREATE SCHEMA IF NOT EXISTS pessoas;
                CREATE VIEW pessoas.alembic_version AS
                    SELECT version_num FROM public.{TABELA_DE_VERSAO};
            END IF;
        END
        $$
        """
    )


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
        with connection.begin():
            _trazer_tabela_de_versao(connection)

        assert not connection.in_transaction(), (
            "conexao ja em transacao antes de context.configure(): as "
            "migrations seriam desfeitas em silencio"
        )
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
