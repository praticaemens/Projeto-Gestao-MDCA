"""concede ao app financeiro acesso restrito às tabelas de transparência

Revision ID: 0010_transparencia_permissoes
Revises: 0009_baixa_doacoes_transparencia
Create Date: 2026-11-29
"""

from alembic import op

revision = "0010_transparencia_permissoes"
down_revision = "0009_baixa_doacoes_transparencia"
branch_labels = None
depends_on = None

ROLE = "financeiro_app"


def upgrade() -> None:
    for tabela in ("mapeamento_categoria_publica", "snapshot_transparencia"):
        op.execute(f"REVOKE ALL ON public.{tabela} FROM PUBLIC")
        op.execute(f"ALTER TABLE public.{tabela} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY {ROLE}_tudo ON public.{tabela} FOR ALL TO {ROLE} "
            "USING (true) WITH CHECK (true)"
        )
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON public.mapeamento_categoria_publica TO {ROLE}"
    )
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE ON public.snapshot_transparencia TO {ROLE}"
    )


def downgrade() -> None:
    for tabela in ("mapeamento_categoria_publica", "snapshot_transparencia"):
        op.execute(f"DROP POLICY IF EXISTS {ROLE}_tudo ON public.{tabela}")
        op.execute(f"ALTER TABLE public.{tabela} DISABLE ROW LEVEL SECURITY")
        op.execute(f"REVOKE ALL ON public.{tabela} FROM {ROLE}")
