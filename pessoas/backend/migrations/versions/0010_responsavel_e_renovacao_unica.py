"""responsavel do projeto (US-05)

Uma mudanca, aditiva:

**`projeto.responsavel_id`** (US-05): FK para `usuario`, quem responde pelo
projeto — e quem ve a pendencia de renovacao quando um ciclo encerra
(US-06). NULLABLE no banco so por causa dos projetos que ja existem; a API
exige o campo na criacao. Entra no GRANT de INSERT/UPDATE de `pessoas_app`
(privilegio por coluna, mesmo padrao da 0006).

**Afeta o financeiro:** `financeiro_app` tem `SELECT` na tabela `projeto`
inteira, entao passa a ver a coluna nova. E so um id de usuario — eles ja
leem `usuario.id/nome` para autenticar. Registrado no
`CONTRATO-PROJETO-CICLO.md`, "Historico de mudancas".

**Ordem de deploy:** esta migration tem de ser aplicada em producao ANTES
do deploy do codigo que mapeia `responsavel_id` — sem a coluna, todo SELECT
de `Projeto` da 500 (`pessoas/docs/DEPLOY.md`).

A primeira versao desta migration tambem criava o indice UNIQUE parcial
`uq_ciclo_renovacao_de_ciclo_id` ("cada ciclo e renovado no maximo uma
vez"). Saiu na revisao do PR #12 (D-12-1): a regra e provisoria (pergunta
P-6 da spec 002) e fica so no servico, facil de desfazer. O nome do arquivo
ficou como estava.

--- RENUMERADA EM 2026-11-17 ---
Era `revision = "0008"`, `down_revision = "0007"`, `SCHEMA = "pessoas"`.
A main andou: a 0008_public moveu tudo para o `public` e executou
`DROP SCHEMA pessoas`, e a 0009_telas_mdca entrou depois. Mantido o
"0008" o Alembic via duas cabecas (esta e a 0009_telas_mdca) e
`alembic upgrade head` falhava; mantido o schema `pessoas`, a migration
falhava porque o schema nao existe mais.

Nao precisa de bloco de RLS: `projeto` ja nasceu com RLS e politica na
0008_public, e coluna nova herda a politica da tabela.

Revision ID: 0010
Revises: 0009_telas_mdca
Create Date: 2026-10-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009_telas_mdca"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "public"


def upgrade() -> None:
    op.add_column(
        "projeto",
        sa.Column(
            "responsavel_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id", name="fk_projeto_responsavel_id_usuario"),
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


def downgrade() -> None:
    op.execute(
        f"REVOKE INSERT (responsavel_id), UPDATE (responsavel_id) "
        f"ON {SCHEMA}.projeto FROM pessoas_app"
    )
    op.drop_index("ix_projeto_responsavel_id", table_name="projeto", schema=SCHEMA)
    op.drop_column("projeto", "responsavel_id", schema=SCHEMA)
