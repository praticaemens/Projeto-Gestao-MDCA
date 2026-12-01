"""baixa, classificacao de doadores e snapshots publicos agregados

Revision ID: 0009_baixa_doacoes_transparencia
Revises: 0008_categorias_item_padrao
Create Date: 2026-11-29
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0009_baixa_doacoes_transparencia"
down_revision = "0008_categorias_item_padrao"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("item", sa.Column("observacao_baixa", sa.Text(), nullable=True), schema="public")
    op.add_column(
        "lancamento",
        sa.Column(
            "tipo_doador", sa.String(length=20), server_default=sa.text("'nao_informado'"), nullable=False
        ),
        schema="public",
    )
    # A flag de anonimato legada é explícita; nenhum nome/documento é usado
    # para inferir pessoa ou instituição.
    op.execute(
        "UPDATE public.lancamento SET tipo_doador = 'anonimo' WHERE doador_anonimo IS TRUE"
    )
    op.create_check_constraint(
        "ck_lancamento_tipo_doador",
        "lancamento",
        "tipo_doador IN ('pessoa', 'instituicao', 'anonimo', 'nao_informado')",
        schema="public",
    )
    op.create_table(
        "mapeamento_categoria_publica",
        sa.Column("categoria_id", sa.BigInteger(), nullable=False),
        sa.Column("rotulo_publico", sa.String(length=100), nullable=False),
        sa.Column("criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["categoria_id"], ["public.categoria.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("categoria_id"),
        sa.UniqueConstraint("rotulo_publico", name="uq_mapeamento_categoria_publica_rotulo_publico"),
        schema="public",
    )
    op.create_table(
        "snapshot_transparencia",
        sa.Column("mes", sa.Date(), nullable=False),
        sa.Column("gerado_em", sa.DateTime(timezone=True), nullable=False),
        sa.Column("dados", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.PrimaryKeyConstraint("mes"),
        schema="public",
    )


def downgrade() -> None:
    op.drop_table("snapshot_transparencia", schema="public")
    op.drop_table("mapeamento_categoria_publica", schema="public")
    op.drop_constraint("ck_lancamento_tipo_doador", "lancamento", schema="public", type_="check")
    op.drop_column("lancamento", "tipo_doador", schema="public")
    op.drop_column("item", "observacao_baixa", schema="public")
