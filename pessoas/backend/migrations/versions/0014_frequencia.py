"""frequencia: educadores do ciclo, sessoes e presencas (spec 006)

Revision ID: 0014_frequencia
Revises: 0013_matricula
Create Date: 2026-11-30

- `ciclo_educador`: conjunto reescrito inteiro, por isso recebe DELETE
  (allowlist de scripts/testa_privilegios.py, como `dia_atividade`).
- `sessao` e `presenca`: sem DELETE. Sessao indevida e cancelada; presenca
  errada e corrigida.
- `presenca.criado_em`/`atualizado_em` fora do GRANT: o momento do
  lancamento (RN07) e do banco, e e dele que sai o atraso da chamada.

Mesmo modelo de seguranca da `0009_telas_mdca`.
"""

import sqlalchemy as sa
from alembic import op

revision = "0014_frequencia"
down_revision = "0013_matricula"
branch_labels = None
depends_on = None

S = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")
NOVAS = ("ciclo_educador", "sessao", "presenca")

COLUNAS_SESSAO = "ciclo_id, data, hora_inicio, hora_fim, status, motivo_cancelamento"
COLUNAS_PRESENCA = "sessao_id, matricula_id, status, registrado_por_usuario_id"


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _fk(tabela: str, coluna: str, alvo: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{S}.{alvo}.id", name=f"fk_{tabela}_{coluna}_{alvo}")


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "ciclo_educador",
        sa.Column("ciclo_id", sa.BigInteger(), _fk("ciclo_educador", "ciclo_id", "ciclo"), nullable=False),
        sa.Column("usuario_id", sa.BigInteger(), _fk("ciclo_educador", "usuario_id", "usuario"), nullable=False),
        _tempo("criado_em"),
        sa.PrimaryKeyConstraint("ciclo_id", "usuario_id", name="pk_ciclo_educador"),
        schema=S,
    )
    op.create_index("ix_ciclo_educador_usuario_id", "ciclo_educador", ["usuario_id"], schema=S)

    op.create_table(
        "sessao",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("ciclo_id", sa.BigInteger(), _fk("sessao", "ciclo_id", "ciclo"), nullable=False),
        sa.Column("data", sa.Date(), nullable=False),
        sa.Column("hora_inicio", sa.Time(), nullable=False),
        sa.Column("hora_fim", sa.Time(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'prevista'")),
        sa.Column("motivo_cancelamento", sa.String(500), nullable=True),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("status IN ('prevista', 'cancelada')", name="ck_sessao_status"),
        sa.CheckConstraint("hora_fim > hora_inicio", name="ck_sessao_horario"),
        sa.CheckConstraint(
            "(status = 'prevista' AND motivo_cancelamento IS NULL) "
            "OR (status = 'cancelada' AND motivo_cancelamento IS NOT NULL "
            "AND length(btrim(motivo_cancelamento)) > 0)",
            name="ck_sessao_situacao",
        ),
        sa.UniqueConstraint("ciclo_id", "data", "hora_inicio", name="uq_sessao_ciclo_data_hora"),
        sa.PrimaryKeyConstraint("id", name="pk_sessao"),
        schema=S,
    )
    op.create_index("ix_sessao_ciclo_id_data", "sessao", ["ciclo_id", "data"], schema=S)

    op.create_table(
        "presenca",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("sessao_id", sa.BigInteger(), _fk("presenca", "sessao_id", "sessao"), nullable=False),
        sa.Column("matricula_id", sa.BigInteger(), _fk("presenca", "matricula_id", "matricula"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column(
            "registrado_por_usuario_id",
            sa.BigInteger(),
            _fk("presenca", "registrado_por_usuario_id", "usuario"),
            nullable=False,
        ),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("status IN ('presente', 'falta', 'falta_justificada')", name="ck_presenca_status"),
        sa.UniqueConstraint("sessao_id", "matricula_id", name="uq_presenca_sessao_matricula"),
        sa.PrimaryKeyConstraint("id", name="pk_presenca"),
        schema=S,
    )
    op.create_index("ix_presenca_matricula_id", "presenca", ["matricula_id"], schema=S)

    for tabela in ("sessao", "presenca"):
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em BEFORE UPDATE ON {S}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
        )

    privilegios = (
        ("ciclo_educador", "ciclo_id, usuario_id", None, True),
        ("sessao", COLUNAS_SESSAO, COLUNAS_SESSAO, False),
        ("presenca", COLUNAS_PRESENCA, COLUNAS_PRESENCA, False),
    )
    for tabela, insercao, alteracao, apaga in privilegios:
        op.execute(f"REVOKE ALL ON {S}.{tabela} FROM PUBLIC")
        op.execute(f"GRANT SELECT ON {S}.{tabela} TO pessoas_app")
        op.execute(f"GRANT INSERT ({insercao}) ON {S}.{tabela} TO pessoas_app")
        if alteracao:
            op.execute(f"GRANT UPDATE ({alteracao}) ON {S}.{tabela} TO pessoas_app")
        if apaga:
            # Conjunto reescrito inteiro (como dia_atividade): a lista de
            # educadores do ciclo e substituida, nao editada linha a linha.
            op.execute(f"GRANT DELETE ON {S}.{tabela} TO pessoas_app")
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
    op.drop_table("presenca", schema=S)
    op.drop_table("sessao", schema=S)
    op.drop_table("ciclo_educador", schema=S)
