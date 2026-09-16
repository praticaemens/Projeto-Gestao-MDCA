"""Valida o .env e o estado do banco SEM imprimir nenhum valor.

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.valida_ambiente

As variaveis sao carregadas pelo proprio app.core.config — o script nunca le o
.env como texto e so imprime o nome de cada checagem com OK/FALHOU. Mensagens
de erro de conexao passam por `redige()` antes de aparecer, porque o psycopg
coloca host e usuario nelas.

As checagens especificas de Supabase (pooler, regiao, Data API) so rodam
quando o host e do Supabase; contra o Postgres local do docker-compose sao
puladas.

Nasceu na troca do projeto Supabase para us-east-1 (2026-09-15), quando a
regra era validar a configuracao sem ninguem abrir o .env.
"""

import statistics
import sys
import time

from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url

# Regiao decidida para o projeto inteiro — ver docs/PADROES_TECNICOS.md secao 1.
REGIAO_ESPERADA = "us-east-1"
PLACEHOLDER_JWT = "troque-por-um-valor-aleatorio-longo"

resultados: list[bool] = []
segredos: set[str] = set()


def redige(msg: str) -> str:
    for s in sorted((s for s in segredos if s), key=len, reverse=True):
        msg = msg.replace(s, "<redigido>")
    return msg[:200]


def check(nome: str, ok: bool, info: str = "") -> None:
    resultados.append(ok)
    print(f"[{'OK ' if ok else 'FALHOU'}] {nome}" + (f" — {info}" if info else ""))


def eh_supabase(url: URL) -> bool:
    return (url.host or "").endswith(".pooler.supabase.com")


def valida_url(rotulo: str, url: URL, prefixo_usuario: str) -> None:
    check(
        f"{rotulo}: driver postgresql+psycopg", url.drivername == "postgresql+psycopg"
    )
    senha = url.password or ""
    check(
        f"{rotulo}: senha presente, sem colchetes/placeholder",
        bool(senha) and "[" not in senha and "YOUR-PASSWORD" not in senha,
    )
    if not eh_supabase(url):
        print(
            f"       ({rotulo}: host nao e Supabase, checagens de pooler/regiao puladas)"
        )
        return
    check(
        f"{rotulo}: regiao {REGIAO_ESPERADA} no host",
        REGIAO_ESPERADA in (url.host or ""),
    )
    check(
        f"{rotulo}: porta 5432 (Session pooler, nao 6543)",
        url.port == 5432,
        f"porta={url.port}",
    )
    check(f"{rotulo}: sslmode=require", url.query.get("sslmode") == "require")
    check(
        f"{rotulo}: usuario no formato {prefixo_usuario}<ref>",
        (url.username or "").startswith(prefixo_usuario),
    )


def main() -> int:
    from app.core.config import ARQUIVO_ENV, Settings

    try:
        s = Settings()
    except ValidationError as e:
        # e.errors() carrega o input_value — imprimir so campo e tipo do erro
        for err in e.errors():
            campo = ".".join(map(str, err["loc"])) or "(modelo)"
            print(f"[FALHOU] Settings: campo={campo} tipo={err['type']}")
        return 1
    check("Settings carrega", True, f"environment={s.environment}")

    app_url = make_url(s.database_url)
    mig_url = make_url(s.database_url_migrations) if s.database_url_migrations else None
    for u in (app_url, mig_url):
        if u is not None:
            segredos.update({u.password or "", u.host or "", u.username or ""})
    segredos.add(s.jwt_secret)

    # --- configuracao, so em memoria
    check("DATABASE_URL_MIGRATIONS definida", mig_url is not None)
    valida_url("DATABASE_URL", app_url, "pessoas_app.")
    if mig_url is not None:
        valida_url("DATABASE_URL_MIGRATIONS", mig_url, "postgres.")
        if eh_supabase(app_url) and eh_supabase(mig_url):
            ref = lambda u: (u.username or "").split(".", 1)[-1]  # noqa: E731
            check(
                "mesmo project-ref nas duas URLs",
                bool(ref(app_url)) and ref(app_url) == ref(mig_url),
            )
            check("mesmo host nas duas URLs", app_url.host == mig_url.host)
        # Mesma senha nas duas roles anula a separacao de privilegio (RN01/RN14).
        check(
            "senhas diferentes entre as duas roles",
            app_url.password != mig_url.password,
        )

    senhas_db = {u.password for u in (app_url, mig_url) if u is not None}
    check(
        "JWT_SECRET com >= 32 caracteres",
        len(s.jwt_secret) >= 32,
        f"{len(s.jwt_secret)} chars",
    )
    check(
        "JWT_SECRET nao e o placeholder do .env.example",
        s.jwt_secret != PLACEHOLDER_JWT,
    )
    check("JWT_SECRET diferente de toda senha de banco", s.jwt_secret not in senhas_db)

    from dotenv import dotenv_values

    chaves = sorted(dotenv_values(ARQUIVO_ENV).keys())  # so nomes
    check(
        "sem variaveis NEXT_PUBLIC_*",
        not any(k.startswith("NEXT_PUBLIC_") for k in chaves),
        f"chaves: {chaves}",
    )

    # --- banco, pela role de migration
    if mig_url is not None:
        try:
            with create_engine(s.database_url_migrations).connect() as c:
                check("conexao migrations", True)
                q = lambda sql: c.execute(text(sql)).scalar()  # noqa: E731
                rtts = []
                for _ in range(7):
                    t = time.perf_counter()
                    c.execute(text("SELECT 1"))
                    rtts.append((time.perf_counter() - t) * 1000)
                print(
                    f"       ida-e-volta SELECT 1 (mediana de 7): {statistics.median(rtts):.0f} ms"
                )

                check(
                    "role de migration nao e pessoas_app",
                    q("SELECT current_user") != "pessoas_app",
                )
                check(
                    "schema pessoas existe",
                    q("SELECT to_regnamespace('pessoas') IS NOT NULL") is True,
                )
                check(
                    "schema financeiro existe",
                    q("SELECT to_regnamespace('financeiro') IS NOT NULL") is True,
                )
                check(
                    "role pessoas_app existe e tem LOGIN",
                    q("SELECT rolcanlogin FROM pg_roles WHERE rolname = 'pessoas_app'")
                    is True,
                )
                check(
                    "pessoas_app sem superuser/createrole/createdb/bypassrls",
                    q(
                        "SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls) "
                        "FROM pg_roles WHERE rolname = 'pessoas_app'"
                    )
                    is True,
                )
                check(
                    "role pessoas_backup existe, com LOGIN (pre-requisito da migration 0005)",
                    q(
                        "SELECT rolcanlogin FROM pg_roles WHERE rolname = 'pessoas_backup'"
                    )
                    is True,
                )
                check(
                    "pessoas_backup sem superuser/createrole/createdb/bypassrls",
                    q(
                        "SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls) "
                        "FROM pg_roles WHERE rolname = 'pessoas_backup'"
                    )
                    is True,
                )
                check(
                    "pessoas_backup com CONNECTION LIMIT 1",
                    q(
                        "SELECT rolconnlimit FROM pg_roles WHERE rolname = 'pessoas_backup'"
                    )
                    == 1,
                )
                for papel, ajuste in (
                    ("pessoas_backup", "idle_in_transaction_session_timeout=60s"),
                    ("pessoas_app", "idle_in_transaction_session_timeout=30s"),
                ):
                    check(
                        f"{papel} com {ajuste}",
                        q(
                            "SELECT EXISTS (SELECT 1 FROM pg_db_role_setting s "
                            "JOIN pg_roles r ON r.oid = s.setrole "
                            f"WHERE r.rolname = '{papel}' AND '{ajuste}' = ANY (s.setconfig))"
                        )
                        is True,
                    )
                check(
                    "pessoas_backup com default_transaction_read_only = on",
                    q(
                        "SELECT EXISTS (SELECT 1 FROM pg_db_role_setting s "
                        "JOIN pg_roles r ON r.oid = s.setrole WHERE r.rolname = 'pessoas_backup' "
                        "AND 'default_transaction_read_only=on' = ANY (s.setconfig))"
                    )
                    is True,
                )
                check(
                    "nenhuma tabela no schema public",
                    q("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
                    == 0,
                )
                tem_schema = q("SELECT to_regnamespace('pessoas') IS NOT NULL")
                for papel in ("anon", "authenticated", "service_role"):
                    if tem_schema and q(f"SELECT to_regrole('{papel}') IS NOT NULL"):
                        check(
                            f"Data API: {papel} sem USAGE em pessoas",
                            q(
                                f"SELECT has_schema_privilege('{papel}', 'pessoas', 'USAGE')"
                            )
                            is False,
                        )
                if tem_schema:
                    check(
                        "nenhum grant de tabela em pessoas para anon/authenticated/service_role/PUBLIC",
                        q(
                            "SELECT count(*) FROM information_schema.role_table_grants "
                            "WHERE table_schema = 'pessoas' "
                            "AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC')"
                        )
                        == 0,
                    )
                versao = q("SELECT to_regclass('pessoas.alembic_version') IS NOT NULL")
                print(f"       alembic_version existe em pessoas: {versao}")
        except Exception as e:  # noqa: BLE001 — qualquer falha vira FALHOU redigido
            check(
                "conexao migrations",
                False,
                f"{type(e).__name__}: {redige(str(e.__cause__ or e))}",
            )

    # --- banco, pela role de runtime
    try:
        with create_engine(s.database_url).connect() as c:
            check("conexao aplicacao (pessoas_app)", True)
            q = lambda sql: c.execute(text(sql)).scalar()  # noqa: E731
            check(
                "current_user = pessoas_app", q("SELECT current_user") == "pessoas_app"
            )
            check(
                "pessoas_app tem USAGE em pessoas",
                q("SELECT has_schema_privilege('pessoas', 'USAGE')") is True,
            )
            check(
                "pessoas_app sem CREATE em pessoas",
                q("SELECT has_schema_privilege('pessoas', 'CREATE')") is False,
            )
            check(
                "pessoas_app sem CREATE em public",
                q("SELECT has_schema_privilege('public', 'CREATE')") is False,
            )
    except Exception as e:  # noqa: BLE001
        check(
            "conexao aplicacao (pessoas_app)",
            False,
            f"{type(e).__name__}: {redige(str(e.__cause__ or e))}",
        )

    falhas = resultados.count(False)
    print(f"\n{len(resultados) - falhas}/{len(resultados)} checagens OK")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
