"""matriculas (spec 005)

Revision ID: 0013_matricula
Revises: 0012_fila_espera
Create Date: 2026-11-30

Crianca <-> ciclo (RN05). Sem DELETE: matricula encerrada fica no historico.
O UNIQUE parcial garante uma so matricula ATIVA por (crianca, ciclo) mesmo
com duas requisicoes simultaneas. Matricula e dado de crianca: nada para o
financeiro. Mesmo modelo de seguranca da `0009_telas_mdca`.
"""

import sqlalchemy as sa
from alembic import op

revision = "0013_matricula"
down_revision = "0012_fila_espera"
branch_labels = None
depends_on = None

S = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

COLUNAS = "crianca_id, ciclo_id, data_entrada, data_saida, status, motivo_saida, origem_matricula_id"


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _fk(tabela: str, coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{S}.{alvo}.id", name=f"fk_{tabela}_{coluna}_{alvo}")


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "matricula",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("crianca_id", sa.BigInteger(), _fk("matricula", "crianca_id", "crianca"), nullable=False),
        sa.Column("ciclo_id", sa.BigInteger(), _fk("matricula", "ciclo_id", "ciclo"), nullable=False),
        sa.Column("data_entrada", sa.Date(), nullable=False),
        sa.Column("data_saida", sa.Date(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'ativa'")),
        sa.Column("motivo_saida", sa.String(500), nullable=True),
        sa.Column(
            "origem_matricula_id",
            sa.BigInteger(),
            _fk("matricula", "origem_matricula_id", "matricula"),
            nullable=True,
        ),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("status IN ('ativa', 'encerrada')", name="ck_matricula_status"),
        sa.CheckConstraint(
            "(status = 'ativa' AND data_saida IS NULL AND motivo_saida IS NULL) "
            "OR (status = 'encerrada' AND data_saida IS NOT NULL "
            "AND motivo_saida IS NOT NULL AND length(btrim(motivo_saida)) > 0)",
            name="ck_matricula_situacao",
        ),
        sa.CheckConstraint("data_saida >= data_entrada", name="ck_matricula_periodo"),
        sa.CheckConstraint("origem_matricula_id <> id", name="ck_matricula_origem"),
        sa.PrimaryKeyConstraint("id", name="pk_matricula"),
        schema=S,
    )
    op.create_index("ix_matricula_ciclo_id_status", "matricula", ["ciclo_id", "status"], schema=S)
    op.create_index("ix_matricula_crianca_id", "matricula", ["crianca_id"], schema=S)
    op.create_index(
        "uq_matricula_ativa_crianca_ciclo",
        "matricula",
        ["crianca_id", "ciclo_id"],
        unique=True,
        schema=S,
        postgresql_where=sa.text("status = 'ativa'"),
    )
    op.execute(
        f"CREATE TRIGGER tg_matricula_atualizado_em BEFORE UPDATE ON {S}.matricula "
        f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
    )

    op.execute(f"REVOKE ALL ON {S}.matricula FROM PUBLIC")
    op.execute(f"GRANT SELECT ON {S}.matricula TO pessoas_app")
    op.execute(f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {S}.matricula TO pessoas_app")
    op.execute(f"GRANT SELECT ON {S}.matricula TO pessoas_backup")
    op.execute(f"ALTER TABLE {S}.matricula ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {S}.matricula FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )
    op.execute(f"CREATE POLICY pessoas_backup_leitura ON {S}.matricula FOR SELECT TO pessoas_backup USING (true)")
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON {S}.matricula FROM {role}")


def downgrade() -> None:
    op.drop_table("matricula", schema=S)
