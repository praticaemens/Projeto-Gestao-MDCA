"""persiste pendencia documental da nota fiscal

Revision ID: 0004_nf_pendente
Revises: 0003_item_permissoes
Create Date: 2026-11-28

Registros existentes recebem false. Nao ha inferencia confiavel de NF pendente
para pagamentos Pago antigos; o status Aguardando NF continua preservado.
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_nf_pendente"
down_revision = "0003_item_permissoes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "lancamento",
        sa.Column("nf_pendente", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.execute("GRANT SELECT (nf_pendente), INSERT (nf_pendente), UPDATE (nf_pendente) ON public.lancamento TO financeiro_app")


def downgrade() -> None:
    op.execute("REVOKE SELECT (nf_pendente), INSERT (nf_pendente), UPDATE (nf_pendente) ON public.lancamento FROM financeiro_app")
    op.drop_column("lancamento", "nf_pendente")
