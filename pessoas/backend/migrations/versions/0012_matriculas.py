"""matriculas (spec 005)

Crianca <-> ciclo (RN05). Sem DELETE: matricula encerrada fica no historico.
O UNIQUE parcial garante uma so matricula ATIVA por (crianca, ciclo) mesmo
com duas requisicoes simultaneas. Nada para o financeiro: matricula e dado
de crianca.

--- RENUMERADA E ADAPTADA AO `public` EM 2026-11-17 ---
Era `revision = "0010"`, `down_revision = "0009"`, `SCHEMA = "pessoas"`.
Ver a nota da 0011_fila_espera: schema `pessoas` nao existe mais
(0008_public fez `DROP SCHEMA`), `crianca` agora e a da 0009_telas_mdca, e
toda tabela nova no `public` precisa de RLS por causa da Data API do
Supabase. `matricula` guarda vinculo de crianca com ciclo — sem RLS ficaria
legivel por `anon`.

Revision ID: 0012
Revises: 0011
Create Date: 2026-11-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

COLUNAS = (
    "crianca_id, ciclo_id, data_entrada, data_saida, status, motivo_saida, "
    "origem_matricula_id"
)


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(
        sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}
    ).scalar()


def upgrade() -> None:
    op.create_table(
        "matricula",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "crianca_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.crianca.id", name="fk_matricula_crianca_id_crianca"),
            nullable=False,
        ),
        sa.Column(
            "ciclo_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.ciclo.id", name="fk_matricula_ciclo_id_ciclo"),
            nullable=False,
        ),
        sa.Column("data_entrada", sa.Date(), nullable=False),
        sa.Column("data_saida", sa.Date(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'ativa'")),
        sa.Column("motivo_saida", sa.String(500), nullable=True),
        sa.Column(
            "origem_matricula_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.matricula.id", name="fk_matricula_origem_matricula_id"),
            nullable=True,
        ),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("status IN ('ativa', 'encerrada')", name="ck_matricula_status"),
        sa.CheckConstraint(
            "(status = 'ativa' AND data_saida IS NULL AND motivo_saida IS NULL) "
            "OR (status = 'encerrada' AND data_saida IS NOT NULL "
            "AND motivo_saida IS NOT NULL AND length(btrim(motivo_saida)) > 0)",
            name="ck_matricula_situacao",
        ),
        sa.CheckConstraint("data_saida >= data_entrada", name="ck_matricula_periodo"),
        sa.CheckConstraint("origem_matricula_id <> id", name="ck_matricula_origem"),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_matricula_ciclo_id_status", "matricula", ["ciclo_id", "status"], schema=SCHEMA
    )
    op.create_index("ix_matricula_crianca_id", "matricula", ["crianca_id"], schema=SCHEMA)
    op.create_index(
        "uq_matricula_ativa_crianca_ciclo",
        "matricula",
        ["crianca_id", "ciclo_id"],
        unique=True,
        schema=SCHEMA,
        postgresql_where=sa.text("status = 'ativa'"),
    )

    # ------------------------------------------------------------ privilegio e RLS
    op.execute(f"REVOKE ALL ON {SCHEMA}.matricula FROM PUBLIC")
    op.execute(f"GRANT SELECT ON {SCHEMA}.matricula TO pessoas_app")
    op.execute(
        f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {SCHEMA}.matricula TO pessoas_app"
    )
    op.execute(f"GRANT SELECT ON {SCHEMA}.matricula TO pessoas_backup")
    op.execute(f"ALTER TABLE {SCHEMA}.matricula ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {SCHEMA}.matricula FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )
    op.execute(
        f"CREATE POLICY pessoas_backup_leitura ON {SCHEMA}.matricula "
        "FOR SELECT TO pessoas_backup USING (true)"
    )
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON {SCHEMA}.matricula FROM {role}")

    op.execute(
        f"CREATE TRIGGER tg_matricula_atualizado_em "
        f"BEFORE UPDATE ON {SCHEMA}.matricula "
        f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
    )


def downgrade() -> None:
    op.execute(f"DROP TRIGGER tg_matricula_atualizado_em ON {SCHEMA}.matricula")
    op.drop_index("uq_matricula_ativa_crianca_ciclo", table_name="matricula", schema=SCHEMA)
    op.drop_index("ix_matricula_crianca_id", table_name="matricula", schema=SCHEMA)
    op.drop_index("ix_matricula_ciclo_id_status", table_name="matricula", schema=SCHEMA)
    op.drop_table("matricula", schema=SCHEMA)
