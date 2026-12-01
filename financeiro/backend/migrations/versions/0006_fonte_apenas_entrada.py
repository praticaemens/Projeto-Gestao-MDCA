"""permite fonte de recursos somente em entradas

Revision ID: 0006_fonte_apenas_entrada
Revises: 0005_projeto_obrigatorio
Create Date: 2026-11-29

Valores historicos de saidas sao preservados; novos lancamentos de saida
passam a gravar fonte_recurso como NULL.
"""

from alembic import op
import sqlalchemy as sa

revision = "0006_fonte_apenas_entrada"
down_revision = "0005_projeto_obrigatorio"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "lancamento",
        "fonte_recurso",
        existing_type=sa.String(length=30),
        existing_nullable=False,
        nullable=True,
    )
    op.create_check_constraint(
        op.f("ck_lancamento_fonte_entrada_obrigatoria"),
        "lancamento",
        "tipo <> 'entrada' OR fonte_recurso IS NOT NULL",
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM public.lancamento WHERE fonte_recurso IS NULL) THEN
                RAISE EXCEPTION
                    'Nao e possivel exigir fonte de recursos: existem lancamentos sem fonte.';
            END IF;
        END
        $$;
        """
    )
    op.alter_column(
        "lancamento",
        "fonte_recurso",
        existing_type=sa.String(length=30),
        existing_nullable=True,
        nullable=False,
    )
    op.drop_constraint(
        op.f("ck_lancamento_fonte_entrada_obrigatoria"),
        "lancamento",
        type_="check",
    )
