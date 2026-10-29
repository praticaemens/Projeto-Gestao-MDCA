"""responsavel do projeto e renovacao unica de ciclo (US-05, US-07)

Duas mudancas, ambas aditivas:

1. **`projeto.responsavel_id`** (US-05): FK para `usuario`, quem responde
   pelo projeto — e quem ve a pendencia de renovacao quando um ciclo encerra
   (US-06). NULLABLE no banco so por causa dos projetos que ja existem; a API
   exige o campo na criacao. Entra no GRANT de INSERT/UPDATE de `pessoas_app`
   (privilegio por coluna, mesmo padrao da 0006).

   **Afeta o financeiro:** `financeiro_app` tem `SELECT` na tabela `projeto`
   inteira (0007), entao passa a ver a coluna nova. E so um id de usuario —
   eles ja leem `usuario.id/nome` para autenticar. Registrado no
   `CONTRATO-PROJETO-CICLO.md`, "Historico de mudancas".

2. **`uq_ciclo_renovacao_de_ciclo_id`** (US-07): indice UNIQUE parcial —
   cada ciclo e renovado no maximo uma vez. O servico ja confere isso com
   `FOR UPDATE`; o indice e a garantia que sobrevive a um bug no servico.
   Se ja houver dois ciclos renovando o mesmo ciclo, o `upgrade` falha —
   e o certo: alguem precisa decidir qual dos dois e a continuacao.

Revision ID: 0008
Revises: 0007
Create Date: 2026-10-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"


def upgrade() -> None:
    op.add_column(
        "projeto",
        sa.Column(
            "responsavel_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id"),
            nullable=True,
        ),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_projeto_responsavel_id", "projeto", ["responsavel_id"], schema=SCHEMA
    )
    op.execute(
        f"GRANT INSERT (responsavel_id), UPDATE (responsavel_id) "
        f"ON {SCHEMA}.projeto TO pessoas_app"
    )

    op.create_index(
        "uq_ciclo_renovacao_de_ciclo_id",
        "ciclo",
        ["renovacao_de_ciclo_id"],
        unique=True,
        schema=SCHEMA,
        postgresql_where=sa.text("renovacao_de_ciclo_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_ciclo_renovacao_de_ciclo_id", table_name="ciclo", schema=SCHEMA)
    op.execute(
        f"REVOKE INSERT (responsavel_id), UPDATE (responsavel_id) "
        f"ON {SCHEMA}.projeto FROM pessoas_app"
    )
    op.drop_index("ix_projeto_responsavel_id", table_name="projeto", schema=SCHEMA)
    op.drop_column("projeto", "responsavel_id", schema=SCHEMA)
