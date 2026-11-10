"""schema public: o financeiro sai do schema proprio e divide o `public` com pessoas

Revision ID: 0002_public
Revises: 0001
Create Date: 2026-11-10

Contrapartida da `0008_public` do modulo pessoas, que tem de estar aplicada
antes (confere e explica se nao estiver). O formato final segue o `public`
montado a mao no Supabase (CONTRATO-PROJETO-CICLO.md, 2026-11-10), com tres
acrescimos para nenhuma funcionalidade da tela mudar: `lancamento.status` com o
vocabulario da tela, `lancamento.fonte_recurso` e `comprovante.conteudo`.

**Move, nao copia** (`ALTER TABLE ... SET SCHEMA`): dados, identity, GRANTs e
gatilhos vao junto. As tabelas homonimas criadas a mao no `public` sao apagadas
**so se vazias**; com qualquer linha, aborta e diz qual.

O que deixa de existir no schema `financeiro`:
- `log_auditoria` → linhas na trilha unica `public.log_auditoria`, com
  `modulo = 'financeiro'` (preserva `ocorrido_em`, `antes`, `depois`);
- `acesso_usuario` → `usuario_papel`: `tesouraria` e `diretoria` iguais; `admin`
  vira tesouraria + diretoria (administrar passa a ser so do `admin` geral).

Seguranca, no lugar da separacao por schema: RLS ligado e politica so para a
`financeiro_app`; a trilha e `usuario_papel` com politica que limita a escrita
dela ao proprio modulo (nao consegue se dar `admin`); revoke dos roles da Data
API do Supabase. `orcamento` e `item` ficam so com a role dona: ainda nao tem
rota, e quem criar a rota concede o privilegio.

`downgrade` recusa: restaurar o backup feito antes de aplicar.
"""

import sqlalchemy as sa
from alembic import op

revision = "0002_public"
down_revision = "0001"
branch_labels = None
depends_on = None

ANTIGO = "financeiro"
ROLE = "financeiro_app"
MOVIDAS = ("categoria", "conta_financeira", "lancamento", "comprovante")
NOVAS = ("orcamento", "item")
DO_MODULO = MOVIDAS + NOVAS
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")
PAPEIS_DO_MODULO = "('tesouraria', 'diretoria')"


def _valor(sql: str, **p):
    return op.get_bind().execute(sa.text(sql), p).scalar()


def _existe(nome: str) -> bool:
    return _valor("SELECT to_regclass(:n) IS NOT NULL", n=nome)


def _role_existe(role: str) -> bool:
    return _valor("SELECT to_regrole(:r) IS NOT NULL", r=role)


def _apagar_tabelas_feitas_a_mao() -> None:
    com_dado = []
    for nome in ("comprovante", "item", "lancamento", "orcamento", "conta_financeira", "categoria"):
        if not _existe(f"public.{nome}"):
            continue
        linhas = _valor(f'SELECT count(*) FROM public."{nome}"')
        if linhas:
            com_dado.append(f"{nome} ({linhas})")
        else:
            op.execute(f'DROP TABLE public."{nome}" CASCADE')
    if com_dado:
        raise RuntimeError(
            "Ha tabelas com dado no schema public com o mesmo nome das do financeiro: "
            + ", ".join(com_dado)
            + ". Nada foi alterado. Confira se esse dado importa; se nao, esvazie essas "
            "tabelas e rode de novo. Ver financeiro/docs/DEPLOY.md."
        )


def _fk(tabela: str, coluna: str, alvo: str, ondelete: str | None = None) -> None:
    op.create_foreign_key(
        f"fk_{tabela}_{coluna}_{alvo}", tabela, alvo, [coluna], ["id"],
        source_schema="public", referent_schema="public", ondelete=ondelete,
    )


def upgrade() -> None:
    if not _existe("public.usuario") or not _valor(
        "SELECT count(*) FROM information_schema.columns "
        "WHERE table_schema = 'public' AND table_name = 'log_auditoria' AND column_name = 'modulo'"
    ):
        raise RuntimeError(
            "A migration 0008_public do modulo pessoas ainda nao foi aplicada. Rode antes, "
            "em pessoas/backend: `alembic upgrade head`. Ver financeiro/docs/DEPLOY.md."
        )
    if not _existe(f"{ANTIGO}.lancamento"):
        raise RuntimeError(f"{ANTIGO}.lancamento nao existe: esta migration espera a 0001 aplicada.")
    if not _role_existe(ROLE):
        raise RuntimeError(f"A role {ROLE} nao existe neste banco. Ver financeiro/docs/DEPLOY.md.")

    op.execute("DROP TABLE IF EXISTS public.alembic_version")
    _apagar_tabelas_feitas_a_mao()

    # ------------------------------------------------------------ trilha unica
    # Autor que nao existe mais em `usuario` (so acontece em banco de teste)
    # vira NULL, com o id original guardado em detalhes_json: a FK da trilha
    # unica nao aceitaria a linha, e apagar historico nao e opcao.
    op.execute(
        f"""
        INSERT INTO public.log_auditoria
            (usuario_id, modulo, acao, entidade, entidade_id, ocorrido_em, antes, depois, detalhes_json)
        SELECT u.id, 'financeiro', l.acao, l.entidade, l.entidade_id, l.ocorrido_em, l.antes, l.depois,
               CASE WHEN u.id IS NULL THEN jsonb_build_object('usuario_id_original', l.usuario_id) END
        FROM {ANTIGO}.log_auditoria l
        LEFT JOIN public.usuario u ON u.id = l.usuario_id
        ORDER BY l.id
        """
    )
    op.execute(f"DROP TABLE {ANTIGO}.log_auditoria")
    op.execute(f"DROP FUNCTION {ANTIGO}.log_auditoria_imutavel()")

    # ------------------------------------------------------------ papeis unicos
    op.execute(
        f"""
        INSERT INTO public.usuario_papel (usuario_id, papel_id)
        SELECT a.usuario_id, p.id
        FROM {ANTIGO}.acesso_usuario a
        JOIN (VALUES ('tesouraria', 'tesouraria'), ('diretoria', 'diretoria'),
                     ('admin', 'tesouraria'), ('admin', 'diretoria')) AS m(de, para)
          ON m.de = a.papel
        JOIN public.papel p ON p.codigo = m.para
        WHERE EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = a.usuario_id)
        ON CONFLICT DO NOTHING
        """
    )
    op.execute(f"DROP TABLE {ANTIGO}.acesso_usuario")

    # ------------------------------------------------------------ mover
    for tabela in MOVIDAS:
        op.execute(f"ALTER TABLE {ANTIGO}.{tabela} SET SCHEMA public")

    # ------------------------------------------------------------ formato do public
    # A 0001 gravou os CHECKs com o prefixo duplicado pela convencao de nomes
    # (`ck_categoria_ck_categoria_tipo`) — e o nome que existe no Supabase.
    # Daqui em diante os CHECKs levam so o sufixo; a convencao completa.
    op.execute("ALTER TABLE public.categoria DROP CONSTRAINT ck_categoria_ck_categoria_tipo")
    op.create_check_constraint("tipo", "categoria", "tipo IN ('entrada', 'saida', 'item')", schema="public")

    op.add_column(
        "conta_financeira",
        sa.Column("restrito", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        schema="public",
    )
    _fk("conta_financeira", "projeto_id", "projeto")

    op.alter_column("lancamento", "contato", new_column_name="contato_nome", schema="public")
    op.add_column("lancamento", sa.Column("contato_documento", sa.String(30), nullable=True), schema="public")
    op.add_column(
        "lancamento",
        sa.Column("doador_anonimo", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        schema="public",
    )
    op.add_column("lancamento", sa.Column("ciclo_id", sa.BigInteger(), nullable=True), schema="public")
    op.add_column("lancamento", sa.Column("aprovado_por", sa.BigInteger(), nullable=True), schema="public")
    # Quem alterou e quem excluiu ficam na trilha (o SQL do Supabase nao tem as colunas).
    op.drop_column("lancamento", "atualizado_por", schema="public")
    op.drop_column("lancamento", "excluido_por", schema="public")
    op.create_index("ix_lancamento_ciclo_id", "lancamento", ["ciclo_id"], schema="public")
    _fk("lancamento", "projeto_id", "projeto")
    _fk("lancamento", "ciclo_id", "ciclo")
    _fk("lancamento", "criado_por", "usuario")
    _fk("lancamento", "aprovado_por", "usuario")

    op.create_table(
        "orcamento",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("projeto_id", sa.BigInteger(), nullable=False),
        sa.Column("ciclo_id", sa.BigInteger(), nullable=True),
        sa.Column("conta_financeira_id", sa.BigInteger(), nullable=True),
        sa.Column("exercicio", sa.SmallInteger(), nullable=False),
        sa.Column("valor_previsto", sa.Numeric(14, 2), nullable=False),
        sa.Column("alerta_percentual", sa.SmallInteger(), server_default=sa.text("80"), nullable=False),
        sa.Column("observacoes", sa.Text(), server_default="", nullable=False),
        sa.Column("criado_por", sa.BigInteger(), nullable=True),
        sa.Column("criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("exercicio BETWEEN 2000 AND 2100", name="exercicio"),
        sa.CheckConstraint("valor_previsto >= 0", name="valor_previsto"),
        sa.CheckConstraint("alerta_percentual BETWEEN 1 AND 100", name="alerta_percentual"),
        sa.PrimaryKeyConstraint("id", name="pk_orcamento"),
        schema="public",
    )
    op.create_index("ix_orcamento_projeto_id", "orcamento", ["projeto_id"], schema="public")
    _fk("orcamento", "projeto_id", "projeto")
    _fk("orcamento", "ciclo_id", "ciclo")
    _fk("orcamento", "conta_financeira_id", "conta_financeira")
    _fk("orcamento", "criado_por", "usuario")

    op.create_table(
        "item",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("tipo", sa.String(15), nullable=False),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("descricao", sa.Text(), server_default="", nullable=False),
        sa.Column("categoria_id", sa.BigInteger(), nullable=False),
        sa.Column("projeto_id", sa.BigInteger(), nullable=True),
        sa.Column("ciclo_id", sa.BigInteger(), nullable=True),
        sa.Column("lancamento_id", sa.BigInteger(), nullable=True),
        sa.Column("quantidade", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("valor_unitario", sa.Numeric(14, 2), server_default=sa.text("0"), nullable=False),
        sa.Column("data_aquisicao", sa.Date(), nullable=False),
        sa.Column("status", sa.String(20), server_default=sa.text("'em_estoque'"), nullable=False),
        sa.Column("numero_patrimonio", sa.String(30), nullable=True),
        sa.Column("localizacao", sa.String(150), nullable=True),
        sa.Column("responsavel_id", sa.BigInteger(), nullable=True),
        sa.Column("valor_residual", sa.Numeric(14, 2), nullable=True),
        sa.Column("taxa_depreciacao_anual", sa.Numeric(5, 2), nullable=True),
        sa.Column("vida_util_meses", sa.SmallInteger(), nullable=True),
        sa.Column("data_baixa", sa.Date(), nullable=True),
        sa.Column("tipo_baixa", sa.String(20), nullable=True),
        sa.Column("motivo_baixa", sa.Text(), nullable=True),
        sa.Column("baixado_por", sa.BigInteger(), nullable=True),
        sa.Column("criado_por", sa.BigInteger(), nullable=False),
        sa.Column("criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("tipo IN ('consumo', 'permanente')", name="tipo"),
        sa.CheckConstraint("quantidade > 0", name="quantidade"),
        sa.CheckConstraint("valor_unitario >= 0", name="valor_unitario"),
        sa.CheckConstraint(
            "status IN ('em_estoque', 'em_uso', 'em_manutencao', 'baixado', 'extraviado')", name="status"
        ),
        sa.CheckConstraint(
            "tipo_baixa IS NULL OR tipo_baixa IN ('descartado', 'doado', 'perdido', 'quebrado', 'outro')",
            name="tipo_baixa",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_item"),
        sa.UniqueConstraint("numero_patrimonio", name="uq_item_numero_patrimonio"),
        schema="public",
    )
    for coluna in ("categoria_id", "projeto_id", "lancamento_id"):
        op.create_index(f"ix_item_{coluna}", "item", [coluna], schema="public")
    _fk("item", "categoria_id", "categoria")
    _fk("item", "projeto_id", "projeto")
    _fk("item", "ciclo_id", "ciclo")
    _fk("item", "lancamento_id", "lancamento")
    _fk("item", "responsavel_id", "usuario")
    _fk("item", "baixado_por", "usuario")
    _fk("item", "criado_por", "usuario")

    # comprovante: de "um por lancamento, PK = lancamento_id" para id proprio,
    # servindo a lancamento OU item. Linhas existentes ganham id na hora.
    op.drop_constraint("pk_comprovante", "comprovante", schema="public")
    op.add_column(
        "comprovante", sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False), schema="public"
    )
    op.create_primary_key("pk_comprovante", "comprovante", ["id"], schema="public")
    op.alter_column("comprovante", "lancamento_id", nullable=True, schema="public")
    op.alter_column("comprovante", "conteudo", nullable=True, schema="public")
    op.add_column("comprovante", sa.Column("item_id", sa.BigInteger(), nullable=True), schema="public")
    op.add_column("comprovante", sa.Column("storage_key", sa.String(500), nullable=True), schema="public")
    op.create_unique_constraint("uq_comprovante_lancamento_id", "comprovante", ["lancamento_id"], schema="public")
    op.create_unique_constraint("uq_comprovante_item_id", "comprovante", ["item_id"], schema="public")
    op.create_check_constraint("dono", "comprovante", "num_nonnulls(lancamento_id, item_id) = 1", schema="public")
    op.create_check_constraint("arquivo", "comprovante", "num_nonnulls(conteudo, storage_key) >= 1", schema="public")
    _fk("comprovante", "item_id", "item", ondelete="CASCADE")
    _fk("comprovante", "enviado_por", "usuario")

    # ------------------------------------------------------------ privilegio e RLS
    op.execute(f"GRANT USAGE ON SCHEMA public TO {ROLE}")
    for tabela in DO_MODULO:
        op.execute(f"REVOKE ALL ON public.{tabela} FROM PUBLIC")
        op.execute(f"ALTER TABLE public.{tabela} ENABLE ROW LEVEL SECURITY")
    for tabela in MOVIDAS:
        # Os GRANTs da 0001 vieram com a tabela (lancamento e conta sem DELETE).
        op.execute(f"CREATE POLICY {ROLE}_tudo ON public.{tabela} FOR ALL TO {ROLE} USING (true) WITH CHECK (true)")

    # Trilha unica: so a parte do financeiro, e so inserir.
    op.execute(f"GRANT SELECT ON public.log_auditoria TO {ROLE}")
    op.execute(
        "GRANT INSERT (usuario_id, modulo, acao, entidade, entidade_id, antes, depois, detalhes_json) "
        f"ON public.log_auditoria TO {ROLE}"
    )
    op.execute(
        f"CREATE POLICY {ROLE}_trilha ON public.log_auditoria FOR ALL TO {ROLE} "
        "USING (modulo = 'financeiro') WITH CHECK (modulo = 'financeiro')"
    )

    # Papeis: conceder e revogar SO os do financeiro. A leitura vem da 0008 de pessoas.
    op.execute(f"GRANT INSERT (usuario_id, papel_id), DELETE ON public.usuario_papel TO {ROLE}")
    so_do_modulo = f"papel_id IN (SELECT id FROM public.papel WHERE codigo IN {PAPEIS_DO_MODULO})"
    op.execute(f"CREATE POLICY {ROLE}_concede ON public.usuario_papel FOR INSERT TO {ROLE} WITH CHECK ({so_do_modulo})")
    op.execute(f"CREATE POLICY {ROLE}_revoga ON public.usuario_papel FOR DELETE TO {ROLE} USING ({so_do_modulo})")

    # A tabela de versao do Alembic tambem mora no public: so a dona le.
    op.execute("ALTER TABLE public.alembic_version_financeiro ENABLE ROW LEVEL SECURITY")

    for role in ROLES_DA_DATA_API:
        if not _role_existe(role):
            continue
        op.execute(f"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {role}")
        op.execute(f"REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {role}")
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {role}")
        op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {role}")

    op.execute(f"DROP SCHEMA {ANTIGO}")


def downgrade() -> None:
    raise RuntimeError(
        "0002_public nao tem downgrade: restaurar o backup feito antes de aplicar "
        "(financeiro/docs/DEPLOY.md)."
    )
