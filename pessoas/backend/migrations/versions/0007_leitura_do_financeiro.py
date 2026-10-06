"""leitura do modulo financeiro sobre a superficie do contrato

Revision ID: 0007
Revises: 0006
Create Date: 2026-10-06

O `CONTRATO-PROJETO-CICLO.md` ja dizia, desde o inicio, que este GRANT
"e gerenciado por uma migration do modulo pessoas, revisada com atencao
redobrada por afetar outro modulo". Esta e essa migration.

**Por que ela existe mesmo com os GRANT ja rodados a mao no Supabase
(2026-10-06):** `alembic check` NAO ve GRANT — esta escrito em
`docs/PADROES_TECNICOS.md` secao 5, verificado empiricamente. Privilegio
concedido so pelo SQL Editor e invisivel para o versionamento e
desaparece na proxima recriacao do ambiente. O ambiente do Supabase ja
foi recriado do zero DUAS vezes neste projeto; na terceira, o backend do
financeiro quebraria com "permission denied for schema pessoas" e
ninguem ligaria uma coisa a outra.

Duas coisas que faltavam no que foi rodado a mao, e que esta migration
conserta:

1. **`USAGE` no schema `pessoas`.** Sem ele, GRANT em tabela nao serve
   para nada: qualquer SELECT falha com "permission denied for schema".
   Era a peca que faltava para o financeiro conseguir ler qualquer coisa.
2. **`SELECT` em `projeto` e `ciclo`** — a superficie original do
   contrato, que nunca chegou a ser concedida porque dependia de saber o
   nome da role.

O que NAO entra, e e o ponto da fronteira: `crianca`, `familia`,
`atendimento_conteudo` (quando existirem), `log_auditoria`, `organizacao`
e `eixo_atuacao`. O financeiro nao tem motivo para ver dado de crianca, e
`log_auditoria` e imutavel por RN14.

Sem `ALTER ROLE` nesta migration, de proposito: no Supabase o `postgres`
nao e superusuario e `ALTER ROLE ... NOSUPERUSER` aborta a transacao — foi
o que aconteceu na 0005.
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

SCHEMA = "pessoas"
ROLE = "financeiro_app"

# Superficie do contrato: o financeiro amarra orcamento a um projeto/ciclo real.
TABELAS_DO_CONTRATO = ("projeto", "ciclo")

# Autenticacao (opcao B, decidida em 2026-10-02): o backend do financeiro
# valida o JWT emitido por pessoas e confere `ativo` e papeis no banco, a cada
# requisicao — e o que mantem a revogacao de acesso imediata nos dois modulos.
#
# GRANT POR COLUNA, e nao na tabela: `senha_hash` fica de fora. Mesmo que o
# backend do financeiro seja comprometido, ele nao le hash de senha da equipe.
COLUNAS_DE_USUARIO = "id, nome, email, ativo"
TABELAS_DE_PAPEL = ("usuario_papel", "papel")


def upgrade() -> None:
    # O Postgres so executa `docker-entrypoint-initdb.d` na PRIMEIRA criacao
    # do volume. Quem ja tinha o banco local antes de 2026-10-06 nao recebeu a
    # role, e sem esta checagem o `alembic upgrade head` aborta com um
    # "role does not exist" que nao diz o que fazer.
    if not op.get_bind().execute(
        sa.text(f"SELECT to_regrole('{ROLE}') IS NOT NULL")
    ).scalar():
        raise RuntimeError(
            f"A role {ROLE} nao existe neste banco.\n"
            "  Banco local: rode `infra/postgres-init/01-schemas.sql` nele "
            "(e idempotente) — o Postgres so roda os scripts de init na "
            "primeira criacao do volume, entao quem tinha o banco de antes "
            "nao a tem. Com Docker: `docker compose down -v` tambem resolve, "
            "apagando o volume.\n"
            "  Supabase: ver financeiro/docs/DEPLOY.md secao 1."
        )

    # Pre-requisito de tudo: sem USAGE, nenhum GRANT de tabela tem efeito.
    op.execute(f"GRANT USAGE ON SCHEMA {SCHEMA} TO {ROLE}")

    for tabela in TABELAS_DO_CONTRATO:
        op.execute(f"GRANT SELECT ON {SCHEMA}.{tabela} TO {ROLE}")

    op.execute(f"GRANT SELECT ({COLUNAS_DE_USUARIO}) ON {SCHEMA}.usuario TO {ROLE}")
    for tabela in TABELAS_DE_PAPEL:
        op.execute(f"GRANT SELECT ON {SCHEMA}.{tabela} TO {ROLE}")


def downgrade() -> None:
    for tabela in TABELAS_DE_PAPEL:
        op.execute(f"REVOKE SELECT ON {SCHEMA}.{tabela} FROM {ROLE}")
    op.execute(f"REVOKE SELECT ({COLUNAS_DE_USUARIO}) ON {SCHEMA}.usuario FROM {ROLE}")
    for tabela in TABELAS_DO_CONTRATO:
        op.execute(f"REVOKE SELECT ON {SCHEMA}.{tabela} FROM {ROLE}")
    op.execute(f"REVOKE USAGE ON SCHEMA {SCHEMA} FROM {ROLE}")
