"""schema public: pessoas sai do schema proprio e divide o `public` com o financeiro

Revision ID: 0008_public
Revises: 0007
Create Date: 2026-11-10

Mudanca de contrato (CONTRATO-PROJETO-CICLO.md, linha de 2026-11-10): os dois
modulos passam a viver no schema `public`, com o formato do `public` montado a
mao no Supabase. A contrapartida do financeiro e a migration `0002_public` dele,
que so roda depois desta.

**Move, nao copia.** `ALTER TABLE ... SET SCHEMA` leva junto dados, identity,
indices, GRANTs e gatilhos. Antes, as tabelas homonimas criadas a mao no
`public` sao apagadas — **so se estiverem vazias**; com qualquer linha, a
migration aborta e diz qual (nada com dado e apagado aqui).

**O que substitui a separacao por schema**, que era a primeira camada de
seguranca (PADROES_TECNICOS.md, "Data API do Supabase"):

- RLS ligado em toda tabela deste modulo, com politica explicita por role de
  aplicacao. `anon` e `authenticated` (a Data API do Supabase expoe o
  `public`) nao tem politica: mesmo que um GRANT vaze, nao leem nada.
- REVOKE de `anon`, `authenticated` e PUBLIC nas tabelas e nos default
  privileges do `public`. Condicional: esses roles so existem no Supabase.
- Nenhum default privilege para `pessoas_app`/`pessoas_backup` no `public`:
  ele valeria tambem para as tabelas do financeiro. **Tabela nova deste modulo
  recebe GRANT e politica explicitos na propria migration.**
- `log_auditoria` passa a ser das duas trilhas, separadas pela coluna `modulo`
  e por politica: `pessoas_app` so le e grava `modulo = 'pessoas'`.
- Gatilho de imutabilidade em `log_auditoria` (RN14): UPDATE, DELETE e TRUNCATE
  falham ate para a role dona. Antes desta migration, RN14 dependia so de REVOKE.

`downgrade` recusa: desfazer a unificacao e restaurar o backup feito antes de
aplicar (financeiro/docs/DEPLOY.md).
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision = "0008_public"
down_revision = "0007"
branch_labels = None
depends_on = None

ANTIGO = "pessoas"

TABELAS = (
    "eixo_atuacao",
    "organizacao",
    "organizacao_eixo",
    "papel",
    "usuario",
    "usuario_papel",
    "log_auditoria",
    "limite_login",
    "projeto",
    "ciclo",
    "dia_atividade",
)
NOVAS = ("projeto_membro",)

# O que o financeiro le deste modulo (era a migration 0007). Os GRANTs se movem
# com as tabelas; aqui entram so as politicas de RLS que deixam a leitura passar.
LIDAS_PELO_FINANCEIRO = ("projeto", "ciclo", "usuario", "papel", "usuario_papel")

# service_role tambem: ela recebe os mesmos default privileges no Supabase.
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")


def _existe(nome: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regclass(:n) IS NOT NULL"), {"n": nome}).scalar()


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _apagar_tabelas_feitas_a_mao(nomes) -> None:
    """Tabela criada a mao no `public` com o mesmo nome: apaga se vazia,
    aborta se tiver linha. CASCADE derruba so as FKs de outras tabelas feitas a
    mao que apontam para ela (as do financeiro, que a 0002 dele apaga)."""
    com_dado = []
    vazias = []
    for nome in nomes:
        if not _existe(f"public.{nome}"):
            continue
        linhas = op.get_bind().execute(sa.text(f'SELECT count(*) FROM public."{nome}"')).scalar()
        (com_dado if linhas else vazias).append(f"{nome} ({linhas})")
        if not linhas:
            op.execute(f'DROP TABLE public."{nome}" CASCADE')
    if com_dado:
        raise RuntimeError(
            "Ha tabelas com dado no schema public com o mesmo nome das deste modulo: "
            + ", ".join(com_dado)
            + ". Nada foi alterado. Confira se esse dado importa; se nao, esvazie "
            "essas tabelas e rode de novo. Ver financeiro/docs/DEPLOY.md."
        )


def upgrade() -> None:
    if not _existe(f"{ANTIGO}.usuario"):
        raise RuntimeError(
            f"{ANTIGO}.usuario nao existe: esta migration move o schema {ANTIGO} para o public "
            "e espera as migrations 0001-0007 aplicadas."
        )

    # A `alembic_version` feita a mao nao e de nenhum dos dois historicos (as
    # deles se chamam alembic_version_pessoas/_financeiro): sai mesmo com linha.
    op.execute("DROP TABLE IF EXISTS public.alembic_version")
    _apagar_tabelas_feitas_a_mao(TABELAS + NOVAS)

    # ------------------------------------------------------------ mover
    for tabela in TABELAS:
        op.execute(f"ALTER TABLE {ANTIGO}.{tabela} SET SCHEMA public")
    op.execute(f"ALTER FUNCTION {ANTIGO}.definir_atualizado_em() SET SCHEMA public")

    # ------------------------------------------------------------ formato do public
    op.create_table(
        "projeto_membro",
        sa.Column("projeto_id", sa.BigInteger(), sa.ForeignKey("public.projeto.id", name="fk_projeto_membro_projeto_id_projeto"), primary_key=True),
        sa.Column("usuario_id", sa.BigInteger(), sa.ForeignKey("public.usuario.id", name="fk_projeto_membro_usuario_id_usuario"), primary_key=True),
        sa.Column("papel", sa.String(20), server_default=sa.text("'membro'"), nullable=False),
        sa.Column("adicionado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("adicionado_por", sa.BigInteger(), sa.ForeignKey("public.usuario.id", name="fk_projeto_membro_adicionado_por_usuario"), nullable=True),
        sa.CheckConstraint(
            "papel IN ('coordenador', 'educador', 'membro', 'fiscal', 'leitura')",
            name="papel",
        ),
        sa.PrimaryKeyConstraint("projeto_id", "usuario_id", name="pk_projeto_membro"),
        schema="public",
    )
    op.create_index("ix_projeto_membro_usuario_id", "projeto_membro", ["usuario_id"], schema="public")

    # Papeis do financeiro na lista unica (docs/PERSONAS.md).
    op.execute(
        """
        INSERT INTO public.papel (codigo, descricao)
        SELECT v.codigo, v.descricao FROM (VALUES
            ('tesouraria', 'Tesouraria: registra e altera lancamentos financeiros'),
            ('diretoria', 'Diretoria: consulta o financeiro e a prestacao de contas')
        ) AS v(codigo, descricao)
        WHERE NOT EXISTS (SELECT 1 FROM public.papel p WHERE p.codigo = v.codigo)
        """
    )

    # ------------------------------------------------------------ auditoria das duas trilhas
    op.add_column(
        "log_auditoria",
        sa.Column("modulo", sa.String(20), server_default=sa.text("'pessoas'"), nullable=False),
        schema="public",
    )
    op.add_column("log_auditoria", sa.Column("antes", postgresql.JSONB(), nullable=True), schema="public")
    op.add_column("log_auditoria", sa.Column("depois", postgresql.JSONB(), nullable=True), schema="public")
    op.create_check_constraint(
        "modulo", "log_auditoria", "modulo IN ('pessoas', 'financeiro')", schema="public"
    )
    op.create_index(
        "ix_log_auditoria_modulo", "log_auditoria", ["modulo", "entidade", "entidade_id"], schema="public"
    )
    op.execute(
        """
        CREATE FUNCTION public.log_auditoria_imutavel() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog AS $$
        BEGIN
            RAISE EXCEPTION 'log_auditoria e somente insercao (RN14)';
        END
        $$
        """
    )
    op.execute("REVOKE EXECUTE ON FUNCTION public.log_auditoria_imutavel() FROM PUBLIC")
    op.execute(
        "CREATE TRIGGER log_auditoria_imutavel BEFORE UPDATE OR DELETE ON public.log_auditoria "
        "FOR EACH ROW EXECUTE FUNCTION public.log_auditoria_imutavel()"
    )
    op.execute(
        "CREATE TRIGGER log_auditoria_sem_truncate BEFORE TRUNCATE ON public.log_auditoria "
        "FOR EACH STATEMENT EXECUTE FUNCTION public.log_auditoria_imutavel()"
    )

    # ------------------------------------------------------------ privilegio e RLS
    op.execute("GRANT USAGE ON SCHEMA public TO pessoas_app, pessoas_backup")
    financeiro = _role_existe("financeiro_app")
    if financeiro:
        op.execute("GRANT USAGE ON SCHEMA public TO financeiro_app")

    # projeto_membro ainda nao tem rota: so a role de backup le.
    op.execute("GRANT SELECT ON public.projeto_membro TO pessoas_backup")

    for tabela in TABELAS + NOVAS:
        op.execute(f"REVOKE ALL ON public.{tabela} FROM PUBLIC")
        op.execute(f"ALTER TABLE public.{tabela} ENABLE ROW LEVEL SECURITY")
        if tabela == "log_auditoria":
            # Cada modulo so ve a propria trilha. A pessoas_app nem tem
            # privilegio de coluna em `modulo` (0004): o default e 'pessoas'.
            op.execute(
                "CREATE POLICY pessoas_app_trilha ON public.log_auditoria FOR ALL TO pessoas_app "
                "USING (modulo = 'pessoas') WITH CHECK (modulo = 'pessoas')"
            )
            op.execute(
                "CREATE POLICY pessoas_backup_trilha ON public.log_auditoria FOR SELECT TO pessoas_backup "
                "USING (modulo = 'pessoas')"
            )
            continue
        if tabela not in NOVAS:
            op.execute(
                f"CREATE POLICY pessoas_app_tudo ON public.{tabela} FOR ALL TO pessoas_app "
                "USING (true) WITH CHECK (true)"
            )
        op.execute(f"CREATE POLICY pessoas_backup_leitura ON public.{tabela} FOR SELECT TO pessoas_backup USING (true)")
        if financeiro and tabela in LIDAS_PELO_FINANCEIRO:
            op.execute(
                f"CREATE POLICY financeiro_app_leitura ON public.{tabela} FOR SELECT TO financeiro_app USING (true)"
            )

    # A tabela de versao do Alembic tambem mora no public: so a dona le.
    op.execute("ALTER TABLE public.alembic_version_pessoas ENABLE ROW LEVEL SECURITY")

    for role in ROLES_DA_DATA_API:
        if not _role_existe(role):
            continue
        op.execute(f"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {role}")
        op.execute(f"REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {role}")
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {role}")
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {role}")

    # ------------------------------------------------------------ fim do schema antigo
    # Os default privileges eram por schema (0001, 0002, 0004, 0005); sem
    # zera-los o DROP SCHEMA falha por dependencia.
    for objeto in ("TABLES", "SEQUENCES"):
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA {ANTIGO} REVOKE ALL ON {objeto} FROM pessoas_app")
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA {ANTIGO} REVOKE ALL ON {objeto} FROM pessoas_backup")
    # Em banco criado do zero existe a view de compatibilidade do env.py.
    op.execute(f"DROP VIEW IF EXISTS {ANTIGO}.alembic_version")
    op.execute(f"DROP SCHEMA {ANTIGO}")


def downgrade() -> None:
    raise RuntimeError(
        "0008_public nao tem downgrade: desfazer a unificacao no public e restaurar o "
        "backup feito antes de aplicar (financeiro/docs/DEPLOY.md)."
    )
