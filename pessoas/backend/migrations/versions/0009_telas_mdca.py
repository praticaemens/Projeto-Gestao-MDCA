"""telas do mdca-telas: criancas, calendario, pedidos de acesso, fichas, atendimentos

Revision ID: 0009_telas_mdca
Revises: 0008_public
Create Date: 2026-11-10

Backend das telas do Administrativo e da Psicologia do `mdca-telas` que nao
tinham API (spec 016). Segue o modelo de seguranca da `0008_public`, que vale
para toda tabela nova no `public`:

- RLS ligado, politica `pessoas_app_tudo` e `pessoas_backup_leitura`;
  `anon`/`authenticated`/`service_role` sem GRANT nem politica (Data API);
- GRANT explicito **por coluna**: `id` e carimbos de tempo sao do banco;
- **sem DELETE** (RN01/RN13: nada se exclui — crianca desativa, evento
  cancela, ficha e imutavel). A unica excecao e `projeto_membro`, que e um
  vinculo, como `usuario_papel`: sair do projeto apaga a linha e o historico
  fica na `log_auditoria`;
- nenhum GRANT para `financeiro_app` (o contrato so cobre projeto e ciclo).

Tambem libera o que a 0008 deixou para depois: `projeto_membro` ganha
politica e GRANT da `pessoas_app` (passa a ter rota), a `pessoas_app` grava
`antes`/`depois` na auditoria (mesmo formato da trilha do financeiro), e
`usuario` ganha `nascimento` (opcional, aniversario no calendario).
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision = "0009_telas_mdca"
down_revision = "0008_public"
branch_labels = None
depends_on = None

S = "public"
NOVAS = ("crianca", "evento", "solicitacao_acesso", "ficha_preenchida", "atendimento")
COM_ATUALIZADO_EM = ("crianca", "evento", "atendimento")
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

# (tabela, colunas de INSERT, colunas de UPDATE)
PRIVILEGIOS = (
    (
        "crianca",
        "nome, nascimento, responsavel, projeto_id, ativo, desativada_em, motivo_desativacao",
        "nome, nascimento, responsavel, projeto_id, ativo, desativada_em, motivo_desativacao",
    ),
    ("evento", "data, titulo, projeto_id, criado_por", "cancelado_em"),
    (
        "solicitacao_acesso",
        "usuario_id, acesso, justificativa",
        "status, papel_concedido, decidido_por, decidido_em",
    ),
    ("ficha_preenchida", "modelo, projeto_id, alvos, valores, criado_por", None),
    ("atendimento", "data, crianca, psicologo_id, projeto_id, tipo, status", "status"),
)


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _fk(tabela: str, coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{S}.{alvo}.id", name=f"fk_{tabela}_{coluna}_{alvo}")


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "crianca",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("nascimento", sa.Date(), nullable=False),
        sa.Column("responsavel", sa.String(200), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), _fk("crianca", "projeto_id", "projeto"), nullable=True),
        sa.Column("ativo", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("desativada_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_desativacao", sa.Text(), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("ativo OR desativada_em IS NOT NULL", name="desativacao"),
        sa.PrimaryKeyConstraint("id", name="pk_crianca"),
        schema=S,
    )
    op.create_index("ix_crianca_projeto_id", "crianca", ["projeto_id"], schema=S)

    op.create_table(
        "evento",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("data", sa.Date(), nullable=False),
        sa.Column("titulo", sa.String(200), nullable=False),
        sa.Column("tipo", sa.String(20), server_default=sa.text("'evento'"), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), _fk("evento", "projeto_id", "projeto"), nullable=False),
        sa.Column("criado_por", sa.BigInteger(), _fk("evento", "criado_por", "usuario"), nullable=True),
        sa.Column("cancelado_em", sa.DateTime(timezone=True), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("tipo IN ('evento')", name="tipo"),
        sa.PrimaryKeyConstraint("id", name="pk_evento"),
        schema=S,
    )
    op.create_index("ix_evento_projeto_id_data", "evento", ["projeto_id", "data"], schema=S)

    op.create_table(
        "solicitacao_acesso",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("usuario_id", sa.BigInteger(), _fk("solicitacao_acesso", "usuario_id", "usuario"), nullable=False),
        sa.Column("acesso", sa.String(20), nullable=False),
        sa.Column("justificativa", sa.Text(), nullable=True),
        sa.Column("status", sa.String(20), server_default=sa.text("'Pendente'"), nullable=False),
        sa.Column("papel_concedido", sa.String(30), nullable=True),
        sa.Column("decidido_por", sa.BigInteger(), _fk("solicitacao_acesso", "decidido_por", "usuario"), nullable=True),
        sa.Column("decidido_em", sa.DateTime(timezone=True), nullable=True),
        _tempo("criado_em"),
        sa.CheckConstraint("acesso IN ('financeiro', 'administrativo')", name="acesso"),
        sa.CheckConstraint("status IN ('Pendente', 'Aprovado', 'Recusado')", name="status"),
        sa.PrimaryKeyConstraint("id", name="pk_solicitacao_acesso"),
        schema=S,
    )
    op.create_index("ix_solicitacao_acesso_usuario_id", "solicitacao_acesso", ["usuario_id"], schema=S)
    op.create_index(
        "uq_solicitacao_acesso_pendente",
        "solicitacao_acesso",
        ["usuario_id", "acesso"],
        unique=True,
        postgresql_where=sa.text("status = 'Pendente'"),
        schema=S,
    )

    op.create_table(
        "ficha_preenchida",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("modelo", sa.String(30), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), _fk("ficha_preenchida", "projeto_id", "projeto"), nullable=True),
        sa.Column("alvos", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("valores", postgresql.JSONB(), nullable=False),
        sa.Column("criado_por", sa.BigInteger(), _fk("ficha_preenchida", "criado_por", "usuario"), nullable=False),
        _tempo("criado_em"),
        sa.CheckConstraint(
            "modelo IN ('evolucao', 'educando', 'ingresso', 'autonomo', 'trabalho', 'admissao', 'voluntario')",
            name="modelo",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_ficha_preenchida"),
        schema=S,
    )
    op.create_index("ix_ficha_preenchida_modelo", "ficha_preenchida", ["modelo"], schema=S)
    op.create_index("ix_ficha_preenchida_projeto_id", "ficha_preenchida", ["projeto_id"], schema=S)

    op.create_table(
        "atendimento",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("data", sa.Date(), nullable=False),
        sa.Column("crianca", sa.String(80), nullable=False),
        sa.Column("psicologo_id", sa.BigInteger(), _fk("atendimento", "psicologo_id", "usuario"), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), _fk("atendimento", "projeto_id", "projeto"), nullable=False),
        sa.Column("tipo", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("tipo IN ('Individual', 'Familiar', 'Grupo')", name="tipo"),
        sa.CheckConstraint("status IN ('Agendado', 'Concluído')", name="status"),
        sa.PrimaryKeyConstraint("id", name="pk_atendimento"),
        schema=S,
    )
    op.create_index("ix_atendimento_psicologo_id", "atendimento", ["psicologo_id"], schema=S)
    op.create_index("ix_atendimento_projeto_id", "atendimento", ["projeto_id"], schema=S)

    op.add_column("usuario", sa.Column("nascimento", sa.Date(), nullable=True), schema=S)

    for tabela in COM_ATUALIZADO_EM:
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em BEFORE UPDATE ON {S}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
        )

    # ------------------------------------------------------------ privilegio e RLS
    for tabela, insercao, alteracao in PRIVILEGIOS:
        op.execute(f"REVOKE ALL ON {S}.{tabela} FROM PUBLIC")
        op.execute(f"GRANT SELECT ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT INSERT ({insercao}) ON {S}.{tabela} TO pessoas_app")
        if alteracao:
            op.execute(f"GRANT UPDATE ({alteracao}) ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT SELECT ON {S}.{tabela} TO pessoas_backup")
        op.execute(f"ALTER TABLE {S}.{tabela} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY pessoas_app_tudo ON {S}.{tabela} FOR ALL TO pessoas_app "
            "USING (true) WITH CHECK (true)"
        )
        op.execute(f"CREATE POLICY pessoas_backup_leitura ON {S}.{tabela} FOR SELECT TO pessoas_backup USING (true)")

    # projeto_membro: a 0008 criou sem rota; agora a equipe do projeto e editada
    # pela tela. Vinculo (como usuario_papel): DELETE e sair do projeto.
    op.execute(f"GRANT SELECT, DELETE ON {S}.projeto_membro TO pessoas_app")
    op.execute(f"GRANT INSERT (projeto_id, usuario_id, papel, adicionado_por) ON {S}.projeto_membro TO pessoas_app")
    # UPDATE so do papel no projeto: trocar a coordenacao do projeto.
    op.execute(f"GRANT UPDATE (papel) ON {S}.projeto_membro TO pessoas_app")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {S}.projeto_membro FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )

    # Mesmo formato da trilha do financeiro: valores antigos e novos.
    op.execute(f"GRANT INSERT (antes, depois) ON {S}.log_auditoria TO pessoas_app")
    op.execute(f"GRANT INSERT (nascimento), UPDATE (nascimento) ON {S}.usuario TO pessoas_app")

    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            for tabela in NOVAS:
                op.execute(f"REVOKE ALL ON {S}.{tabela} FROM {role}")


def downgrade() -> None:
    op.execute(f"REVOKE INSERT (nascimento), UPDATE (nascimento) ON {S}.usuario FROM pessoas_app")
    op.execute(f"REVOKE INSERT (antes, depois) ON {S}.log_auditoria FROM pessoas_app")
    op.execute(f"DROP POLICY pessoas_app_tudo ON {S}.projeto_membro")
    op.execute(f"REVOKE INSERT, UPDATE, DELETE ON {S}.projeto_membro FROM pessoas_app")
    op.execute(f"REVOKE SELECT ON {S}.projeto_membro FROM pessoas_app")
    op.drop_column("usuario", "nascimento", schema=S)
    for tabela in reversed(NOVAS):
        op.drop_table(tabela, schema=S)
