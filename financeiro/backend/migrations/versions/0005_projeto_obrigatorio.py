"""torna projeto obrigatorio nos lancamentos financeiros

Revision ID: 0005_projeto_obrigatorio
Revises: 0004_nf_pendente
Create Date: 2026-11-29
"""

from alembic import op
import sqlalchemy as sa

revision = "0005_projeto_obrigatorio"
down_revision = "0004_nf_pendente"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM public.lancamento WHERE projeto_id IS NULL) THEN
                RAISE EXCEPTION
                    'Nao e possivel exigir projeto: existem lancamentos sem projeto para classificar.';
            END IF;
        END
        $$;
        """
    )
    op.alter_column(
        "lancamento",
        "projeto_id",
        existing_type=sa.BigInteger(),
        existing_nullable=True,
        nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "lancamento",
        "projeto_id",
        existing_type=sa.BigInteger(),
        existing_nullable=False,
        nullable=True,
    )
