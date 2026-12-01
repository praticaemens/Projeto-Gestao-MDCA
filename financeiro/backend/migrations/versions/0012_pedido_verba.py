"""pedido de verba: quem trabalha no projeto pede, o perfil financeiro decide

Revision ID: 0012_pedido_verba
Revises: 0011_rotulo_publico
Create Date: 2026-12-01

Spec em docs/PEDIDOS_DE_VERBA.md. Aprovar cria o lancamento de saida
`A pagar` (FK `lancamento_id`, unica). Mesmo modelo de seguranca da 0007
(orcamento): RLS com politica para a `financeiro_app`, GRANT explicito e sem
DELETE — pedido nao se apaga, se rejeita ou cancela. Nada para as roles da
Data API do Supabase.
"""

import sqlalchemy as sa
from alembic import op

revision = "0012_pedido_verba"
down_revision = "0011_rotulo_publico"
branch_labels = None
depends_on = None

ROLE = "financeiro_app"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

SITUACAO_DO_PEDIDO = (
    "(status = 'pendente' AND decidido_por IS NULL AND decidido_em IS NULL "
    "AND motivo_decisao IS NULL AND lancamento_id IS NULL) "
    "OR (status = 'aprovado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NOT NULL) "
    "OR (status = 'rejeitado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NULL AND motivo_decisao IS NOT NULL AND length(btrim(motivo_decisao)) > 0) "
    "OR (status = 'cancelado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NULL)"
)


def _fk(coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"public.{alvo}.id", name=f"fk_pedido_verba_{coluna}_{alvo}")


def _carimbo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def upgrade() -> None:
    op.create_table(
        "pedido_verba",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), _fk("projeto_id", "projeto"), nullable=False),
        sa.Column("ciclo_id", sa.BigInteger(), _fk("ciclo_id", "ciclo"), nullable=True),
        sa.Column("categoria_id", sa.BigInteger(), _fk("categoria_id", "categoria"), nullable=False),
        sa.Column("descricao", sa.String(200), nullable=False),
        sa.Column("justificativa", sa.Text(), server_default="", nullable=False),
        sa.Column("valor", sa.Numeric(14, 2), nullable=False),
        sa.Column("necessario_ate", sa.Date(), nullable=True),
        sa.Column("fornecedor", sa.String(200), server_default="", nullable=False),
        sa.Column("status", sa.String(20), server_default=sa.text("'pendente'"), nullable=False),
        sa.Column("solicitante_id", sa.BigInteger(), _fk("solicitante_id", "usuario"), nullable=False),
        sa.Column("decidido_por", sa.BigInteger(), _fk("decidido_por", "usuario"), nullable=True),
        sa.Column("decidido_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_decisao", sa.Text(), nullable=True),
        sa.Column("lancamento_id", sa.BigInteger(), _fk("lancamento_id", "lancamento"), nullable=True),
        _carimbo("criado_em"),
        _carimbo("atualizado_em"),
        sa.CheckConstraint(
            "status IN ('pendente', 'aprovado', 'rejeitado', 'cancelado')", name="ck_pedido_verba_status"
        ),
        sa.CheckConstraint("valor > 0", name="ck_pedido_verba_valor_positivo"),
        sa.CheckConstraint("length(btrim(descricao)) > 0", name="ck_pedido_verba_descricao"),
        sa.CheckConstraint(SITUACAO_DO_PEDIDO, name="ck_pedido_verba_situacao"),
        sa.PrimaryKeyConstraint("id", name="pk_pedido_verba"),
        sa.UniqueConstraint("lancamento_id", name="uq_pedido_verba_lancamento_id"),
        schema="public",
    )
    op.create_index("ix_pedido_verba_projeto_id", "pedido_verba", ["projeto_id"], schema="public")
    op.create_index("ix_pedido_verba_solicitante_id", "pedido_verba", ["solicitante_id"], schema="public")
    op.create_index(
        "ix_pedido_verba_status_criado_em", "pedido_verba", ["status", "criado_em"], schema="public"
    )

    op.execute("REVOKE ALL ON public.pedido_verba FROM PUBLIC")
    op.execute(f"GRANT SELECT, INSERT, UPDATE ON public.pedido_verba TO {ROLE}")
    op.execute("ALTER TABLE public.pedido_verba ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY {ROLE}_pedido_verba ON public.pedido_verba FOR ALL TO {ROLE} "
        "USING (true) WITH CHECK (true)"
    )
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON public.pedido_verba FROM {role}")


def downgrade() -> None:
    op.execute(f"DROP POLICY IF EXISTS {ROLE}_pedido_verba ON public.pedido_verba")
    op.drop_table("pedido_verba", schema="public")
