"""projetos, ciclos e dias de atividade (spec 002)

Primeira migration cuja superficie e COMPARTILHADA com o modulo financeiro:
`projeto` e `ciclo` sao o contrato entre os dois times
(../../../../CONTRATO-PROJETO-CICLO.md). Mudar campo daqui depois de validado
exige acordo registrado dos dois lados — nao e migration comum.

O GRANT de leitura para a role do financeiro NAO esta aqui, de proposito: a
role ainda nao existe, e conceder acesso ao dado de outro time e mudanca de
contrato. Vira migration propria depois do aceite (plano.md secao 4).

Padroes herdados da spec 001, sem repetir a justificativa: BIGINT identity,
VARCHAR + CHECK no lugar de ENUM, TIMESTAMPTZ em UTC, `atualizado_em` por
trigger, e privilegio POR COLUNA para pessoas_app (id e carimbos ficam de
fora — o teste de catalogo de scripts/testa_privilegios.py falha sozinho se
alguem esquecer).

Revision ID: 0006
Revises: 0005
Create Date: 2026-09-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"

# Colunas que a aplicacao preenche. O resto (id, criado_em, atualizado_em) vem
# do banco e fica fora do GRANT.
COLUNAS_PROJETO = "nome, tipo, eixo_atuacao_id, descricao, ativo"
COLUNAS_CICLO = (
    "projeto_id, ano, data_inicio, data_fim, vagas, status, renovacao_de_ciclo_id"
)
COLUNAS_DIA = "ciclo_id, dia_semana, hora_inicio, hora_fim"

TABELAS_COM_ATUALIZADO_EM = ("projeto", "ciclo")


def upgrade() -> None:
    op.create_table(
        "projeto",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("tipo", sa.String(30), nullable=False),
        sa.Column(
            "eixo_atuacao_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.eixo_atuacao.id"),
            nullable=False,
        ),
        sa.Column("descricao", sa.Text(), nullable=True),
        sa.Column("ativo", sa.Boolean(), nullable=False, server_default=sa.true()),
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
        sa.CheckConstraint(
            "tipo IN ('edital_externo', 'projeto_da_casa', 'a_definir')",
            name="ck_projeto_tipo",
        ),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_projeto_eixo_atuacao_id", "projeto", ["eixo_atuacao_id"], schema=SCHEMA
    )

    op.create_table(
        "ciclo",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "projeto_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.projeto.id"),
            nullable=False,
        ),
        sa.Column("ano", sa.SmallInteger(), nullable=False),
        sa.Column("data_inicio", sa.Date(), nullable=False),
        sa.Column("data_fim", sa.Date(), nullable=False),
        sa.Column("vagas", sa.Integer(), nullable=False),
        sa.Column(
            "status",
            sa.String(20),
            nullable=False,
            server_default=sa.text("'planejado'"),
        ),
        sa.Column(
            "renovacao_de_ciclo_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.ciclo.id"),
            nullable=True,
        ),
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
        sa.CheckConstraint(
            "status IN ('planejado', 'em_execucao', 'encerrado')",
            name="ck_ciclo_status",
        ),
        sa.CheckConstraint("data_fim >= data_inicio", name="ck_ciclo_vigencia"),
        sa.CheckConstraint("vagas > 0", name="ck_ciclo_vagas"),
        sa.CheckConstraint("ano BETWEEN 2000 AND 2100", name="ck_ciclo_ano"),
        # Ciclo renovando a si mesmo. Ciclo em circulo (A -> B -> A) o banco
        # nao pega; fica como checagem de servico quando a rota existir.
        sa.CheckConstraint("renovacao_de_ciclo_id <> id", name="ck_ciclo_renovacao"),
        schema=SCHEMA,
    )
    op.create_index("ix_ciclo_projeto_id", "ciclo", ["projeto_id"], schema=SCHEMA)
    op.create_index("ix_ciclo_status", "ciclo", ["status"], schema=SCHEMA)

    op.create_table(
        "dia_atividade",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "ciclo_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.ciclo.id"),
            nullable=False,
        ),
        # ISO 8601: 1 = segunda ... 7 = domingo, igual ao EXTRACT(ISODOW).
        sa.Column("dia_semana", sa.SmallInteger(), nullable=False),
        sa.Column("hora_inicio", sa.Time(), nullable=False),
        sa.Column("hora_fim", sa.Time(), nullable=False),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "dia_semana BETWEEN 1 AND 7", name="ck_dia_atividade_dia_semana"
        ),
        sa.CheckConstraint("hora_fim > hora_inicio", name="ck_dia_atividade_horario"),
        sa.UniqueConstraint(
            "ciclo_id",
            "dia_semana",
            "hora_inicio",
            name="uq_dia_atividade_ciclo_dia_hora",
        ),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_dia_atividade_ciclo_id", "dia_atividade", ["ciclo_id"], schema=SCHEMA
    )

    # --- privilegio por coluna (plano.md secao 3) ---
    # O default da 0002 ja deu SELECT/INSERT/UPDATE na tabela inteira: o REVOKE
    # abaixo tira isso (e junto os privilegios de coluna) antes do GRANT fino.
    for tabela, colunas in (
        ("projeto", COLUNAS_PROJETO),
        ("ciclo", COLUNAS_CICLO),
    ):
        op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.{tabela} FROM pessoas_app")
        op.execute(
            f"GRANT INSERT ({colunas}), UPDATE ({colunas}) "
            f"ON {SCHEMA}.{tabela} TO pessoas_app"
        )
    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.dia_atividade FROM pessoas_app")
    op.execute(f"GRANT INSERT ({COLUNAS_DIA}) ON {SCHEMA}.dia_atividade TO pessoas_app")
    # DELETE nao e default desde a 0002; aqui e concedido de proposito: a grade
    # semanal e reescrita (DELETE + INSERT), nao editada linha a linha.
    op.execute(f"GRANT DELETE ON {SCHEMA}.dia_atividade TO pessoas_app")

    for tabela in TABELAS_COM_ATUALIZADO_EM:
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em "
            f"BEFORE UPDATE ON {SCHEMA}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
        )


def downgrade() -> None:
    for tabela in TABELAS_COM_ATUALIZADO_EM:
        op.execute(f"DROP TRIGGER tg_{tabela}_atualizado_em ON {SCHEMA}.{tabela}")
    op.drop_index(
        "ix_dia_atividade_ciclo_id", table_name="dia_atividade", schema=SCHEMA
    )
    op.drop_table("dia_atividade", schema=SCHEMA)
    op.drop_index("ix_ciclo_status", table_name="ciclo", schema=SCHEMA)
    op.drop_index("ix_ciclo_projeto_id", table_name="ciclo", schema=SCHEMA)
    op.drop_table("ciclo", schema=SCHEMA)
    op.drop_index("ix_projeto_eixo_atuacao_id", table_name="projeto", schema=SCHEMA)
    op.drop_table("projeto", schema=SCHEMA)
