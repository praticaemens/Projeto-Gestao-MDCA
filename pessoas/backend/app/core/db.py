from collections.abc import Generator

from sqlalchemy import MetaData, create_engine, event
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

# Schema `public`, compartilhado com o modulo financeiro desde a migration 0008
# (CONTRATO-PROJETO-CICLO.md, 2026-11-10). Sem `schema=` de proposito: o
# Alembic reflete o schema padrao como `None`, e um `schema="public"` explicito
# faria o autogenerate enxergar diferenca onde nao ha.
metadata = MetaData(naming_convention=NAMING_CONVENTION)

# Tabelas DESTE modulo no `public`. E por esta lista, e nao mais pelo schema,
# que o autogenerate sabe o que e nosso (migrations/env.py::include_object):
# tabela fora dela e do financeiro ou do Supabase, e nunca entra numa migration
# daqui. Tabela nova de pessoas entra aqui no mesmo PR que a cria.
TABELAS_DO_MODULO = frozenset({
    "eixo_atuacao", "organizacao", "organizacao_eixo", "papel", "usuario",
    "usuario_papel", "log_auditoria", "limite_login", "projeto", "ciclo",
    "dia_atividade", "projeto_membro",
    # Telas do mdca-telas (migration 0009, spec 016).
    "crianca", "evento", "solicitacao_acesso", "ficha_preenchida", "atendimento",
    # Responsavel do projeto, fila, matriculas e frequencia (0010 a 0013;
    # specs 002, 003, 005, 006). Entram aqui JUNTO com a migration, nao
    # depois: sem o nome na lista, o `include_name` da env.py trata a tabela
    # como "nao e nossa" e o proximo autogenerate emite `op.drop_table` para
    # ela. E o acidente que o comentario da env.py descreve.
    "fila_espera", "matricula", "sessao", "presenca", "ciclo_educador",
})


class Base(DeclarativeBase):
    metadata = metadata


settings = get_settings()
# hide_parameters: sem isso a mensagem de um erro de banco (DataError,
# IntegrityError) carrega os parametros do comando — inclusive senha_hash,
# nome e e-mail — para stderr e para o log, o que a constituicao secao 1
# proibe sem excecao.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    hide_parameters=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
)


@event.listens_for(engine, "connect")
def _sessao_em_utc(conexao_dbapi, _registro) -> None:
    """Toda data sai da API em UTC (PADROES_TECNICOS.md secao 2). O Postgres
    devolve `timestamptz` no fuso da SESSAO: no Supabase ele e UTC, mas num
    Postgres local herda o fuso da maquina e `ocorridoEm` saia com `-03:00`.
    Fixado aqui, por conexao, em vez de depender do servidor. `SET` e nao o
    parametro `options` da URL: o pooler do Supabase nao repassa `options`."""
    with conexao_dbapi.cursor() as cursor:
        cursor.execute("SET TIME ZONE 'UTC'")
    # psycopg abre transacao no primeiro comando; sem o commit, a conexao
    # entraria no pool "dentro" de uma transacao que ninguem pediu.
    conexao_dbapi.commit()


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
