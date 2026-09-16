"""role de backup somente leitura (pessoas_backup)

Plano B de backup, decidido em 2026-09-15: o plano Free do Supabase nao faz
backup nenhum. Um pg_dump diario do schema pessoas, criptografado antes de
tocar o disco, vai para um bucket privado no R2 — ver docs/BACKUP.md.

O dump roda com uma role propria, que so le. Nunca com pessoas_app (escreve)
nem com a de migration (dona de tudo): e a credencial que fica guardada no
GitHub, entao e a de menor poder que ainda consegue ler tudo.

Pre-requisito manual, igual ao de pessoas_app na 0001: a role precisa
existir, com senha propria e `default_transaction_read_only = on`
(infra/supabase-provisionamento.sql; localmente,
infra/postgres-init/01-schemas.sql). Sem ela esta migration falha com
"role does not exist" — de proposito, em vez de pular em silencio.

Revision ID: 0005
Revises: 0004
Create Date: 2026-09-15
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"


def upgrade() -> None:
    op.execute(f"GRANT USAGE ON SCHEMA {SCHEMA} TO pessoas_backup")
    op.execute(f"GRANT SELECT ON ALL TABLES IN SCHEMA {SCHEMA} TO pessoas_backup")
    op.execute(f"GRANT SELECT ON ALL SEQUENCES IN SCHEMA {SCHEMA} TO pessoas_backup")
    # Tabelas de migrations futuras, criadas pela mesma role que roda esta.
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "GRANT SELECT ON TABLES TO pessoas_backup"
    )
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "GRANT SELECT ON SEQUENCES TO pessoas_backup"
    )


def downgrade() -> None:
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "REVOKE SELECT ON SEQUENCES FROM pessoas_backup"
    )
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "REVOKE SELECT ON TABLES FROM pessoas_backup"
    )
    op.execute(f"REVOKE SELECT ON ALL SEQUENCES IN SCHEMA {SCHEMA} FROM pessoas_backup")
    op.execute(f"REVOKE SELECT ON ALL TABLES IN SCHEMA {SCHEMA} FROM pessoas_backup")
    op.execute(f"REVOKE USAGE ON SCHEMA {SCHEMA} FROM pessoas_backup")
