"""reforcos do modelo apos validacao contra o banco real

Achados de 2026-09-15, sondando o banco em transacoes desfeitas, decididos
com o time:

1. usuario.email passa a guardar o e-mail JA normalizado
   (app/core/security.py::normalizar_email). O indice antigo
   UNIQUE (lower(trim(email))) aceitou como contas diferentes o mesmo e-mail
   com TAB no fim, com espaco nao-quebravel no fim e com acento em NFD — o
   trim() do Postgres so remove espaco ASCII. E login por igualdade nao
   achava quem se cadastrou com maiuscula. Agora um CHECK recusa qualquer
   forma nao normalizada e a unicidade vira UNIQUE simples. Se ja houver
   linha fora da forma, a migration falha e desfaz tudo (a tabela estava
   vazia quando isto foi escrito).

   A primeira versao deste CHECK listava faixas de caracteres invisiveis.
   A revisao adversarial criou 84 contas visualmente identicas com
   invisiveis fora da lista (fillers Hangul, seletores de variacao, bloco
   de tags), e dominio em largura cheia/IDN gerava duplicata. Perseguir
   lista e corrida perdida: o e-mail passou a ser ASCII (parte local
   `allow_smtputf8=False`, dominio em punycode), e o CHECK so aceita ASCII
   minusculo com dominio de rotulos alfanumericos, tamanho maximo de 254
   (limite do proprio e-mail; a coluna e 320), sem ponto no comeco/fim da
   parte local e sem ponto duplo. Sendo ASCII, `lower()`
   nao depende do locale do banco, e NFC e automatico.

   Nada de classes POSIX como [[:space:]] na expressao: dentro de text() o
   SQLAlchemy leria ":spac" como parametro de bind.

2. "Quando" confiavel — privilegio por coluna. pessoas_app conseguia gravar
   log_auditoria com ocorrido_em = 2001 e com id escolhido: RN14 impede
   editar, nao impede forjar. O mesmo valia para usuario.criado_em e
   atualizado_em, usuario_papel.concedido_em e organizacao.singleton. A role
   de runtime passa a escrever so as colunas que o sistema de fato preenche
   (inclusive em eixo_atuacao, achado pelo teste de catalogo de
   scripts/testa_privilegios.py, que cobre tambem as tabelas futuras);
   o resto vem de DEFAULT ou de trigger. usuario_papel perde UPDATE
   (conceder/revogar e sempre INSERT/DELETE — plano.md 2.6) e organizacao
   perde INSERT (linha unica, criada pela 0001).

   Atencao ao ler: REVOKE de privilegio de tabela tambem remove os de coluna
   do mesmo tipo, entao a ordem e sempre REVOKE da tabela, depois GRANT das
   colunas.

3. atualizado_em por trigger. Antes so o ORM atualizava (onupdate), e um
   UPDATE em SQL cru deixava o campo mentindo. A funcao nao move o carimbo
   em UPDATE que nao muda nada.

Revision ID: 0004
Revises: 0003
Create Date: 2026-09-15
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "pessoas"

# Mesmo texto de app/models/usuario.py. Migration nao importa model: o model
# muda com o tempo, a migration aplicada nao.
EXPRESSAO_EMAIL_NORMALIZADO = (
    r"email = lower(email)"
    r" AND length(email) <= 254"
    r" AND email ~ '^[a-z0-9!#$%&''*+/=?^_`{|}~.-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'"
    r" AND email !~ '^\.' AND email !~ '\.\.' AND email !~ '\.@'"
)

TABELAS_COM_ATUALIZADO_EM = ("organizacao", "usuario")


def upgrade() -> None:
    # --- 1. e-mail normalizado ---
    op.execute(f"DROP INDEX {SCHEMA}.uq_usuario_email")
    op.execute(
        f"ALTER TABLE {SCHEMA}.usuario ADD CONSTRAINT ck_usuario_email_normalizado "
        f"CHECK ({EXPRESSAO_EMAIL_NORMALIZADO})"
    )
    op.execute(
        f"ALTER TABLE {SCHEMA}.usuario ADD CONSTRAINT uq_usuario_email UNIQUE (email)"
    )

    # --- 2. privilegio por coluna ---
    op.execute(f"REVOKE INSERT ON {SCHEMA}.log_auditoria FROM pessoas_app")
    op.execute(
        "GRANT INSERT (usuario_id, acao, entidade, entidade_id, detalhes_json) "
        f"ON {SCHEMA}.log_auditoria TO pessoas_app"
    )

    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.usuario FROM pessoas_app")
    op.execute(
        "GRANT INSERT (nome, email, senha_hash, ativo), "
        "UPDATE (nome, email, senha_hash, ativo) "
        f"ON {SCHEMA}.usuario TO pessoas_app"
    )

    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.usuario_papel FROM pessoas_app")
    op.execute(
        f"GRANT INSERT (usuario_id, papel_id) ON {SCHEMA}.usuario_papel TO pessoas_app"
    )

    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.organizacao FROM pessoas_app")
    op.execute(
        "GRANT UPDATE (nome, capacidade_maxima_atendimento, horario_funcionamento) "
        f"ON {SCHEMA}.organizacao TO pessoas_app"
    )

    # eixo_atuacao: so `codigo` e `nome` sao dados de entrada; o id e do banco.
    op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.eixo_atuacao FROM pessoas_app")
    op.execute(
        "GRANT INSERT (codigo, nome), UPDATE (codigo, nome) "
        f"ON {SCHEMA}.eixo_atuacao TO pessoas_app"
    )

    # Coluna identity nao precisa de USAGE na sequence para o INSERT: o unico
    # uso que sobrava era queimar ids com nextval().
    op.execute(f"REVOKE USAGE ON ALL SEQUENCES IN SCHEMA {SCHEMA} FROM pessoas_app")
    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "REVOKE USAGE ON SEQUENCES FROM pessoas_app"
    )

    # --- 3. atualizado_em por trigger ---
    op.execute(
        f"""
        CREATE FUNCTION {SCHEMA}.definir_atualizado_em() RETURNS trigger
        LANGUAGE plpgsql
        SET search_path = pg_catalog
        AS $$
        BEGIN
            IF NEW IS DISTINCT FROM OLD THEN
                NEW.atualizado_em := now();
            END IF;
            RETURN NEW;
        END
        $$
        """
    )
    op.execute(
        f"REVOKE EXECUTE ON FUNCTION {SCHEMA}.definir_atualizado_em() FROM PUBLIC"
    )
    for tabela in TABELAS_COM_ATUALIZADO_EM:
        op.execute(
            f"CREATE TRIGGER tg_{tabela}_atualizado_em "
            f"BEFORE UPDATE ON {SCHEMA}.{tabela} "
            f"FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.definir_atualizado_em()"
        )


def downgrade() -> None:
    for tabela in TABELAS_COM_ATUALIZADO_EM:
        op.execute(f"DROP TRIGGER tg_{tabela}_atualizado_em ON {SCHEMA}.{tabela}")
    op.execute(f"DROP FUNCTION {SCHEMA}.definir_atualizado_em()")

    op.execute(
        f"ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} "
        "GRANT USAGE ON SEQUENCES TO pessoas_app"
    )
    op.execute(f"GRANT USAGE ON ALL SEQUENCES IN SCHEMA {SCHEMA} TO pessoas_app")

    # REVOKE da tabela limpa tambem os privilegios de coluna; depois volta o
    # estado deixado pela 0002.
    op.execute(f"REVOKE INSERT ON {SCHEMA}.log_auditoria FROM pessoas_app")
    op.execute(f"GRANT INSERT ON {SCHEMA}.log_auditoria TO pessoas_app")
    for tabela in ("usuario", "usuario_papel", "organizacao", "eixo_atuacao"):
        op.execute(f"REVOKE INSERT, UPDATE ON {SCHEMA}.{tabela} FROM pessoas_app")
        op.execute(f"GRANT INSERT, UPDATE ON {SCHEMA}.{tabela} TO pessoas_app")

    op.execute(f"ALTER TABLE {SCHEMA}.usuario DROP CONSTRAINT uq_usuario_email")
    op.execute(
        f"ALTER TABLE {SCHEMA}.usuario DROP CONSTRAINT ck_usuario_email_normalizado"
    )
    op.execute(
        f"CREATE UNIQUE INDEX uq_usuario_email ON {SCHEMA}.usuario (lower(trim(email)))"
    )
