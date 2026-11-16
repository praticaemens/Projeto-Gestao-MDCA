"""Inventario de seguranca do banco, so leitura. Para rodar depois de uma
rotacao de credencial, de um incidente, ou de tempos em tempos.

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.inventario_seguranca

Conecta com DATABASE_URL_MIGRATIONS (a role dona, unica que enxerga o
catalogo inteiro). Nao altera nada e nao imprime nenhum valor do .env.

O que ele responde, nesta ordem: quem consegue logar no banco, quem herdou
privilegio de quem, o que alcanca o schema `pessoas`, e se apareceu objeto
que nao deveria existir. Linhas marcadas com `?` sao o que ele nao conhece —
podem ser legitimas (o time do financeiro cria as proprias roles no mesmo
projeto), mas sao as que merecem olhada humana.
"""

import sys

from sqlalchemy import create_engine, text

SCHEMA = "public"  # desde a migration 0008, pessoas mora no public

# Roles internas do Supabase + as nossas. O que nao estiver aqui aparece com
# `?` — inclusive as do financeiro, que dividem o projeto com a gente.
ROLES_CONHECIDAS = frozenset(
    {
        "postgres",
        "supabase_admin",
        "supabase_auth_admin",
        "supabase_storage_admin",
        "supabase_realtime_admin",
        "supabase_replication_admin",
        "supabase_read_only_user",
        "supabase_etl_admin",
        "dashboard_user",
        "authenticator",
        "anon",
        "authenticated",
        "service_role",
        "pgbouncer",
        "pgsodium_keyholder",
        "pgsodium_keyiduser",
        "pgtle_admin",
        "pessoas_app",
        "pessoas_backup",
        # Postgres local (infra/postgres-local-sem-docker.sh e docker-compose)
        "dono",
        "superlocal",
        "mdca",
    }
)


def secao(titulo: str) -> None:
    print(f"\n=== {titulo} ===")


def main() -> int:
    from app.core.config import Settings

    s = Settings()
    engine = create_engine(s.migrations_database_url)
    alertas: list[str] = []

    with engine.connect() as conn:
        q = lambda sql, **p: conn.execute(text(sql), p).all()  # noqa: E731

        secao("roles que conseguem logar")
        for nome, sup, cr, cd, bypass, limite in q(
            """
            SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls,
                   rolconnlimit
            FROM pg_roles WHERE rolcanlogin ORDER BY rolname
            """
        ):
            marca = " " if nome in ROLES_CONHECIDAS else "?"
            poderes = [
                rotulo
                for rotulo, valor in (
                    ("superuser", sup),
                    ("createrole", cr),
                    ("createdb", cd),
                    ("bypassrls", bypass),
                )
                if valor
            ]
            print(
                f" {marca} {nome:28s} {', '.join(poderes) or 'sem poderes'}"
                f"  (limite de conexoes: {limite})"
            )
            if marca == "?":
                alertas.append(f"role desconhecida com LOGIN: {nome}")
            if nome.startswith("pessoas_") and poderes:
                alertas.append(f"{nome} tem poder administrativo: {', '.join(poderes)}")

        secao("quem herda privilegio de quem (pg_auth_members)")
        # Quem CRIA uma role vira administrador dela automaticamente (Postgres
        # 16+). No Supabase isso significa que `postgres` aparece como membro
        # das nossas roles, e no local, `dono` — os dois sao a role que ja e
        # dona das tabelas, entao nao e privilegio novo. Alertar nisso seria
        # alarme falso; o que importa e QUALQUER OUTRO membro.
        dona_do_schema = q(
            "SELECT nspowner::regrole::text FROM pg_namespace WHERE nspname = :s",
            s=SCHEMA,
        )[0][0]
        heranca = q(
            """
            SELECT r.rolname, m.rolname, am.admin_option
            FROM pg_auth_members am
            JOIN pg_roles r ON r.oid = am.roleid
            JOIN pg_roles m ON m.oid = am.member
            WHERE r.rolname LIKE 'pessoas%' OR m.rolname LIKE 'pessoas%'
            ORDER BY 1, 2
            """
        )
        for papel, membro, admin in heranca or []:
            esperado = membro == dona_do_schema
            marca = " " if esperado else "!"
            detalhe = " (dona do schema; esperado)" if esperado else ""
            print(
                f" {marca} {membro} herda {papel}"
                + (" com admin" if admin else "")
                + detalhe
            )
            if not esperado:
                alertas.append(f"{membro} herda os privilegios de {papel}")
        if not heranca:
            print("   nenhuma")

        secao("Data API do Supabase alcanca o schema?")
        for papel in ("anon", "authenticated", "service_role"):
            if not q("SELECT 1 FROM pg_roles WHERE rolname = :p", p=papel):
                print(f"   {papel}: role nao existe neste banco")
                continue
            usa = q("SELECT has_schema_privilege(:p, :s, 'USAGE')", p=papel, s=SCHEMA)[
                0
            ][0]
            # No `public`, USAGE para os roles da Data API e o normal do
            # Supabase: o que protege e nenhum grant de tabela + RLS ligado.
            print(f"   {papel}: USAGE no schema = {usa}")
        indevidos = q(
            """
            SELECT grantee, count(*) FROM information_schema.role_table_grants
            WHERE table_schema = :s
              AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC')
            GROUP BY grantee
            """,
            s=SCHEMA,
        )
        for grantee, quantas in indevidos:
            print(f"   {grantee}: {quantas} grants de tabela")
            alertas.append(f"{grantee} tem grant de tabela em {SCHEMA}")
        if not indevidos:
            print("   nenhum grant de tabela para as roles publicas — e o esperado")

        secao(f"quem tem privilegio em {SCHEMA}")
        for grantee, privilegio, tabelas in q(
            """
            SELECT grantee, privilege_type, count(*)
            FROM information_schema.role_table_grants
            WHERE table_schema = :s GROUP BY 1, 2 ORDER BY 1, 2
            """,
            s=SCHEMA,
        ):
            print(f"   {grantee:20s} {privilegio:10s} em {tabelas} tabela(s)")

        secao("objetos do schema")
        for tipo, quantos in q(
            """
            SELECT CASE relkind WHEN 'r' THEN 'tabelas' WHEN 'v' THEN 'views'
                                WHEN 'm' THEN 'views materializadas'
                                WHEN 'S' THEN 'sequences' WHEN 'p' THEN 'tabelas particionadas'
                                WHEN 'i' THEN 'indices' WHEN 'I' THEN 'indices particionados'
                                WHEN 'f' THEN 'tabelas externas (FDW)' WHEN 'c' THEN 'tipos compostos'
                                ELSE relkind::text END, count(*)
            FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = :s GROUP BY 1 ORDER BY 1
            """,
            s=SCHEMA,
        ):
            print(f"   {quantos:3d} {tipo}")
        seguranca_definer = q(
            """
            SELECT p.proname, pg_get_userbyid(p.proowner)
            FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = :s AND p.prosecdef
            """,
            s=SCHEMA,
        )
        for nome, dono in seguranca_definer:
            print(f"   ! funcao SECURITY DEFINER: {nome} (dona: {dono})")
            alertas.append(f"funcao SECURITY DEFINER em {SCHEMA}: {nome}")
        if not seguranca_definer:
            print("   nenhuma funcao SECURITY DEFINER — e o esperado")

        secao("estado do modulo")
        versao = q(f"SELECT version_num FROM {SCHEMA}.alembic_version_pessoas")  # noqa: S608
        print(f"   migration aplicada: {versao[0][0] if versao else '(nenhuma)'}")
        for tabela in ("usuario", "usuario_papel", "log_auditoria"):
            existe = q("SELECT to_regclass(:t) IS NOT NULL", t=f"{SCHEMA}.{tabela}")[0][
                0
            ]
            if existe:
                total = q(f"SELECT count(*) FROM {SCHEMA}.{tabela}")[0][0]  # noqa: S608
                print(f"   {tabela}: {total} linha(s)")

        secao("outros caminhos de saida de dado")
        servidores = q("SELECT srvname FROM pg_foreign_server")
        print(
            "   servidores externos (FDW):",
            ", ".join(s[0] for s in servidores) or "nenhum",
        )
        for (nome,) in servidores:
            alertas.append(f"servidor externo configurado: {nome}")
        gatilhos = q("SELECT evtname, evtevent FROM pg_event_trigger")
        print(
            "   event triggers:",
            ", ".join(f"{n} ({e})" for n, e in gatilhos) or "nenhum",
        )

    print("\n" + ("-" * 60))
    if alertas:
        print(f"{len(alertas)} ponto(s) para olhar:")
        for alerta in alertas:
            print(f"  - {alerta}")
        print("\nNem todo alerta e problema: no projeto compartilhado, roles do")
        print("time do financeiro aparecem como desconhecidas. O que nao pode e")
        print("role nossa com poder administrativo, herança de privilegio, ou")
        print("qualquer acesso das roles publicas ao schema pessoas.")
    else:
        print("nada fora do esperado")
    return 0


if __name__ == "__main__":
    sys.exit(main())
