"""aloca orcamento anual por categoria

Revision ID: 0007_orcamento_categoria
Revises: 0006_fonte_apenas_entrada
Create Date: 2026-11-29

Adiciona a categoria como opcional para manter intactos os limites legados,
que continuam representando o total do projeto. A unicidade vale apenas para
limites novos/alocados por categoria.
"""

from alembic import op
import sqlalchemy as sa

revision = "0007_orcamento_categoria"
down_revision = "0006_fonte_apenas_entrada"
branch_labels = None
depends_on = None

ROLE = "financeiro_app"


def upgrade() -> None:
    op.add_column("orcamento", sa.Column("categoria_id", sa.BigInteger(), nullable=True))
    op.create_foreign_key(
        "fk_orcamento_categoria_id_categoria",
        "orcamento", "categoria", ["categoria_id"], ["id"],
    )
    op.create_index("ix_orcamento_categoria_id", "orcamento", ["categoria_id"])
    op.create_index(
        "uq_orcamento_projeto_exercicio_categoria",
        "orcamento", ["projeto_id", "exercicio", "categoria_id"],
        unique=True, postgresql_where=sa.text("categoria_id IS NOT NULL"),
    )

    # `orcamento` já tem RLS ligada desde 0002, porém era reservada à dona e
    # ainda não tinha política/grant de aplicação porque não havia endpoints.
    op.execute(f"GRANT SELECT, INSERT, UPDATE ON public.orcamento TO {ROLE}")
    op.execute(f"GRANT USAGE, SELECT ON SEQUENCE public.orcamento_id_seq TO {ROLE}")
    op.execute(
        f"CREATE POLICY {ROLE}_orcamento ON public.orcamento FOR ALL TO {ROLE} "
        "USING (true) WITH CHECK (true)"
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM public.orcamento WHERE categoria_id IS NOT NULL) THEN
                RAISE EXCEPTION
                    'Nao e possivel remover categoria_id: existem limites orcamentarios por categoria.';
            END IF;
        END
        $$;
        """
    )
    op.execute(f"DROP POLICY IF EXISTS {ROLE}_orcamento ON public.orcamento")
    op.execute(f"REVOKE ALL ON SEQUENCE public.orcamento_id_seq FROM {ROLE}")
    op.execute(f"REVOKE ALL ON public.orcamento FROM {ROLE}")
    op.drop_index("uq_orcamento_projeto_exercicio_categoria", table_name="orcamento")
    op.drop_index("ix_orcamento_categoria_id", table_name="orcamento")
    op.drop_constraint("fk_orcamento_categoria_id_categoria", "orcamento", type_="foreignkey")
    op.drop_column("orcamento", "categoria_id")
