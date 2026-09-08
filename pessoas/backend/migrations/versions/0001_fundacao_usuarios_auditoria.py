"""fundacao: organizacao, usuarios, papeis (RBAC), auditoria, rate limit

Cobre EP-01 (US-01 a US-04). Ver specs/001-cadastro-usuario-acesso/plano.md
para o raciocinio completo de cada decisao abaixo — esta migration traduz
o DDL de la linha a linha, nao redesenha nada.

Pre-requisitos manuais (fora desta migration, nunca em codigo versionado):
schemas `pessoas`/`financeiro` e a role `pessoas_app` (GRANT USAGE, sem
CREATE — ver tarefas.md Fase -1) ja precisam existir no banco de destino.
Esta migration roda como a role admin do projeto (DATABASE_URL_MIGRATIONS),
nunca como pessoas_app — e ela quem concede a pessoas_app, ao final, os
privilegios de DML que faltam. Em Supabase isso e feito a mao no SQL
Editor (senha nunca entra em arquivo); localmente,
infra/postgres-init/01-schemas.sql cria a role automaticamente (senha de
dev fixa, banco so tem dado ficticio).

Revision ID: 0001
Revises:
Create Date: 2026-09-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"


def upgrade() -> None:
    # Idempotente mesmo se o schema ja existir (Supabase/local podem te-lo
    # criado por fora) — nunca falha por isso.
    op.execute(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}")

    op.create_table(
        "eixo_atuacao",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("codigo", sa.String(30), nullable=False),
        sa.Column("nome", sa.String(80), nullable=False),
        sa.UniqueConstraint("codigo", name="uq_eixo_atuacao_codigo"),
        schema=SCHEMA,
    )

    op.create_table(
        "organizacao",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("capacidade_maxima_atendimento", sa.Integer(), nullable=False),
        sa.Column("horario_funcionamento", sa.String(200), nullable=True),
        sa.Column("singleton", sa.Boolean(), nullable=False, server_default=sa.true()),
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
        sa.CheckConstraint("singleton", name="ck_organizacao_singleton"),
        sa.CheckConstraint(
            "capacidade_maxima_atendimento > 0",
            name="ck_organizacao_capacidade_positiva",
        ),
        sa.UniqueConstraint("singleton", name="uq_organizacao_singleton"),
        schema=SCHEMA,
    )

    op.create_table(
        "organizacao_eixo",
        sa.Column(
            "organizacao_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.organizacao.id"),
            primary_key=True,
        ),
        sa.Column(
            "eixo_atuacao_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.eixo_atuacao.id"),
            primary_key=True,
        ),
        schema=SCHEMA,
    )

    op.create_table(
        "papel",
        sa.Column("id", sa.SmallInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("codigo", sa.String(30), nullable=False),
        sa.Column("descricao", sa.String(200), nullable=False),
        sa.UniqueConstraint("codigo", name="uq_papel_codigo"),
        schema=SCHEMA,
    )

    op.create_table(
        "usuario",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("nome", sa.String(200), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("senha_hash", sa.String(255), nullable=False),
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
        schema=SCHEMA,
    )
    # Indice de expressao — nao existe forma declarativa no op.create_table
    # para UNIQUE(lower(trim(email))), precisa de SQL direto (plano.md 2.5).
    op.execute(
        f"CREATE UNIQUE INDEX uq_usuario_email ON {SCHEMA}.usuario (lower(trim(email)))"
    )

    op.create_table(
        "usuario_papel",
        sa.Column(
            "usuario_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id"),
            primary_key=True,
        ),
        sa.Column(
            "papel_id",
            sa.SmallInteger(),
            sa.ForeignKey(f"{SCHEMA}.papel.id"),
            primary_key=True,
        ),
        sa.Column(
            "concedido_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        schema=SCHEMA,
    )

    op.create_table(
        "log_auditoria",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "usuario_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id"),
            nullable=True,
        ),
        sa.Column("acao", sa.String(50), nullable=False),
        sa.Column("entidade", sa.String(50), nullable=False),
        sa.Column("entidade_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "ocorrido_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("detalhes_json", JSONB(), nullable=True),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_log_auditoria_entidade",
        "log_auditoria",
        ["entidade", "entidade_id"],
        schema=SCHEMA,
    )
    op.create_index(
        "ix_log_auditoria_usuario_id", "log_auditoria", ["usuario_id"], schema=SCHEMA
    )
    op.create_index(
        "ix_log_auditoria_ocorrido_em", "log_auditoria", ["ocorrido_em"], schema=SCHEMA
    )

    op.create_table(
        "limite_login",
        sa.Column("chave", sa.String(80), primary_key=True),
        sa.Column("janela_inicio", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("contador", sa.Integer(), nullable=False, server_default="1"),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_limite_login_janela", "limite_login", ["janela_inicio"], schema=SCHEMA
    )

    # --- seeds (plano.md secao 6) ---
    op.execute(
        f"""
        INSERT INTO {SCHEMA}.eixo_atuacao (codigo, nome) VALUES
            ('educacao', 'Educação'),
            ('nutricao', 'Nutrição'),
            ('apoio_psicossocial', 'Apoio Psicossocial')
        """
    )
    op.execute(
        f"""
        INSERT INTO {SCHEMA}.papel (codigo, descricao) VALUES
            ('admin', 'Administrador(a) do sistema'),
            ('coordenacao', 'Coordenação'),
            ('educador', 'Educador(a)/Professor(a)'),
            ('psicologo', 'Psicólogo(a)/Equipe psicossocial')
        """
    )
    op.execute(
        f"""
        INSERT INTO {SCHEMA}.organizacao (nome, capacidade_maxima_atendimento, singleton)
        VALUES ('MDCA — Movimento pelos Direitos da Criança e do Adolescente', 150, true)
        """
    )

    # --- privilegios de pessoas_app (esta migration roda como role admin,
    # dona das tabelas — pessoas_app nunca tem CREATE no schema, so DML) ---
    # ALTER DEFAULT PRIVILEGES cobre tabelas de MIGRATIONS FUTURAS criadas
    # por esta mesma role admin; nao cobre as tabelas desta migration (ja
    # existem), por isso o GRANT explicito abaixo tambem e necessario.
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pessoas_app"
    )
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} GRANT USAGE, SELECT ON SEQUENCES TO pessoas_app"
    )
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA {SCHEMA} TO pessoas_app"
    )
    op.execute(
        f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA {SCHEMA} TO pessoas_app"
    )

    # --- reforco de banco RN01/RN14, obrigatorio (PADROES_TECNICOS.md secao 1) ---
    # Excecoes por cima do GRANT amplo acima — nunca a unica fonte de privilegio.
    op.execute(f"REVOKE DELETE ON {SCHEMA}.usuario FROM pessoas_app")
    op.execute(f"REVOKE UPDATE, DELETE ON {SCHEMA}.log_auditoria FROM pessoas_app")


def downgrade() -> None:
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM pessoas_app"
    )
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} REVOKE USAGE, SELECT ON SEQUENCES FROM pessoas_app"
    )
    op.execute(f"GRANT DELETE ON {SCHEMA}.usuario TO pessoas_app")
    op.execute(f"GRANT UPDATE, DELETE ON {SCHEMA}.log_auditoria TO pessoas_app")

    op.drop_table("limite_login", schema=SCHEMA)
    op.drop_index(
        "ix_log_auditoria_ocorrido_em", table_name="log_auditoria", schema=SCHEMA
    )
    op.drop_index(
        "ix_log_auditoria_usuario_id", table_name="log_auditoria", schema=SCHEMA
    )
    op.drop_index(
        "ix_log_auditoria_entidade", table_name="log_auditoria", schema=SCHEMA
    )
    op.drop_table("log_auditoria", schema=SCHEMA)
    op.drop_table("usuario_papel", schema=SCHEMA)
    op.execute(f"DROP INDEX IF EXISTS {SCHEMA}.uq_usuario_email")
    op.drop_table("usuario", schema=SCHEMA)
    op.drop_table("papel", schema=SCHEMA)
    op.drop_table("organizacao_eixo", schema=SCHEMA)
    op.drop_table("organizacao", schema=SCHEMA)
    op.drop_table("eixo_atuacao", schema=SCHEMA)
