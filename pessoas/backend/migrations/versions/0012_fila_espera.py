"""fila de espera (spec 003)

Revision ID: 0012_fila_espera
Revises: 0011_familia_responsavel
Create Date: 2026-11-30

Candidato a vaga, separado do cadastro de crianca (RN02). Mesmo modelo de
seguranca da `0009_telas_mdca`: RLS, politica por role, GRANT por coluna, sem
DELETE, nada para a Data API nem para o financeiro.
"""

import sqlalchemy as sa
from alembic import op

revision = "0012_fila_espera"
down_revision = "0011_familia_responsavel"
branch_labels = None
depends_on = None

S = "public"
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
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _fk(tabela: str, coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{S}.{alvo}.id", name=f"fk_{tabela}_{coluna}_{alvo}")


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "fila_espera",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("contato_responsavel", sa.String(200), nullable=True),
        sa.Column(
            "projeto_interesse_id",
            sa.BigInteger(),
            _fk("fila_espera", "projeto_interesse_id", "projeto"),
            nullable=True,
        ),
        sa.Column("entrou_em", sa.Date(), nullable=False),
        sa.Column(
            "aprovacao_externa", sa.String(20), nullable=False, server_default=sa.text("'nao_depende'")
        ),
        sa.Column("aprovacao_externa_em", sa.Date(), nullable=True),
        sa.Column("aprovacao_externa_obs", sa.String(500), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'aguardando'")),
        sa.Column("crianca_id", sa.BigInteger(), _fk("fila_espera", "crianca_id", "crianca"), nullable=True),
        sa.Column("admitido_em", sa.Date(), nullable=True),
        sa.Column("encerrado_em", sa.Date(), nullable=True),
        sa.Column("motivo_encerramento", sa.String(500), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("length(btrim(nome)) > 0", name="ck_fila_espera_nome"),
        sa.CheckConstraint(
            "aprovacao_externa IN ('nao_depende', 'aguardando', 'aprovada', 'dispensada')",
            name="ck_fila_espera_aprovacao_externa",
        ),
        sa.CheckConstraint("status IN ('aguardando', 'admitido', 'encerrado')", name="ck_fila_espera_status"),
        sa.CheckConstraint(SITUACAO_COERENTE, name="ck_fila_espera_situacao"),
        sa.PrimaryKeyConstraint("id", name="pk_fila_espera"),
        schema=S,
    )
    op.create_index("ix_fila_espera_status_entrou_em", "fila_espera", ["status", "entrou_em"], schema=S)
    op.create_index(
        "uq_fila_espera_crianca_id",
        "fila_espera",
        ["crianca_id"],
        unique=True,
        schema=S,
        postgresql_where=sa.text("crianca_id IS NOT NULL"),
    )
    op.execute(
        f"CREATE TRIGGER tg_fila_espera_atualizado_em BEFORE UPDATE ON {S}.fila_espera "
        f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
    )

    op.execute(f"REVOKE ALL ON {S}.fila_espera FROM PUBLIC")
    op.execute(f"GRANT SELECT ON {S}.fila_espera TO pessoas_app")
    op.execute(f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {S}.fila_espera TO pessoas_app")
    op.execute(f"GRANT SELECT ON {S}.fila_espera TO pessoas_backup")
    op.execute(f"ALTER TABLE {S}.fila_espera ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {S}.fila_espera FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )
    op.execute(f"CREATE POLICY pessoas_backup_leitura ON {S}.fila_espera FOR SELECT TO pessoas_backup USING (true)")
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON {S}.fila_espera FROM {role}")


def downgrade() -> None:
    op.drop_table("fila_espera", schema=S)
