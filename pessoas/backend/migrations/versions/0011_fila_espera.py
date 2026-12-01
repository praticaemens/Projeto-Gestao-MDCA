"""fila de espera (spec 003)

Candidato a vaga, separado do cadastro de crianca (RN02). Sem DELETE para a
aplicacao, privilegio por coluna, trigger de `atualizado_em`, nada para o
financeiro.

--- RENUMERADA E ADAPTADA AO `public` EM 2026-11-17 ---
Era `revision = "0009"`, `down_revision = "0008"` (a 0008_criancas_familias),
`SCHEMA = "pessoas"`. Tres coisas mudaram desde que ela foi escrita:

1. A 0008_public moveu tudo para o `public` e fez `DROP SCHEMA pessoas`.
   Com o schema antigo a migration falha: o schema nao existe.
2. A 0009_telas_mdca ja criou `crianca` no `public`. Esta migration passa a
   referenciar aquela `crianca`, nao a da 0008_criancas_familias (que nao
   entrou na main). So usa `crianca.id`, entao serve igual.
3. **RLS.** No schema `pessoas` a propria separacao de schema era a
   fronteira e a 0002 dava privilegio por default. No `public` nao ha
   default privilege nenhum (0008_public) e a Data API do Supabase enxerga
   a tabela: sem RLS, `fila_espera` ficaria legivel por `anon`. Regra do
   CLAUDE.md da raiz: "Toda tabela nova no `public` nasce com RLS ligado,
   politica para a role de aplicacao do modulo e GRANT explicito".
   O `GRANT SELECT` tambem passou a ser explicito pelo mesmo motivo.

Revision ID: 0011
Revises: 0010
Create Date: 2026-11-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

SITUACAO_COERENTE = (
    "(status = 'aguardando' AND crianca_id IS NULL AND admitido_em IS NULL "
    "AND encerrado_em IS NULL AND motivo_encerramento IS NULL) "
    "OR (status = 'admitido' AND crianca_id IS NOT NULL AND admitido_em IS NOT NULL "
    "AND encerrado_em IS NULL AND motivo_encerramento IS NULL) "
    "OR (status = 'encerrado' AND crianca_id IS NULL AND admitido_em IS NULL "
    "AND encerrado_em IS NOT NULL AND motivo_encerramento IS NOT NULL "
    "AND length(btrim(motivo_encerramento)) > 0)"
)

COLUNAS = (
    "nome, contato_responsavel, projeto_interesse_id, entrou_em, "
    "aprovacao_externa, aprovacao_externa_em, aprovacao_externa_obs, status, "
    "crianca_id, admitido_em, encerrado_em, motivo_encerramento"
)


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(
        sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}
    ).scalar()


def upgrade() -> None:
    op.create_table(
        "fila_espera",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("contato_responsavel", sa.String(200), nullable=True),
        sa.Column(
            "projeto_interesse_id",
            sa.BigInteger(),
            sa.ForeignKey(
                f"{SCHEMA}.projeto.id", name="fk_fila_espera_projeto_interesse_id_projeto"
            ),
            nullable=True,
        ),
        sa.Column("entrou_em", sa.Date(), nullable=False),
        sa.Column(
            "aprovacao_externa",
            sa.String(20),
            nullable=False,
            server_default=sa.text("'nao_depende'"),
        ),
        sa.Column("aprovacao_externa_em", sa.Date(), nullable=True),
        sa.Column("aprovacao_externa_obs", sa.String(500), nullable=True),
        sa.Column(
            "status", sa.String(20), nullable=False, server_default=sa.text("'aguardando'")
        ),
        sa.Column(
            "crianca_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.crianca.id", name="fk_fila_espera_crianca_id_crianca"),
            nullable=True,
        ),
        sa.Column("admitido_em", sa.Date(), nullable=True),
        sa.Column("encerrado_em", sa.Date(), nullable=True),
        sa.Column("motivo_encerramento", sa.String(500), nullable=True),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("length(btrim(nome)) > 0", name="ck_fila_espera_nome"),
        sa.CheckConstraint(
            "aprovacao_externa IN ('nao_depende', 'aguardando', 'aprovada', 'dispensada')",
            name="ck_fila_espera_aprovacao_externa",
        ),
        sa.CheckConstraint(
            "status IN ('aguardando', 'admitido', 'encerrado')", name="ck_fila_espera_status"
        ),
        sa.CheckConstraint(SITUACAO_COERENTE, name="ck_fila_espera_situacao"),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_fila_espera_status_entrou_em",
        "fila_espera",
        ["status", "entrou_em"],
        schema=SCHEMA,
    )
    op.create_index(
        "uq_fila_espera_crianca_id",
        "fila_espera",
        ["crianca_id"],
        unique=True,
        schema=SCHEMA,
        postgresql_where=sa.text("crianca_id IS NOT NULL"),
    )

    # ------------------------------------------------------------ privilegio e RLS
    op.execute(f"REVOKE ALL ON {SCHEMA}.fila_espera FROM PUBLIC")
    op.execute(f"GRANT SELECT ON {SCHEMA}.fila_espera TO pessoas_app")
    op.execute(
        f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {SCHEMA}.fila_espera TO pessoas_app"
    )
    op.execute(f"GRANT SELECT ON {SCHEMA}.fila_espera TO pessoas_backup")
    op.execute(f"ALTER TABLE {SCHEMA}.fila_espera ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {SCHEMA}.fila_espera FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )
    op.execute(
        f"CREATE POLICY pessoas_backup_leitura ON {SCHEMA}.fila_espera "
        "FOR SELECT TO pessoas_backup USING (true)"
    )
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON {SCHEMA}.fila_espera FROM {role}")

    op.execute(
        f"CREATE TRIGGER tg_fila_espera_atualizado_em "
        f"BEFORE UPDATE ON {SCHEMA}.fila_espera "
        f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
    )


def downgrade() -> None:
    op.execute(f"DROP TRIGGER tg_fila_espera_atualizado_em ON {SCHEMA}.fila_espera")
    op.drop_index("uq_fila_espera_crianca_id", table_name="fila_espera", schema=SCHEMA)
    op.drop_index("ix_fila_espera_status_entrou_em", table_name="fila_espera", schema=SCHEMA)
    op.drop_table("fila_espera", schema=SCHEMA)
