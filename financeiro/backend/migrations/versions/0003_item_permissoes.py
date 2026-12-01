"""concede privilegios e RLS de `item` para `financeiro_app`

Revision ID: 0003_item_permissoes
Revises: 0002_public
Create Date: 2026-11-28

A 0002_public criou `public.item` so para a role dona porque ainda nao havia
rotas de inventario. Estas permissoes habilitam as rotas de catalogo, baixa,
patrimonio e depreciacao sem conceder DELETE (historico preservado).
"""

from alembic import op

revision = "0003_item_permissoes"
down_revision = "0002_public"
branch_labels = None
depends_on = None

ROLE = "financeiro_app"


def upgrade() -> None:
    op.execute(f"GRANT SELECT, INSERT, UPDATE ON public.item TO {ROLE}")
    op.execute(
        f"CREATE POLICY {ROLE}_tudo ON public.item FOR ALL TO {ROLE} "
        "USING (true) WITH CHECK (true)"
    )


def downgrade() -> None:
    op.execute(f"DROP POLICY IF EXISTS {ROLE}_tudo ON public.item")
    op.execute(f"REVOKE SELECT, INSERT, UPDATE ON public.item FROM {ROLE}")
