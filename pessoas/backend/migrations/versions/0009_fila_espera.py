"""fila de espera (spec 003)

Candidato a vaga, separado do cadastro de crianca (RN02). Mesmos padroes da
0008: sem DELETE para a aplicacao, privilegio por coluna, trigger de
`atualizado_em`, nada para o financeiro.

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"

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


def upgrade() -> None:
    op.create_table(
        "fila_espera",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("contato_responsavel", sa.String(200), nullable=True),
        sa.Column(
            "projeto_interesse_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.projeto.id"),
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
            "crianca_id", sa.BigInteger(), sa.ForeignKey(f"{SCHEMA}.crianca.id"), nullable=True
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

    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.fila_espera FROM pessoas_app")
    op.execute(
        f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {SCHEMA}.fila_espera TO pessoas_app"
    )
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
