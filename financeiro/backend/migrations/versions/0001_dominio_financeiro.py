"""dominio financeiro: categorias, contas, lancamentos, comprovantes,
acessos e auditoria

Revision ID: 0001
Revises:
Create Date: 2026-10-27

Primeira migration do schema `financeiro`. Tudo aqui mora nesse schema; de
`pessoas` so se le `projeto` e `usuario`/`papel` (GRANT da 0007 de pessoas),
e nenhuma FK atravessa a fronteira (motivo em `app/models/financeiro.py`).

Privilegio da `financeiro_app`, tabela a tabela, e o minimo que a aplicacao
usa: lancamento e conta **sem DELETE** (exclusao e logica / desativacao);
`log_auditoria` so com SELECT e INSERT, e um gatilho que recusa UPDATE e
DELETE ate para a role dona.

Os CHECK de vocabulario sao gerados de `app/models/dominio.py` **congelados
aqui como literal** — migration nao pode mudar de efeito porque alguem mexeu
no codigo depois. Mudou o vocabulario, migration nova.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

SCHEMA = "financeiro"
ROLE = "financeiro_app"

TIPOS = "'entrada', 'saida'"
STATUS_DO_TIPO = (
    "(tipo = 'saida' AND status IN ('Pago', 'A pagar', 'Aguardando NF', 'Vencido')) OR "
    "(tipo = 'entrada' AND status IN ('Recebido', 'A receber', 'Vencido'))"
)
PENDENTES = "'A pagar', 'A receber'"
FONTES = "'Doações', 'Edital ou convênio', 'Recursos próprios', 'Outra fonte'"
FORMAS = (
    "'PIX', 'Boleto', 'Transferência', 'Cartão de crédito', "
    "'Cartão de débito', 'Dinheiro', 'Cheque', 'Outra'"
)
PAPEIS = "'tesouraria', 'diretoria', 'admin'"

CATEGORIAS_INICIAIS = [
    ("Material didático", "saida"),
    ("Logística", "saida"),
    ("Atividades", "saida"),
    ("Manutenção", "saida"),
    ("Serviços", "saida"),
    ("Doação PJ", "entrada"),
    ("Doação PF", "entrada"),
    ("Eventos", "entrada"),
    ("Editais e convênios", "entrada"),
    ("Outras entradas", "entrada"),
]

PRIVILEGIOS = {
    "categoria": "SELECT, INSERT, UPDATE, DELETE",
    "conta_financeira": "SELECT, INSERT, UPDATE",
    "lancamento": "SELECT, INSERT, UPDATE",
    "comprovante": "SELECT, INSERT, UPDATE, DELETE",
    "acesso_usuario": "SELECT, INSERT, UPDATE, DELETE",
    "log_auditoria": "SELECT, INSERT",
}


def _id() -> sa.Column:
    return sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True)


def _carimbo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    if not op.get_bind().execute(sa.text(f"SELECT to_regrole('{ROLE}') IS NOT NULL")).scalar():
        raise RuntimeError(
            f"A role {ROLE} nao existe neste banco. Banco local: rode "
            "infra/postgres-init/01-schemas.sql (idempotente). Supabase: "
            "financeiro/docs/DEPLOY.md secao 1."
        )

    op.create_table(
        "categoria",
        _id(),
        sa.Column("nome", sa.String(80), nullable=False),
        sa.Column("tipo", sa.String(10), nullable=False),
        sa.Column("ativa", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        _carimbo("criado_em"),
        _carimbo("atualizado_em"),
        sa.CheckConstraint(f"tipo IN ({TIPOS})", name="ck_categoria_tipo"),
        sa.UniqueConstraint("id", "tipo", name="uq_categoria_id_tipo"),
        schema=SCHEMA,
    )
    op.create_index(
        "uq_categoria_nome_sem_caixa", "categoria", [sa.text("lower(nome)")], unique=True, schema=SCHEMA
    )

    op.create_table(
        "conta_financeira",
        _id(),
        sa.Column("projeto_id", sa.BigInteger(), nullable=True),
        sa.Column("nome", sa.String(120), nullable=False),
        sa.Column("ativa", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        _carimbo("criado_em"),
        _carimbo("atualizado_em"),
        schema=SCHEMA,
    )
    op.create_index("ix_conta_financeira_projeto_id", "conta_financeira", ["projeto_id"], schema=SCHEMA)
    op.create_index(
        "uq_conta_financeira_projeto_nome",
        "conta_financeira",
        [sa.text("coalesce(projeto_id, 0)"), sa.text("lower(nome)")],
        unique=True,
        schema=SCHEMA,
    )

    op.create_table(
        "lancamento",
        _id(),
        sa.Column("tipo", sa.String(10), nullable=False),
        sa.Column("valor", sa.Numeric(14, 2), nullable=False),
        sa.Column("data", sa.Date(), nullable=False),
        sa.Column("vencimento", sa.Date(), nullable=True),
        sa.Column("descricao", sa.String(200), nullable=False),
        sa.Column("categoria_id", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), nullable=True),
        sa.Column(
            "conta_financeira_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.conta_financeira.id", name="fk_lancamento_conta_financeira_id_conta_financeira"),
            nullable=False,
        ),
        sa.Column("fonte_recurso", sa.String(30), nullable=False),
        sa.Column("forma_pagamento", sa.String(30), nullable=False),
        sa.Column("contato", sa.String(200), server_default="", nullable=False),
        sa.Column("observacoes", sa.Text(), server_default="", nullable=False),
        _carimbo("criado_em"),
        sa.Column("criado_por", sa.BigInteger(), nullable=False),
        _carimbo("atualizado_em"),
        sa.Column("atualizado_por", sa.BigInteger(), nullable=False),
        sa.Column("excluido_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("excluido_por", sa.BigInteger(), nullable=True),
        sa.CheckConstraint(f"tipo IN ({TIPOS})", name="ck_lancamento_tipo"),
        sa.CheckConstraint("valor > 0", name="ck_lancamento_valor_positivo"),
        sa.CheckConstraint(STATUS_DO_TIPO, name="ck_lancamento_status_do_tipo"),
        sa.CheckConstraint(
            f"status NOT IN ({PENDENTES}) OR vencimento IS NOT NULL",
            name="ck_lancamento_pendente_tem_vencimento",
        ),
        sa.CheckConstraint(f"fonte_recurso IN ({FONTES})", name="ck_lancamento_fonte_recurso"),
        sa.CheckConstraint(f"forma_pagamento IN ({FORMAS})", name="ck_lancamento_forma_pagamento"),
        # Composta: a categoria tem de ser do mesmo tipo do lancamento.
        sa.ForeignKeyConstraint(
            ["categoria_id", "tipo"],
            [f"{SCHEMA}.categoria.id", f"{SCHEMA}.categoria.tipo"],
            name="fk_lancamento_categoria_tipo",
        ),
        schema=SCHEMA,
    )
    for coluna in ("data", "vencimento", "categoria_id", "projeto_id", "conta_financeira_id"):
        op.create_index(f"ix_lancamento_{coluna}", "lancamento", [coluna], schema=SCHEMA)

    op.create_table(
        "comprovante",
        sa.Column(
            "lancamento_id",
            sa.BigInteger(),
            sa.ForeignKey(
                f"{SCHEMA}.lancamento.id", ondelete="CASCADE", name="fk_comprovante_lancamento_id_lancamento"
            ),
            primary_key=True,
        ),
        sa.Column("nome", sa.String(255), nullable=False),
        sa.Column("tipo_mime", sa.String(50), nullable=False),
        sa.Column("tamanho", sa.Integer(), nullable=False),
        sa.Column("conteudo", sa.LargeBinary(), nullable=False),
        _carimbo("enviado_em"),
        sa.Column("enviado_por", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("tamanho > 0 AND tamanho <= 10485760", name="ck_comprovante_tamanho"),
        sa.CheckConstraint(
            "tipo_mime IN ('application/pdf', 'image/jpeg', 'image/png')", name="ck_comprovante_tipo_mime"
        ),
        schema=SCHEMA,
    )

    op.create_table(
        "acesso_usuario",
        sa.Column("usuario_id", sa.BigInteger(), primary_key=True, autoincrement=False),
        sa.Column("papel", sa.String(20), nullable=False),
        _carimbo("concedido_em"),
        sa.Column("concedido_por", sa.BigInteger(), nullable=True),
        sa.CheckConstraint(f"papel IN ({PAPEIS})", name="ck_acesso_usuario_papel"),
        schema=SCHEMA,
    )

    op.create_table(
        "log_auditoria",
        _id(),
        _carimbo("ocorrido_em"),
        sa.Column("usuario_id", sa.BigInteger(), nullable=False),
        sa.Column("acao", sa.String(30), nullable=False),
        sa.Column("entidade", sa.String(30), nullable=False),
        sa.Column("entidade_id", sa.BigInteger(), nullable=False),
        sa.Column("antes", postgresql.JSONB(), nullable=True),
        sa.Column("depois", postgresql.JSONB(), nullable=True),
        schema=SCHEMA,
    )
    op.create_index("ix_log_auditoria_usuario_id", "log_auditoria", ["usuario_id"], schema=SCHEMA)
    op.create_index(
        "ix_log_auditoria_entidade", "log_auditoria", ["entidade", "entidade_id"], schema=SCHEMA
    )
    op.execute(
        f"""
        CREATE FUNCTION {SCHEMA}.log_auditoria_imutavel() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'log_auditoria e somente insercao';
        END
        $$
        """
    )
    op.execute(
        f"""
        CREATE TRIGGER log_auditoria_imutavel
        BEFORE UPDATE OR DELETE ON {SCHEMA}.log_auditoria
        FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.log_auditoria_imutavel()
        """
    )
    op.execute(
        f"""
        CREATE TRIGGER log_auditoria_sem_truncate
        BEFORE TRUNCATE ON {SCHEMA}.log_auditoria
        FOR EACH STATEMENT EXECUTE FUNCTION {SCHEMA}.log_auditoria_imutavel()
        """
    )

    op.bulk_insert(
        sa.table("categoria", sa.column("nome"), sa.column("tipo"), schema=SCHEMA),
        [{"nome": n, "tipo": t} for n, t in CATEGORIAS_INICIAIS],
    )

    op.execute(f"GRANT USAGE ON SCHEMA {SCHEMA} TO {ROLE}")
    for tabela, privilegios in PRIVILEGIOS.items():
        op.execute(f"GRANT {privilegios} ON {SCHEMA}.{tabela} TO {ROLE}")


def downgrade() -> None:
    for tabela in PRIVILEGIOS:
        op.execute(f"REVOKE ALL ON {SCHEMA}.{tabela} FROM {ROLE}")
    op.drop_table("log_auditoria", schema=SCHEMA)
    op.execute(f"DROP FUNCTION {SCHEMA}.log_auditoria_imutavel()")
    op.drop_table("acesso_usuario", schema=SCHEMA)
    op.drop_table("comprovante", schema=SCHEMA)
    op.drop_table("lancamento", schema=SCHEMA)
    op.drop_table("conta_financeira", schema=SCHEMA)
    op.drop_table("categoria", schema=SCHEMA)
