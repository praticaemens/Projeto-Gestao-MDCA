"""familias e responsaveis (spec 004), ligados a crianca das telas

Revision ID: 0011_familia_responsavel
Revises: 0009_telas_mdca
Create Date: 2026-11-30

A `crianca` ja existe desde a `0009_telas_mdca` (spec 016). Esta migration
nao cria outra: acrescenta a ela a `familia_id` (opcional, para as criancas
que as telas ja cadastraram sem familia) e cria as tabelas da spec 004 que
faltavam, `familia` e `responsavel`.

Mesmo modelo de seguranca da `0009_telas_mdca` para tabela nova no `public`:
RLS, politica por role, GRANT por coluna, sem DELETE (RN01: pessoa nao se
exclui), nada para `anon`/`authenticated`/`service_role` nem para
`financeiro_app`.

**Numeracao:** a `0010` fica livre de proposito. O financeiro tem uma
`0010_leitura_equipe_financeiro` pendente; se ela entrar antes, troque o
`down_revision` abaixo por ela.
"""

import sqlalchemy as sa
from alembic import op

revision = "0011_familia_responsavel"
down_revision = "0009_telas_mdca"
branch_labels = None
depends_on = None

S = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

# Ou ativo sem data/motivo, ou inativo com os dois. O `IS NOT NULL` explicito
# nao e redundante: `length(btrim(NULL)) > 0` da NULL, e CHECK que da NULL
# passa (pego por teste na spec 004).
SITUACAO_COERENTE = (
    "(ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL) "
    "OR (NOT ativo AND desativado_em IS NOT NULL "
    "AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)"
)

PRIVILEGIOS = (
    ("familia", "nome_referencia, endereco", "nome_referencia, endereco"),
    (
        "responsavel",
        "familia_id, nome, parentesco, telefone, email, ativo, desativado_em, motivo_desativacao",
        "nome, parentesco, telefone, email, ativo, desativado_em, motivo_desativacao",
    ),
)


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _fk(tabela: str, coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{S}.{alvo}.id", name=f"fk_{tabela}_{coluna}_{alvo}")


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "familia",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome_referencia", sa.String(200), nullable=False),
        sa.Column("endereco", sa.String(300), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("length(btrim(nome_referencia)) > 0", name="ck_familia_nome_referencia"),
        sa.PrimaryKeyConstraint("id", name="pk_familia"),
        schema=S,
    )

    op.create_table(
        "responsavel",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("familia_id", sa.BigInteger(), _fk("responsavel", "familia_id", "familia"), nullable=False),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("parentesco", sa.String(50), nullable=False),
        sa.Column("telefone", sa.String(30), nullable=True),
        sa.Column("email", sa.String(320), nullable=True),
        sa.Column("ativo", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("desativado_em", sa.Date(), nullable=True),
        sa.Column("motivo_desativacao", sa.String(500), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("length(btrim(nome)) > 0", name="ck_responsavel_nome"),
        sa.CheckConstraint("telefone IS NOT NULL OR email IS NOT NULL", name="ck_responsavel_contato"),
        sa.CheckConstraint(SITUACAO_COERENTE, name="ck_responsavel_situacao"),
        sa.PrimaryKeyConstraint("id", name="pk_responsavel"),
        schema=S,
    )
    op.create_index("ix_responsavel_familia_id", "responsavel", ["familia_id"], schema=S)

    # A crianca das telas ganha a familia. Opcional: as ja cadastradas sem
    # familia continuam validas.
    op.add_column(
        "crianca",
        sa.Column("familia_id", sa.BigInteger(), _fk("crianca", "familia_id", "familia"), nullable=True),
        schema=S,
    )
    op.create_index("ix_crianca_familia_id", "crianca", ["familia_id"], schema=S)
    op.create_index("ix_crianca_nascimento", "crianca", ["nascimento"], schema=S)
    op.execute(f"GRANT INSERT (familia_id), UPDATE (familia_id) ON {S}.crianca TO pessoas_app")

    for tabela in ("familia", "responsavel"):
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em BEFORE UPDATE ON {S}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
        )

    for tabela, insercao, alteracao in PRIVILEGIOS:
        op.execute(f"REVOKE ALL ON {S}.{tabela} FROM PUBLIC")
        op.execute(f"GRANT SELECT ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT INSERT ({insercao}) ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT UPDATE ({alteracao}) ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT SELECT ON {S}.{tabela} TO pessoas_backup")
        op.execute(f"ALTER TABLE {S}.{tabela} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY pessoas_app_tudo ON {S}.{tabela} FOR ALL TO pessoas_app "
            "USING (true) WITH CHECK (true)"
        )
        op.execute(f"CREATE POLICY pessoas_backup_leitura ON {S}.{tabela} FOR SELECT TO pessoas_backup USING (true)")
        for role in ROLES_DA_DATA_API:
            if _role_existe(role):
                op.execute(f"REVOKE ALL ON {S}.{tabela} FROM {role}")


def downgrade() -> None:
    op.execute(f"REVOKE INSERT (familia_id), UPDATE (familia_id) ON {S}.crianca FROM pessoas_app")
    op.drop_index("ix_crianca_nascimento", table_name="crianca", schema=S)
    op.drop_index("ix_crianca_familia_id", table_name="crianca", schema=S)
    op.drop_column("crianca", "familia_id", schema=S)
    op.drop_table("responsavel", schema=S)
    op.drop_table("familia", schema=S)
