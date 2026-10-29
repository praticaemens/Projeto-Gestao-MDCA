"""criancas, familias e responsaveis (spec 004)

Primeiras tabelas com dado pessoal de crianca. Tres consequencias, todas da
PADROES_TECNICOS.md secao 1 e do plano.md 004 secao 1:

- **Sem `DELETE`** em nenhuma das tres (RN01 e constituicao secao 4: pessoa
  nao se exclui). O default da 0002 ja nao concede; o teste de catalogo com
  allowlist de scripts/testa_privilegios.py falha se alguem conceder.
- **Nenhum `GRANT` para `financeiro_app`.** O contrato so cobre `projeto` e
  `ciclo`; o teste de catalogo da role do financeiro tambem pega isso.
- Privilegio por coluna, como a 0006: `id` e carimbos de tempo sao do banco.

Sem seed aqui: crianca e dado do cliente, nao vocabulario. Os dados
ficticios ficam em seeds/dados.py.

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

SITUACAO_COERENTE = (
    "(ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL) "
    "OR (NOT ativo AND desativado_em IS NOT NULL "
    "AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)"
)

COLUNAS = {
    "familia": "nome_referencia, endereco",
    "responsavel": (
        "familia_id, nome, parentesco, telefone, email, "
        "ativo, desativado_em, motivo_desativacao"
    ),
    "crianca": (
        "familia_id, nome, data_nascimento, ativo, desativado_em, motivo_desativacao"
    ),
}


def _carimbos() -> list[sa.Column]:
    return [
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    ]


def _situacao() -> list[sa.Column]:
    return [
        sa.Column("ativo", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("desativado_em", sa.Date(), nullable=True),
        sa.Column("motivo_desativacao", sa.String(500), nullable=True),
    ]


def _familia_id() -> sa.Column:
    return sa.Column(
        "familia_id",
        sa.BigInteger(),
        sa.ForeignKey(f"{SCHEMA}.familia.id"),
        nullable=False,
    )


def upgrade() -> None:
    op.create_table(
        "familia",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome_referencia", sa.String(200), nullable=False),
        sa.Column("endereco", sa.String(300), nullable=True),
        *_carimbos(),
        sa.CheckConstraint(
            "length(btrim(nome_referencia)) > 0", name="ck_familia_nome_referencia"
        ),
        schema=SCHEMA,
    )

    op.create_table(
        "responsavel",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        _familia_id(),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("parentesco", sa.String(50), nullable=False),
        sa.Column("telefone", sa.String(30), nullable=True),
        sa.Column("email", sa.String(320), nullable=True),
        *_situacao(),
        *_carimbos(),
        sa.CheckConstraint("length(btrim(nome)) > 0", name="ck_responsavel_nome"),
        sa.CheckConstraint(
            "telefone IS NOT NULL OR email IS NOT NULL", name="ck_responsavel_contato"
        ),
        sa.CheckConstraint(SITUACAO_COERENTE, name="ck_responsavel_situacao"),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_responsavel_familia_id", "responsavel", ["familia_id"], schema=SCHEMA
    )

    op.create_table(
        "crianca",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        _familia_id(),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("data_nascimento", sa.Date(), nullable=False),
        *_situacao(),
        *_carimbos(),
        sa.CheckConstraint("length(btrim(nome)) > 0", name="ck_crianca_nome"),
        sa.CheckConstraint(SITUACAO_COERENTE, name="ck_crianca_situacao"),
        schema=SCHEMA,
    )
    op.create_index("ix_crianca_familia_id", "crianca", ["familia_id"], schema=SCHEMA)
    op.create_index(
        "ix_crianca_data_nascimento", "crianca", ["data_nascimento"], schema=SCHEMA
    )

    # --- privilegio por coluna (plano.md 004 secao 3) ---
    # O default da 0002 deu SELECT/INSERT/UPDATE na tabela inteira; o REVOKE
    # tira INSERT/UPDATE antes do GRANT fino. DELETE nunca e concedido.
    for tabela, colunas in COLUNAS.items():
        op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.{tabela} FROM pessoas_app")
        op.execute(
            f"GRANT INSERT ({colunas}), UPDATE ({colunas}) "
            f"ON {SCHEMA}.{tabela} TO pessoas_app"
        )

    for tabela in COLUNAS:
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em "
            f"BEFORE UPDATE ON {SCHEMA}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
        )


def downgrade() -> None:
    for tabela in reversed(list(COLUNAS)):
        op.execute(f"DROP TRIGGER tg_{tabela}_atualizado_em ON {SCHEMA}.{tabela}")
    op.drop_index("ix_crianca_data_nascimento", table_name="crianca", schema=SCHEMA)
    op.drop_index("ix_crianca_familia_id", table_name="crianca", schema=SCHEMA)
    op.drop_table("crianca", schema=SCHEMA)
    op.drop_index("ix_responsavel_familia_id", table_name="responsavel", schema=SCHEMA)
    op.drop_table("responsavel", schema=SCHEMA)
    op.drop_table("familia", schema=SCHEMA)
