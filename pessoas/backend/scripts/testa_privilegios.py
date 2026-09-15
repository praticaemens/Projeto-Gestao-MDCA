"""Regressao do modelo de privilegio: tenta, como pessoas_app, o que RN13/RN14
e a separacao de roles proibem, e confere que o Postgres recusa.

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.testa_privilegios

Tudo roda numa transacao que termina em ROLLBACK, cada tentativa num
SAVEPOINT proprio. Os comandos destrutivos usam `WHERE false`: mesmo que a
permissao existisse, nenhuma linha seria afetada — o que se testa e a checagem
de privilegio, que o Postgres faz antes de olhar as linhas. Por isso e seguro
rodar contra staging.

E o passo "Regressao de privilegio" de docs/PADROES_TECNICOS.md secao 5 — ainda
nao esta no CI, que nao existe.
"""

import sys

from sqlalchemy import Connection, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError

INSUFFICIENT_PRIVILEGE = "42501"

falhas = 0


def tenta(conn: Connection, sql: str) -> str | None:
    """Executa num SAVEPOINT; devolve None se passou ou o SQLSTATE do erro."""
    savepoint = conn.begin_nested()
    try:
        conn.execute(text(sql))
        savepoint.rollback()
        return None
    except DBAPIError as e:
        savepoint.rollback()
        return getattr(e.orig, "sqlstate", "?")


def deve_permitir(conn: Connection, nome: str, sql: str) -> None:
    global falhas
    estado = tenta(conn, sql)
    falhas += estado is not None
    print(
        f"[{'OK ' if estado is None else 'FALHOU'}] permitido: {nome}"
        + ("" if estado is None else f" (sqlstate={estado})")
    )


def deve_negar(conn: Connection, nome: str, sql: str) -> None:
    # Exige 42501 especificamente: um erro de sintaxe ou coluna inexistente
    # tambem "falharia", e esconderia um privilegio que na verdade existe.
    global falhas
    estado = tenta(conn, sql)
    ok = estado == INSUFFICIENT_PRIVILEGE
    falhas += not ok
    print(
        f"[{'OK ' if ok else 'FALHOU'}] negado: {nome}"
        + ("" if ok else f" (sqlstate={estado})")
    )


def main() -> int:
    from app.core.config import Settings

    s = Settings()
    url = make_url(s.database_url)
    try:
        conn = create_engine(s.database_url).connect()
    except Exception as e:  # noqa: BLE001
        msg = str(e.__cause__ or e)
        for segredo in filter(None, (url.password, url.host, url.username)):
            msg = msg.replace(segredo, "<redigido>")
        print(f"[FALHOU] conexao como pessoas_app — {type(e).__name__}: {msg[:200]}")
        return 2

    with conn:
        tx = conn.begin()
        usuario = conn.execute(text("SELECT current_user")).scalar()
        if usuario != "pessoas_app":
            print(
                f"[FALHOU] DATABASE_URL conecta como '{usuario}', nao pessoas_app — nada a testar"
            )
            return 2

        # Controles positivos: sem eles, "negado" poderia ser so conexao quebrada.
        deve_permitir(conn, "SELECT em papel", "SELECT * FROM pessoas.papel")
        deve_permitir(
            conn,
            "SELECT em log_auditoria",
            "SELECT * FROM pessoas.log_auditoria LIMIT 1",
        )
        deve_permitir(
            conn,
            "DELETE em usuario_papel (revogar papel)",
            "DELETE FROM pessoas.usuario_papel WHERE false",
        )

        # RN13: pessoal nunca e excluido
        deve_negar(
            conn, "DELETE em usuario (RN13)", "DELETE FROM pessoas.usuario WHERE false"
        )

        # RN14: auditoria imutavel
        deve_negar(
            conn,
            "UPDATE em log_auditoria (RN14)",
            "UPDATE pessoas.log_auditoria SET acao = acao WHERE false",
        )
        deve_negar(
            conn,
            "DELETE em log_auditoria (RN14)",
            "DELETE FROM pessoas.log_auditoria WHERE false",
        )
        deve_negar(
            conn, "TRUNCATE em log_auditoria (RN14)", "TRUNCATE pessoas.log_auditoria"
        )

        # Papeis sao lista fechada (docs/PERSONAS.md) — so migration altera
        deve_negar(conn, "INSERT em papel", "INSERT INTO pessoas.papel DEFAULT VALUES")
        deve_negar(
            conn,
            "UPDATE em papel",
            "UPDATE pessoas.papel SET codigo = codigo WHERE false",
        )

        # DDL: a aplicacao nunca muda schema
        deve_negar(
            conn,
            "CREATE TABLE em pessoas",
            "CREATE TABLE pessoas.tabela_indevida (id int)",
        )
        deve_negar(
            conn,
            "ALTER TABLE em log_auditoria",
            "ALTER TABLE pessoas.log_auditoria DISABLE TRIGGER ALL",
        )
        deve_negar(conn, "DROP TABLE usuario", "DROP TABLE pessoas.usuario")
        deve_negar(conn, "ler alembic_version", "SELECT * FROM pessoas.alembic_version")
        deve_negar(conn, "SET ROLE postgres", "SET ROLE postgres")

        # Auto-concessao: o Postgres emite WARNING e nao concede nada, entao o
        # que se confere e o efeito no catalogo, nao o erro.
        tenta(conn, "GRANT DELETE ON pessoas.usuario TO pessoas_app")
        tenta(conn, "GRANT UPDATE, DELETE ON pessoas.log_auditoria TO pessoas_app")
        concedido = conn.execute(
            text(
                "SELECT has_table_privilege('pessoas.usuario', 'DELETE') "
                "OR has_table_privilege('pessoas.log_auditoria', 'UPDATE') "
                "OR has_table_privilege('pessoas.log_auditoria', 'DELETE')"
            )
        ).scalar()
        global falhas
        falhas += bool(concedido)
        print(f"[{'OK ' if not concedido else 'FALHOU'}] auto-GRANT nao concedeu nada")

        tx.rollback()

    print(f"\n{'TODOS OK' if not falhas else f'{falhas} FALHA(S)'}")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
