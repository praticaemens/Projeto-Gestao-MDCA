"""semeia categorias padrao de inventario (`tipo = 'item'`)

Revision ID: 0008_categorias_item_padrao
Revises: 0007_orcamento_categoria
Create Date: 2026-11-29

O cadastro de itens de inventario exige categoria ativa com `tipo = 'item'`.
As migrations iniciais semearam apenas categorias de `entrada` e `saida`;
esta migration adiciona categorias iniciais de inventario de forma idempotente.
"""

from alembic import op
import sqlalchemy as sa

revision = "0008_categorias_item_padrao"
down_revision = "0007_orcamento_categoria"
branch_labels = None
depends_on = None

CATEGORIAS_ITEM = (
    "Material escolar e didático",
    "Equipamentos de informática",
    "Mobiliário",
    "Instrumentos e esportes",
    "Outros itens",
)


def upgrade() -> None:
    bind = op.get_bind()
    for nome in CATEGORIAS_ITEM:
        bind.execute(
            sa.text(
                "INSERT INTO public.categoria (nome, tipo, ativa) "
                "SELECT CAST(:nome AS varchar), 'item', true "
                "WHERE NOT EXISTS ("
                "  SELECT 1 FROM public.categoria "
                "  WHERE lower(nome) = lower(CAST(:nome AS text)) AND tipo = 'item'"
                ")"
            ),
            {"nome": nome},
        )


def downgrade() -> None:
    bind = op.get_bind()
    for nome in CATEGORIAS_ITEM:
        bind.execute(
            sa.text(
                "DELETE FROM public.categoria c "
                "WHERE lower(c.nome) = lower(:nome) AND c.tipo = 'item' "
                "AND NOT EXISTS (SELECT 1 FROM public.item i WHERE i.categoria_id = c.id)"
            ),
            {"nome": nome},
        )
