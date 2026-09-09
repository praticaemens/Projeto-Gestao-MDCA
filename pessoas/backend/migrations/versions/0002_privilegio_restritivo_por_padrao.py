"""privilegio restritivo por padrao: DELETE deixa de ser default

Correcao de desenho encontrada em revisao adversarial da 0001.

A 0001 estabeleceu `ALTER DEFAULT PRIVILEGES ... GRANT SELECT, INSERT,
UPDATE, DELETE ON TABLES TO pessoas_app`. Verificado empiricamente que
isso funciona: uma tabela criada depois pela role admin ja nasce com os
quatro privilegios para pessoas_app — inclusive DELETE.

O problema e o modo de falha que isso cria. RN01/RN13 dizem que entidade
"pessoa" nunca e excluida (crianca, familia, funcionario, voluntario — as
tabelas das specs 004 e do EP-13, que ainda nem existem). Com DELETE no
default, cada uma dessas tabelas NASCE deletavel, e a protecao so existe
se quem escrever aquela migration lembrar do REVOKE. Esquecer = buraco de
seguranca silencioso, que nenhum teste pega porque a aplicacao funciona
normalmente.

Invertendo o default, o modo de falha inverte junto: esquecer o GRANT
significa que a funcionalidade quebra alto e cedo (erro de permissao em
desenvolvimento), em vez de abrir um caminho para apagar dado de crianca
em producao. Ver PADROES_TECNICOS.md secao 1.

Tambem revoga o acesso de pessoas_app a `alembic_version`: o
`GRANT ... ON ALL TABLES` da 0001 varreu junto a tabela de controle do
proprio Alembic, dando a role de runtime da aplicacao poder de reescrever
o estado de migration do banco. Nada na aplicacao precisa disso.

Revision ID: 0002
Revises: 0001
Create Date: 2026-09-08
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"

# Unicas tabelas desta spec em que apagar linha e comportamento legitimo e
# documentado. Qualquer tabela nova que precise de DELETE ganha o GRANT na
# sua propria migration, explicitamente, com justificativa.
TABELAS_COM_DELETE = (
    # revogar papel de um usuario e um DELETE de linha (plano.md 001, 2.6)
    "usuario_papel",
    # poda oportunista dos contadores de rate limit (plano.md 001, 2.8)
    "limite_login",
    # desvincular um eixo da organizacao (US-01)
    "organizacao_eixo",
)


def upgrade() -> None:
    # 1. Default para tabelas FUTURAS: sem DELETE.
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} REVOKE DELETE ON TABLES FROM pessoas_app"
    )

    # 2. Tabelas que ja existem: tira DELETE de todas, devolve so nas tres.
    op.execute(f"REVOKE DELETE ON ALL TABLES IN SCHEMA {SCHEMA} FROM pessoas_app")
    for tabela in TABELAS_COM_DELETE:
        op.execute(f"GRANT DELETE ON {SCHEMA}.{tabela} TO pessoas_app")

    # 3. A role de runtime nao mexe no controle de migration.
    op.execute(f"REVOKE ALL ON {SCHEMA}.alembic_version FROM pessoas_app")

    # 4. `papel` e o vocabulario do RBAC inteiro e uma lista fechada
    # (constituicao secao 10; plano.md 001 2.4: "nao existe rota de API para
    # criar/editar/excluir papel"). Com INSERT/UPDATE, uma injecao de SQL em
    # qualquer endpoint faria `UPDATE papel SET codigo='psicologo' WHERE
    # codigo='educador'` e promoveria todos os educadores a leitores de
    # conteudo psicossocial sem tocar em usuario_papel e sem passar pela
    # auditoria da aplicacao. Somente leitura para pessoas_app; mudar a lista
    # e migration, como o proprio plano ja dizia.
    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.papel FROM pessoas_app")


def downgrade() -> None:
    op.execute(f"GRANT INSERT, UPDATE ON {SCHEMA}.papel TO pessoas_app")
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} GRANT DELETE ON TABLES TO pessoas_app"
    )
    op.execute(f"GRANT DELETE ON ALL TABLES IN SCHEMA {SCHEMA} TO pessoas_app")
    # volta ao estado da 0001: usuario e log_auditoria seguem restritos
    op.execute(f"REVOKE DELETE ON {SCHEMA}.usuario FROM pessoas_app")
    op.execute(f"REVOKE UPDATE, DELETE ON {SCHEMA}.log_auditoria FROM pessoas_app")
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON {SCHEMA}.alembic_version TO pessoas_app"
    )
