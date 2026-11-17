"""frequencia: educadores do ciclo, sessoes e presencas (spec 006)

- `ciclo_educador`: conjunto reescrito inteiro, por isso recebe DELETE
  (entra na allowlist de scripts/testa_privilegios.py, como `dia_atividade`).
- `sessao` e `presenca`: sem DELETE. Sessao indevida e cancelada; presenca
  errada e corrigida.
- `presenca.criado_em`/`atualizado_em` fora do GRANT: o momento do
  lancamento (RN07) e do banco, e e dele que sai o atraso da chamada.

--- RENUMERADA E ADAPTADA AO `public` EM 2026-11-17 ---
Era `revision = "0011"`, `down_revision = "0010"`, `SCHEMA = "pessoas"`.
Ver a nota da 0011_fila_espera. `presenca` diz quem esteve onde e quando:
e o dado mais sensivel das tres tabelas e o que mais precisa da RLS, que
a versao original nao tinha porque nasceu num schema privado.

Revision ID: 0013
Revises: 0012
Create Date: 2026-11-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")
NOVAS = ("ciclo_educador", "sessao", "presenca")

COLUNAS_SESSAO = "ciclo_id, data, hora_inicio, hora_fim, status, motivo_cancelamento"
COLUNAS_PRESENCA = "sessao_id, matricula_id, status, registrado_por_usuario_id"


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(
        sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}
    ).scalar()


def _carimbos() -> list[sa.Column]:
    return [
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "ciclo_educador",
        sa.Column(
            "ciclo_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.ciclo.id", name="fk_ciclo_educador_ciclo_id_ciclo"),
            primary_key=True,
        ),
        sa.Column(
            "usuario_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id", name="fk_ciclo_educador_usuario_id_usuario"),
            primary_key=True,
        ),
        sa.Column(
            "criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_ciclo_educador_usuario_id", "ciclo_educador", ["usuario_id"], schema=SCHEMA
    )

    op.create_table(
        "sessao",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "ciclo_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.ciclo.id", name="fk_sessao_ciclo_id_ciclo"),
            nullable=False,
        ),
        sa.Column("data", sa.Date(), nullable=False),
        sa.Column("hora_inicio", sa.Time(), nullable=False),
        sa.Column("hora_fim", sa.Time(), nullable=False),
        sa.Column(
            "status", sa.String(20), nullable=False, server_default=sa.text("'prevista'")
        ),
        sa.Column("motivo_cancelamento", sa.String(500), nullable=True),
        *_carimbos(),
        sa.CheckConstraint("status IN ('prevista', 'cancelada')", name="ck_sessao_status"),
        sa.CheckConstraint("hora_fim > hora_inicio", name="ck_sessao_horario"),
        sa.CheckConstraint(
            "(status = 'prevista' AND motivo_cancelamento IS NULL) "
            "OR (status = 'cancelada' AND motivo_cancelamento IS NOT NULL "
            "AND length(btrim(motivo_cancelamento)) > 0)",
            name="ck_sessao_situacao",
        ),
        sa.UniqueConstraint("ciclo_id", "data", "hora_inicio", name="uq_sessao_ciclo_data_hora"),
        schema=SCHEMA,
    )
    op.create_index("ix_sessao_ciclo_id_data", "sessao", ["ciclo_id", "data"], schema=SCHEMA)

    op.create_table(
        "presenca",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column(
            "sessao_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.sessao.id", name="fk_presenca_sessao_id_sessao"),
            nullable=False,
        ),
        sa.Column(
            "matricula_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.matricula.id", name="fk_presenca_matricula_id_matricula"),
            nullable=False,
        ),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column(
            "registrado_por_usuario_id",
            sa.BigInteger(),
            sa.ForeignKey(f"{SCHEMA}.usuario.id", name="fk_presenca_registrado_por_usuario_id"),
            nullable=False,
        ),
        *_carimbos(),
        sa.CheckConstraint(
            "status IN ('presente', 'falta', 'falta_justificada')", name="ck_presenca_status"
        ),
        sa.UniqueConstraint("sessao_id", "matricula_id", name="uq_presenca_sessao_matricula"),
        schema=SCHEMA,
    )
    op.create_index("ix_presenca_matricula_id", "presenca", ["matricula_id"], schema=SCHEMA)

    # ------------------------------------------------------------ privilegio e RLS
    op.execute(f"REVOKE ALL ON {SCHEMA}.ciclo_educador FROM PUBLIC")
    op.execute(f"GRANT SELECT, DELETE ON {SCHEMA}.ciclo_educador TO pessoas_app")
    op.execute(
        f"GRANT INSERT (ciclo_id, usuario_id) ON {SCHEMA}.ciclo_educador TO pessoas_app"
    )
    for tabela, colunas in (("sessao", COLUNAS_SESSAO), ("presenca", COLUNAS_PRESENCA)):
        op.execute(f"REVOKE ALL ON {SCHEMA}.{tabela} FROM PUBLIC")
        op.execute(f"GRANT SELECT ON {SCHEMA}.{tabela} TO pessoas_app")
        op.execute(
            f"GRANT INSERT ({colunas}), UPDATE ({colunas}) ON {SCHEMA}.{tabela} TO pessoas_app"
        )

    for tabela in NOVAS:
        op.execute(f"GRANT SELECT ON {SCHEMA}.{tabela} TO pessoas_backup")
        op.execute(f"ALTER TABLE {SCHEMA}.{tabela} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY pessoas_app_tudo ON {SCHEMA}.{tabela} FOR ALL TO pessoas_app "
            "USING (true) WITH CHECK (true)"
        )
        op.execute(
            f"CREATE POLICY pessoas_backup_leitura ON {SCHEMA}.{tabela} "
            "FOR SELECT TO pessoas_backup USING (true)"
        )
        for role in ROLES_DA_DATA_API:
            if _role_existe(role):
                op.execute(f"REVOKE ALL ON {SCHEMA}.{tabela} FROM {role}")

    for tabela in ("sessao", "presenca"):
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em "
            f"BEFORE UPDATE ON {SCHEMA}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
        )


def downgrade() -> None:
    for tabela in ("presenca", "sessao"):
        op.execute(f"DROP TRIGGER tg_{tabela}_atualizado_em ON {SCHEMA}.{tabela}")
    op.drop_index("ix_presenca_matricula_id", table_name="presenca", schema=SCHEMA)
    op.drop_table("presenca", schema=SCHEMA)
    op.drop_index("ix_sessao_ciclo_id_data", table_name="sessao", schema=SCHEMA)
    op.drop_table("sessao", schema=SCHEMA)
    op.drop_index("ix_ciclo_educador_usuario_id", table_name="ciclo_educador", schema=SCHEMA)
    op.drop_table("ciclo_educador", schema=SCHEMA)
