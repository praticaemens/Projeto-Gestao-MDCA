"""Guardas da suite e fixtures.

Estes testes INSEREM em `pessoas.usuario` (com a role dona, nao com a
`financeiro_app`) para ter alguem contra quem autenticar, e apagam depois.
Por isso a suite se recusa a rodar em banco que nao seja local e marcado como
descartavel — mesma trava do modulo pessoas, pelo mesmo motivo: estar em
localhost nao prova que o banco e de teste.
"""

import os
from collections.abc import Iterator

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

MARCA_DESCARTAVEL = "descartavel"
HOSTS_LOCAIS = frozenset({"127.0.0.1", "::1", "localhost"})


def pytest_configure(config: pytest.Config) -> None:
    faltando = [v for v in ("DATABASE_URL", "DATABASE_URL_MIGRATIONS") if not os.environ.get(v)]
    if faltando:
        pytest.exit(
            f"Defina {' e '.join(faltando)} apontando para o Postgres local "
            "descartavel. Ver financeiro/README.md.",
            returncode=2,
        )
    for variavel in ("DATABASE_URL", "DATABASE_URL_MIGRATIONS"):
        url = make_url(os.environ[variavel])
        if (url.host or "") not in HOSTS_LOCAIS:
            pytest.exit(
                f"{variavel} aponta para '{url.host}', que nao e local. "
                "A suite escreve em pessoas.usuario — nunca contra banco remoto.",
                returncode=2,
            )


@pytest.fixture(scope="session")
def engine_dono() -> Iterator[Engine]:
    engine = create_engine(os.environ["DATABASE_URL_MIGRATIONS"], poolclass=NullPool)
    with engine.connect() as conexao:
        # Conferido pelo proprio servidor: nenhuma string de conexao engana isto.
        local = conexao.execute(
            text(
                "SELECT inet_server_addr() IS NULL "
                "OR inet_server_addr() <<= inet '127.0.0.0/8' "
                "OR inet_server_addr() = inet '::1'"
            )
        ).scalar()
        marca = conexao.execute(
            text(
                "SELECT shobj_description(oid,'pg_database') FROM pg_database "
                "WHERE datname = current_database()"
            )
        ).scalar()
    if not local:
        pytest.exit("O banco respondeu que nao esta em loopback.", returncode=2)
    # Prefixo, nao substring: um comentario que PROTEGE o banco ("NAO e
    # descartavel") contem a palavra e passaria por uma checagem com `in`.
    if not (marca or "").startswith(MARCA_DESCARTAVEL + ":"):
        pytest.exit(
            "Banco sem a marca 'descartavel:'. Rode infra/postgres-init/01-schemas.sql.",
            returncode=2,
        )
    yield engine
    engine.dispose()


@pytest.fixture
def usuario_de_teste(engine_dono: Engine):
    """Cria um usuario em `pessoas.usuario` e devolve (id, papeis).

    Escreve com a role DONA — a `financeiro_app` nao pode escrever, e e isso
    que outro teste verifica. O `senha_hash` e literal porque este modulo
    nunca verifica senha: ele so valida token.
    """
    criados: list[int] = []

    def criar(*, email: str, nome: str = "Pessoa de Teste", ativo: bool = True, papeis=()):
        with engine_dono.begin() as c:
            usuario_id = c.execute(
                text(
                    "INSERT INTO pessoas.usuario (nome, email, senha_hash, ativo) "
                    "VALUES (:n, :e, 'nao-e-hash-de-verdade', :a) RETURNING id"
                ),
                {"n": nome, "e": email, "a": ativo},
            ).scalar_one()
            for codigo in papeis:
                c.execute(
                    text(
                        "INSERT INTO pessoas.usuario_papel (usuario_id, papel_id) "
                        "SELECT :u, id FROM pessoas.papel WHERE codigo = :c"
                    ),
                    {"u": usuario_id, "c": codigo},
                )
        criados.append(usuario_id)
        return usuario_id

    yield criar

    with engine_dono.begin() as c:
        for usuario_id in criados:
            c.execute(text("DELETE FROM pessoas.usuario_papel WHERE usuario_id = :u"), {"u": usuario_id})
            c.execute(text("DELETE FROM pessoas.usuario WHERE id = :u"), {"u": usuario_id})


@pytest.fixture
def projeto_de_teste(engine_dono: Engine):
    """Cria um projeto em `pessoas.projeto` e limpa no finalizador.

    Finalizador, e nao `DELETE` no fim do teste: se a assercao falhar, a
    linha fica no banco local compartilhado e o proximo teste ve lixo da
    rodada anterior — esta suite nao tem TRUNCATE proprio.
    """
    criados: list[int] = []

    def criar(nome: str = "Projeto de teste do financeiro") -> int:
        with engine_dono.begin() as c:
            projeto_id = c.execute(
                text(
                    "INSERT INTO pessoas.projeto (nome, tipo, eixo_atuacao_id, ativo) "
                    "SELECT :n, 'projeto_da_casa', id, true "
                    "FROM pessoas.eixo_atuacao WHERE codigo = 'educacao' RETURNING id"
                ),
                {"n": nome},
            ).scalar_one()
        criados.append(projeto_id)
        return projeto_id

    yield criar

    with engine_dono.begin() as c:
        for projeto_id in criados:
            c.execute(text("DELETE FROM pessoas.ciclo WHERE projeto_id = :p"), {"p": projeto_id})
            c.execute(text("DELETE FROM pessoas.projeto WHERE id = :p"), {"p": projeto_id})
