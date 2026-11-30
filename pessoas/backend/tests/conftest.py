"""Guarda-corpo de teste: a suite so roda contra um banco local descartavel.

Motivo concreto: o `.env` de desenvolvimento aponta para o Supabase
compartilhado, e a limpeza entre testes roda `TRUNCATE` com a role DONA das
tabelas. Se a suite pegasse o banco errado, apagaria de forma irreversivel a
trilha de auditoria que a constituicao manda guardar por 20 anos (RN14) e
todos os usuarios — `pessoas_app` nao conseguiria, a role dona consegue.

A primeira versao decidia "e local?" procurando `@localhost` como substring.
A revisao adversarial passou por cima disso com, entre outras,
`...@db.<ref>.supabase.invalid:5432/...` (o formato da Direct connection do
Supabase) e `...@localhost:5432/db?hostaddr=192.0.2.2`, que o psycopg
conecta no IP remoto. Agora a decisao e por host exato + recusa dos
parametros que redirecionam a conexao + uma conferencia no proprio servidor
(o banco precisa responder que esta em loopback) antes do primeiro TRUNCATE.
"""

import os
from collections.abc import Iterator

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.pool import NullPool

# Precisa valer antes de `app.core.config` ser importado (o que acontece nas
# fixtures, depois daqui): nenhuma variavel nao exportada pode cair no .env.
os.environ["MDCA_IGNORAR_ENV_FILE"] = "1"

HOSTS_LOCAIS = frozenset({"localhost", "127.0.0.1", "::1"})
# Redirecionam a conexao para outro host, por fora do que aparece na URL.
# `dbname` e `user` sobrescrevem o caminho e o usuario da URL: com eles, a
# comparacao "as duas URLs sao o mesmo banco" olha para um banco e a conexao
# vai para outro.
PARAMETROS_PROIBIDOS = ("host", "hostaddr", "service", "dbname", "user")
VARIAVEIS_PROIBIDAS = ("PGHOST", "PGHOSTADDR", "PGSERVICE", "PGPORT", "PGDATABASE")
# Marca que o banco precisa carregar para a suite topar apagar dados nele.
# "Estar em loopback" nao basta: o teste de restauracao de backup manda
# restaurar um dump com dado REAL num Postgres local (docs/BACKUP.md).
MARCA_DESCARTAVEL = "descartavel"

# Tabelas em que os testes gravam. Limpas antes e depois de cada teste pela
# role DONA — `pessoas_app` nao poderia, por RN13/RN14.
TABELAS_ESCRITAS_PELOS_TESTES = (
    "presenca",
    "sessao",
    "ciclo_educador",
    "matricula",
    "fila_espera",
    "responsavel",
    "atendimento",
    "ficha_preenchida",
    "solicitacao_acesso",
    "evento",
    "crianca",
    "familia",
    "projeto_membro",
    "log_auditoria",
    "usuario_papel",
    "limite_login",
    "usuario",
    "dia_atividade",
    "ciclo",
    "projeto",
)


def _motivo_para_recusar(variavel: str, url_bruta: str) -> str | None:
    try:
        url = make_url(url_bruta)
    except Exception:  # noqa: BLE001 — URL ilegivel ja e motivo suficiente
        return f"{variavel} nao e uma URL de banco valida."
    if (url.host or "") not in HOSTS_LOCAIS:
        return f"{variavel} aponta para o host '{url.host}', que nao e local."
    proibidos = [p for p in PARAMETROS_PROIBIDOS if p in url.query]
    if proibidos:
        return (
            f"{variavel} usa o parametro {proibidos[0]}=, que manda a conexao "
            "para outro host."
        )
    return None


def _mesmo_banco(uma: str, outra: str) -> bool:
    """As duas URLs usam roles diferentes (o Settings ate proibe que sejam
    iguais), mas precisam apontar para o MESMO banco: senao os testes escrevem
    num e o TRUNCATE limpa o outro — suite verde apagando o banco errado."""
    a, b = make_url(uma), make_url(outra)
    return (a.host, a.port, a.database) == (b.host, b.port, b.database)


def pytest_configure(config: pytest.Config) -> None:
    for variavel in VARIAVEIS_PROIBIDAS:
        if os.environ.get(variavel):
            pytest.exit(
                f"{variavel} esta definida no ambiente e redireciona a conexao "
                "para outro host, mesmo com a URL apontando para localhost. "
                "Remova antes de rodar a suite. Ver tests/conftest.py.",
                returncode=2,
            )

    urls: dict[str, str] = {}
    for variavel in ("DATABASE_URL", "DATABASE_URL_MIGRATIONS"):
        url = os.environ.get(variavel)
        if url is None:
            # Sem env var explicita, o Settings leria o .env de desenvolvimento,
            # que aponta para o Supabase. Exigir a variavel torna a escolha
            # consciente, em vez de herdada por acidente.
            pytest.exit(
                f"{variavel} nao definida. A suite exige um banco de teste local "
                "e descartavel, declarado explicitamente. DATABASE_URL_MIGRATIONS "
                "e usada para limpar o que os testes gravam (TRUNCATE com a role "
                "dona). Ver tests/conftest.py.",
                returncode=2,
            )
        motivo = _motivo_para_recusar(variavel, url)
        if motivo:
            pytest.exit(
                f"{motivo} A suite so roda contra banco local descartavel — "
                "ela apaga usuarios e auditoria. Ver tests/conftest.py.",
                returncode=2,
            )
        urls[variavel] = url

    # As duas URLs precisam descrever o MESMO banco. Elas usam roles
    # diferentes (o Settings ate proibe que sejam iguais), e e facil editar so
    # uma: os testes escreveriam por uma e o TRUNCATE limparia a outra — a
    # suite ficaria verde enquanto apagasse um banco em que nao escreveu nada.
    if not _mesmo_banco(urls["DATABASE_URL"], urls["DATABASE_URL_MIGRATIONS"]):
        aplicacao, migracao = (make_url(urls[v]) for v in urls)
        pytest.exit(
            "DATABASE_URL e DATABASE_URL_MIGRATIONS apontam para bancos "
            f"diferentes ({aplicacao.database} e {migracao.database}). Os "
            "testes escreveriam num e a limpeza apagaria o outro. Ver "
            "tests/conftest.py.",
            returncode=2,
        )


@pytest.fixture(scope="session")
def engine_dono() -> Iterator[Engine]:
    engine = create_engine(os.environ["DATABASE_URL_MIGRATIONS"], poolclass=NullPool)
    with engine.connect() as conexao:
        # Ultima conferencia, feita pelo proprio servidor: nenhuma string de
        # conexao engana isto. NULL = socket unix, tambem local.
        local = conexao.execute(
            text(
                "SELECT inet_server_addr() IS NULL "
                "OR inet_server_addr() <<= inet '127.0.0.0/8' "
                "OR inet_server_addr() = inet '::1'"
            )
        ).scalar()
        banco = conexao.execute(text("SELECT current_database()")).scalar()
        marca = conexao.execute(
            text(
                "SELECT shobj_description(oid, 'pg_database') FROM pg_database "
                "WHERE datname = current_database()"
            )
        ).scalar()
    if not local or banco == "postgres":
        pytest.exit(
            f"O banco '{banco}' respondeu que nao esta em loopback (ou e o banco "
            "'postgres'). A suite apaga usuarios e auditoria — so roda em banco "
            "local descartavel. Ver tests/conftest.py.",
            returncode=2,
        )
    # Prefixo, nao substring: o comentario que alguem escreve para PROTEGER um
    # banco ("ATENCAO: este banco NAO e descartavel") contem a palavra e
    # passaria pela checagem — testado na revisao adversarial.
    if not (marca or "").startswith(MARCA_DESCARTAVEL + ":"):
        pytest.exit(
            f"O banco '{banco}' nao esta marcado como descartavel. A suite apaga "
            "usuarios e auditoria, e estar em loopback nao prova que o banco e "
            "de teste (o teste de restauracao de backup usa um banco local com "
            "dado real). Marque com:\n"
            f"  COMMENT ON DATABASE {banco} IS "
            f"'{MARCA_DESCARTAVEL}: a suite de testes apaga tudo aqui';\n"
            "Ver tests/conftest.py e infra/postgres-init/01-schemas.sql.",
            returncode=2,
        )
    yield engine
    engine.dispose()


def _limpar(engine: Engine) -> None:
    tabelas = ", ".join(f"public.{tabela}" for tabela in TABELAS_ESCRITAS_PELOS_TESTES)
    with engine.begin() as conexao:
        # A trilha e imutavel por gatilho ate para a role dona (RN14). So no
        # banco descartavel, e so dentro desta transacao, o TRUNCATE passa.
        # CASCADE: no `public` as tabelas do financeiro tem FK para usuario e
        # projeto, e o banco local de teste e o mesmo dos dois modulos.
        conexao.execute(text("ALTER TABLE public.log_auditoria DISABLE TRIGGER log_auditoria_sem_truncate"))
        conexao.execute(text(f"TRUNCATE {tabelas} RESTART IDENTITY CASCADE"))
        conexao.execute(text("ALTER TABLE public.log_auditoria ENABLE TRIGGER log_auditoria_sem_truncate"))


@pytest.fixture
def banco_limpo(engine_dono: Engine) -> Iterator[None]:
    # Limpa antes tambem: sem isso a suite depende de o banco comecar vazio e
    # falha de um jeito confuso quando alguem usou o mesmo banco para testar
    # a mao. (Ela continua apagando esse dado — por isso, banco separado.)
    _limpar(engine_dono)
    yield
    _limpar(engine_dono)


@pytest.fixture
def db(banco_limpo: None):
    from app.core.db import SessionLocal

    sessao = SessionLocal()
    try:
        yield sessao
    finally:
        sessao.rollback()
        sessao.close()
