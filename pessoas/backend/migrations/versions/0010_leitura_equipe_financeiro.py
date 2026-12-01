"""libera leitura mínima de equipe para o Financeiro

Revision ID: 0010_leitura_equipe_financeiro
Revises: 0009_telas_mdca
Create Date: 2026-11-28

`projeto_membro` continua sob autoridade exclusiva de Pessoas. A role do
Financeiro consulta os três campos mínimos para autorização, sem escrita.
"""

from alembic import op

revision = "0010_leitura_equipe_financeiro"
down_revision = "0009_telas_mdca"
branch_labels = None
depends_on = None

ROLE = "financeiro_app"
TABELA = "public.projeto_membro"


def upgrade() -> None:
    op.execute(f"GRANT SELECT (projeto_id, usuario_id, papel) ON {TABELA} TO {ROLE}")
    op.execute(
        f"CREATE POLICY {ROLE}_leitura_projeto_membro ON {TABELA} "
        f"FOR SELECT TO {ROLE} USING (true)"
    )


def downgrade() -> None:
    op.execute(f"DROP POLICY IF EXISTS {ROLE}_leitura_projeto_membro ON {TABELA}")
    op.execute(f"REVOKE SELECT (projeto_id, usuario_id, papel) ON {TABELA} FROM {ROLE}")
