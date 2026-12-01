"""fotos de perfil e capa guardadas no banco

Revision ID: 0015_foto
Revises: 0014_frequencia
Create Date: 2026-12-01

Ate aqui as fotos viviam no `localStorage` do navegador (`mdca-telas`,
`features/fotos/modelo.js`): sumiam ao trocar de maquina, batiam no limite de
~5 MB do navegador, e — pior — foto de CRIANCA sobrevivia ao logout, visivel
para a proxima pessoa a usar o mesmo computador.

O arquivo fica no proprio Postgres, como ja faz o `comprovante` do modulo
financeiro: `conteudo` LargeBinary, com `storage_key` reservado para a troca
futura por um bucket privado. Nao e a solucao definitiva para volume alto; e
a que reaproveita um padrao ja revisado aqui dentro, sem infraestrutura nova.

Conta de guardanapo: a tela comprime para ~512 px / JPEG 0.7 antes de enviar,
o que da 30-60 KB por foto. 200 criancas + 30 da equipe ~= 12 MB, contra 500
MB do plano do Supabase.

DELETE concedido, diferente das outras tabelas deste modulo. RN01 diz que
PESSOA nao se exclui — uma foto nao e a pessoa, e apagar precisa funcionar:
direito de imagem retirado pela familia e pedido de exclusao (LGPD) sao casos
reais e frequentes com crianca. A linha some; o cadastro fica.

Mesmo modelo de seguranca das demais: RLS, politica por role, GRANT por
coluna, nada para a Data API nem para o financeiro.
"""

import sqlalchemy as sa
from alembic import op

revision = "0015_foto"
down_revision = "0014_frequencia"
branch_labels = None
depends_on = None

S = "public"
ROLES_DA_DATA_API = ("anon", "authenticated", "service_role")

# 512 KB: a tela manda 30-60 KB depois de comprimir. O teto existe para quem
# chamar a API direto, sem passar pela compressao do navegador.
TAMANHO_MAXIMO = 512 * 1024

COLUNAS = "tipo, alvo_id, conteudo, tipo_mime, tamanho, storage_key, criado_por"


def _role_existe(role: str) -> bool:
    return op.get_bind().execute(sa.text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar()


def _tempo(nome: str) -> sa.Column:
    return sa.Column(nome, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table(
        "foto",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        # Sem FK: o alvo e de tres tabelas diferentes (`usuario`, `crianca`,
        # `projeto`). O servico confere existencia e escopo antes de gravar.
        sa.Column("tipo", sa.String(10), nullable=False),
        sa.Column("alvo_id", sa.BigInteger(), nullable=False),
        sa.Column("conteudo", sa.LargeBinary(), nullable=True),
        # Reservado para quando valer a pena mover para um bucket privado;
        # mesma saida que o `comprovante` do financeiro ja deixou pronta.
        sa.Column("storage_key", sa.String(300), nullable=True),
        sa.Column("tipo_mime", sa.String(30), nullable=False),
        sa.Column("tamanho", sa.Integer(), nullable=False),
        sa.Column(
            "criado_por",
            sa.BigInteger(),
            sa.ForeignKey(f"{S}.usuario.id", name="fk_foto_criado_por_usuario"),
            nullable=False,
        ),
        _tempo("criado_em"),
        _tempo("atualizado_em"),
        sa.CheckConstraint("tipo IN ('pessoa', 'crianca', 'projeto')", name="ck_foto_tipo"),
        sa.CheckConstraint(
            "tipo_mime IN ('image/jpeg', 'image/png', 'image/webp')", name="ck_foto_tipo_mime"
        ),
        sa.CheckConstraint(f"tamanho > 0 AND tamanho <= {TAMANHO_MAXIMO}", name="ck_foto_tamanho"),
        # Um dos dois tem de existir: ou os bytes, ou a chave no bucket.
        sa.CheckConstraint("num_nonnulls(conteudo, storage_key) >= 1", name="ck_foto_arquivo"),
        sa.UniqueConstraint("tipo", "alvo_id", name="uq_foto_tipo_alvo_id"),
        sa.PrimaryKeyConstraint("id", name="pk_foto"),
        schema=S,
    )
    op.execute(
        f"CREATE TRIGGER tg_foto_atualizado_em BEFORE UPDATE ON {S}.foto "
        f"FOR EACH ROW EXECUTE FUNCTION {S}.definir_atualizado_em()"
    )

    op.execute(f"REVOKE ALL ON {S}.foto FROM PUBLIC")
    op.execute(f"GRANT SELECT ON {S}.foto TO pessoas_app")
    op.execute(f"GRANT INSERT ({COLUNAS}), UPDATE ({COLUNAS}) ON {S}.foto TO pessoas_app")
    # Ver o cabecalho: apagar foto nao e apagar pessoa.
    op.execute(f"GRANT DELETE ON {S}.foto TO pessoas_app")
    op.execute(f"GRANT SELECT ON {S}.foto TO pessoas_backup")
    op.execute(f"ALTER TABLE {S}.foto ENABLE ROW LEVEL SECURITY")
    op.execute(
        f"CREATE POLICY pessoas_app_tudo ON {S}.foto FOR ALL TO pessoas_app "
        "USING (true) WITH CHECK (true)"
    )
    op.execute(f"CREATE POLICY pessoas_backup_leitura ON {S}.foto FOR SELECT TO pessoas_backup USING (true)")
    for role in ROLES_DA_DATA_API:
        if _role_existe(role):
            op.execute(f"REVOKE ALL ON {S}.foto FROM {role}")


def downgrade() -> None:
    op.drop_table("foto", schema=S)
