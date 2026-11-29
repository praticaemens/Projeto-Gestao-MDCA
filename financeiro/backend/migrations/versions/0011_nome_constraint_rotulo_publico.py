"""alinha nome da unicidade do rótulo público ao metadata

Revision ID: 0011_rotulo_publico
Revises: 0010_transparencia_permissoes
Create Date: 2026-11-29
"""

from alembic import op

revision = "0011_rotulo_publico"
down_revision = "0010_transparencia_permissoes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """DO $$ BEGIN
        IF EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.mapeamento_categoria_publica'::regclass
              AND conname = 'uq_mapeamento_categoria_publica_rotulo'
        ) AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.mapeamento_categoria_publica'::regclass
              AND conname = 'uq_mapeamento_categoria_publica_rotulo_publico'
        ) THEN
            ALTER TABLE public.mapeamento_categoria_publica
              RENAME CONSTRAINT uq_mapeamento_categoria_publica_rotulo
              TO uq_mapeamento_categoria_publica_rotulo_publico;
        END IF;
        END $$"""
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE public.mapeamento_categoria_publica "
        "RENAME CONSTRAINT uq_mapeamento_categoria_publica_rotulo_publico "
        "TO uq_mapeamento_categoria_publica_rotulo"
    )
