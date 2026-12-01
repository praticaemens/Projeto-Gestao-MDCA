"""permite o modelo 'anamnese' na ficha_preenchida (spec 018)

Revision ID: 0016_ficha_anamnese
Revises: 0015_foto
Create Date: 2026-12-01

A `ficha_preenchida` tem CHECK de vocabulario fechado em `modelo`, criado na
`0009_telas_mdca`. A spec 018 acrescentou `anamnese` a `MODELOS_DE_FICHA` no
codigo, mas o banco continuava recusando — e, como a violacao vira
IntegrityError, a rota respondia 500. Em producao isso apareceu como erro de
CORS no navegador: resposta 500 nao passa pelo `CORSMiddleware` e chega sem o
cabecalho, entao o Chrome culpa o CORS em vez do servidor.

Vocabulario fechado tem CHECK no banco de proposito: acrescentar modelo e
mudanca de schema, nao so de constante em Python. Esta migration e o que
estava faltando.
"""

from alembic import op

revision = "0016_ficha_anamnese"
down_revision = "0015_foto"
branch_labels = None
depends_on = None

S = "public"
# So o nome CURTO: a `naming_convention` do projeto
# (`ck_%(table_name)s_%(constraint_name)s`, em `app/core/db.py`) o expande
# para `ck_ficha_preenchida_modelo`. Passar o nome ja completo aqui gera
# `ck_ficha_preenchida_ck_ficha_preenchida_modelo` e o DROP nao acha nada.
RESTRICAO = "modelo"

ANTES = "'evolucao', 'educando', 'ingresso', 'autonomo', 'trabalho', 'admissao', 'voluntario'"
DEPOIS = f"{ANTES}, 'anamnese'"


def upgrade() -> None:
    op.drop_constraint(RESTRICAO, "ficha_preenchida", schema=S, type_="check")
    op.create_check_constraint(RESTRICAO, "ficha_preenchida", f"modelo IN ({DEPOIS})", schema=S)


def downgrade() -> None:
    # Nao volta se ja existir anamnese gravada: a constraint antiga recusaria
    # as linhas e o downgrade falharia no meio. Melhor falhar aqui, claro.
    op.execute(f"DELETE FROM {S}.ficha_preenchida WHERE modelo = 'anamnese'")
    op.drop_constraint(RESTRICAO, "ficha_preenchida", schema=S, type_="check")
    op.create_check_constraint(RESTRICAO, "ficha_preenchida", f"modelo IN ({ANTES})", schema=S)
