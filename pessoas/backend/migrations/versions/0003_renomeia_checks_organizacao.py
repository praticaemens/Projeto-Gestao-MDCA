"""renomeia as CHECK constraints de organizacao (prefixo duplicado)

Achado em revisao adversarial, confirmado lendo `pg_constraint`.

A `naming_convention` de core/db.py usa o token `%(constraint_name)s` para
`ck`. Quando uma CheckConstraint ja e declarada com o nome completo
("ck_organizacao_singleton"), o SQLAlchemy interpola esse nome DENTRO da
convencao e o nome real vira `ck_organizacao_ck_organizacao_singleton`.

Models e banco concordavam entre si (a convencao roda dos dois lados), entao
o autogenerate nao acusava nada — mas ambos divergiam do nome documentado em
plano.md 2.2. Isso importa porque o nome da constraint aparece na mensagem
de IntegrityError que a API vai traduzir para erro amigavel, e porque
qualquer `op.drop_constraint("ck_organizacao_singleton")` futuro falharia.

Correcao: os models passam a declarar o nome CURTO ("singleton"), deixando a
convencao prefixar; esta migration renomeia o que ja esta no banco.

Revision ID: 0003
Revises: 0002
Create Date: 2026-09-08
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"

RENOMEACOES = (
    ("ck_organizacao_ck_organizacao_singleton", "ck_organizacao_singleton"),
    (
        "ck_organizacao_ck_organizacao_capacidade_positiva",
        "ck_organizacao_capacidade_positiva",
    ),
)


def upgrade() -> None:
    for antigo, novo in RENOMEACOES:
        op.execute(
            f"ALTER TABLE {SCHEMA}.organizacao RENAME CONSTRAINT {antigo} TO {novo}"
        )


def downgrade() -> None:
    for antigo, novo in RENOMEACOES:
        op.execute(
            f"ALTER TABLE {SCHEMA}.organizacao RENAME CONSTRAINT {novo} TO {antigo}"
        )
