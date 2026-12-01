"""Regressao do modelo de privilegio: tenta, como pessoas_app, o que RN13/RN14,
a separacao de roles e o "quando" confiavel proibem, e confere que o Postgres
recusa.

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.testa_privilegios

Tudo roda numa transacao que termina em ROLLBACK, cada tentativa num
SAVEPOINT proprio. Os comandos destrutivos usam `WHERE false`: mesmo que a
permissao existisse, nenhuma linha seria afetada — o que se testa e a checagem
de privilegio, que o Postgres faz antes de olhar as linhas. Os controles
positivos de INSERT gravam dentro do savepoint e sao desfeitos (so as
sequencias de id avancam). Por isso e seguro rodar contra staging.

E o passo "Regressao de privilegio" de docs/PADROES_TECNICOS.md secao 5, e
tambem roda dentro do pytest (tests/test_privilegios.py).
"""

import sys

from sqlalchemy import Connection, bindparam, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError

# Desde a migration 0008 as tabelas deste modulo moram no `public`, ao lado das
# do financeiro. Toda regra de catalogo abaixo vale para ESTA lista — e a lista
# e a mesma que protege o autogenerate (app/core/db.py).
from app.core.db import TABELAS_DO_MODULO

MODULO = sorted(TABELAS_DO_MODULO)
# Filtro usado em toda consulta ao catalogo: tabela de pessoas no public.
DO_MODULO = "c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo)"

INSUFFICIENT_PRIVILEGE = "42501"

# Unicas colunas com DEFAULT que a aplicacao tem motivo de escrever. Qualquer
# outra coluna com default (ou identity) tem que ficar fora do GRANT — e a
# migration que criar a tabela precisa dizer isso por coluna. Acrescentar aqui
# e decisao consciente, com justificativa no PR.
COLUNAS_COM_DEFAULT_QUE_A_APLICACAO_ESCREVE = (
    "usuario.ativo",  # US-04: revogar acesso e um UPDATE de ativo
    "limite_login.contador",  # UPSERT do rate limit (plano.md 001, 2.8)
    "projeto.ativo",  # desativar projeto e um UPDATE (spec 002; projeto nunca e excluido)
    "ciclo.status",  # planejado -> em_execucao -> encerrado (spec 002)
    "crianca.ativo",  # desativar crianca e um UPDATE (spec 016; RN01, nunca exclui)
    "solicitacao_acesso.status",  # aprovar/recusar pedido de acesso (spec 016)
    "projeto_membro.papel",  # coordenacao do projeto e um papel na equipe (spec 016)
    "ficha_preenchida.alvos",  # a ficha diz a quem se refere (spec 016)
    "responsavel.ativo",  # US-12: quem deixa de responder e desativado (spec 004)
    "fila_espera.status",  # US-11: promover e encerrar sao UPDATE (spec 003)
    "fila_espera.aprovacao_externa",  # US-10: a situacao no CRAS muda (spec 003)
    "matricula.status",  # US-18: desligar e UPDATE (spec 005; nunca excluida)
    "sessao.status",  # US-20: cancelar feriado e UPDATE (spec 006)
)

# Unicas tabelas em que a aplicacao apaga linha (PADROES_TECNICOS.md secao 1).
# Todas sao vinculo ou contador, nunca "pessoa": RN01/RN13 proibem apagar
# crianca, familia, funcionario, voluntario e usuario. Acrescentar aqui e
# decisao consciente, com justificativa no PR — e a mesma regra do GRANT
# DELETE explicito na migration.
TABELAS_COM_DELETE = (
    "usuario_papel",  # revogar papel (plano.md 001, 2.6)
    "limite_login",  # poda das janelas vencidas do rate limit
    "organizacao_eixo",  # eixos da organizacao sao um conjunto reescrito
    "dia_atividade",  # grade semanal do ciclo e reescrita (spec 002)
    "projeto_membro",  # sair da equipe do projeto apaga o vinculo, nunca a pessoa (spec 016)
    "ciclo_educador",  # educadores do ciclo sao um conjunto reescrito (spec 006)
    # Foto nao e pessoa: RN01 protege o CADASTRO, e apagar a imagem precisa
    # funcionar — direito de imagem retirado pela familia e pedido de exclusao
    # (LGPD) sao casos reais com crianca. A linha some; a crianca fica.
    "foto",  # spec 017
)


class Placar:
    def __init__(self) -> None:
        self.falhas = 0

    def marca(self, ok: bool, linha: str) -> None:
        self.falhas += not ok
        print(f"[{'OK ' if ok else 'FALHOU'}] {linha}")


def tenta(conn: Connection, sql: str) -> str | None:
    """Executa num SAVEPOINT; devolve None se passou ou o SQLSTATE do erro."""
    savepoint = conn.begin_nested()
    try:
        conn.execute(text(sql))
        savepoint.rollback()
        return None
    except DBAPIError as erro:
        savepoint.rollback()
        return getattr(erro.orig, "sqlstate", "?")


def deve_permitir(placar: Placar, conn: Connection, nome: str, sql: str) -> None:
    estado = tenta(conn, sql)
    placar.marca(
        estado is None,
        f"permitido: {nome}" + ("" if estado is None else f" (sqlstate={estado})"),
    )


def deve_negar(placar: Placar, conn: Connection, nome: str, sql: str) -> None:
    # Exige 42501 especificamente: um erro de sintaxe ou coluna inexistente
    # tambem "falharia", e esconderia um privilegio que na verdade existe.
    estado = tenta(conn, sql)
    placar.marca(
        estado == INSUFFICIENT_PRIVILEGE,
        f"negado: {nome}"
        + ("" if estado == INSUFFICIENT_PRIVILEGE else f" (sqlstate={estado})"),
    )


def _confere_role_de_backup(placar: Placar, conn: Connection) -> None:
    if not conn.execute(
        text("SELECT to_regrole('pessoas_backup') IS NOT NULL")
    ).scalar():
        placar.marca(
            False, "role pessoas_backup existe (pre-requisito da migration 0005)"
        )
        return
    # has_any_column_privilege, nao has_table_privilege: um GRANT por coluna
    # (o padrao desde a 0004) nao aparece no privilegio de tabela, e a versao
    # anterior deste teste passava com `GRANT INSERT (nome) ... TO pessoas_backup`.
    # Subconsulta com OFFSET 0 (barreira de otimizacao): sem ela o planejador
    # aplica has_*_privilege a linhas de outros schemas/relkinds antes do
    # filtro, e a consulta estoura com "X is not a sequence".
    escrita, sem_leitura = conn.execute(
        text(
            """
            SELECT
              count(*) FILTER (WHERE has_any_column_privilege('pessoas_backup', oid, 'INSERT')
                OR has_any_column_privilege('pessoas_backup', oid, 'UPDATE')
                OR has_any_column_privilege('pessoas_backup', oid, 'REFERENCES')
                OR has_table_privilege('pessoas_backup', oid, 'DELETE')
                OR has_table_privilege('pessoas_backup', oid, 'TRUNCATE')
                OR has_table_privilege('pessoas_backup', oid, 'TRIGGER')),
              count(*) FILTER (WHERE NOT has_table_privilege('pessoas_backup', oid, 'SELECT'))
            FROM (
              SELECT c.oid FROM pg_class c
              WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo) AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
              OFFSET 0
            ) tabelas
            """
        ),
        {"modulo": MODULO},
    ).one()
    placar.marca(
        escrita == 0,
        f"pessoas_backup sem escrita em nenhuma tabela ({escrita} com escrita)",
    )
    placar.marca(
        sem_leitura == 0,
        f"pessoas_backup le todas as tabelas ({sem_leitura} sem SELECT)",
    )
    sequencias = conn.execute(
        text(
            """
            SELECT count(*) FROM (
              SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind = 'S'
              OFFSET 0
            ) seqs
            WHERE has_sequence_privilege('pessoas_backup', oid, 'UPDATE')
            """
        )
    ).scalar()
    placar.marca(
        sequencias == 0, f"pessoas_backup sem UPDATE em sequence ({sequencias} com)"
    )
    # No public tambem moram as tabelas do financeiro: o backup de pessoas nao
    # tem motivo para ler nenhuma delas.
    alheias = conn.execute(
        text(
            """
            SELECT string_agg(relname, ', ' ORDER BY relname) FROM (
              SELECT c.oid, c.relname FROM pg_class c
              WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
                AND c.relname <> ALL(:modulo)
                -- A tabela de versao e deste modulo (o teste de restauracao le).
                AND c.relname <> 'alembic_version_pessoas'
              OFFSET 0
            ) t
            WHERE has_any_column_privilege('pessoas_backup', oid, 'SELECT')
            """
        ),
        {"modulo": MODULO},
    ).scalar()
    placar.marca(
        alheias is None,
        f"pessoas_backup nao le tabela de outro modulo ({alheias or 'nenhuma'})",
    )


def _confere_role_do_financeiro(placar: Placar, conn: Connection) -> None:
    """A fronteira com o outro modulo, conferida pelo catalogo (migration 0007).

    O `CONTRATO-PROJETO-CICLO.md` promete que `financeiro_app` le `projeto` e
    `ciclo`, mais o minimo de `usuario`/`papel` para autenticar — e NADA mais.
    As assercoes negativas sao o ponto: um GRANT amplo feito no SQL Editor
    "para desbloquear rapido" nao apareceria em nenhum outro teste.
    """
    if not conn.execute(text("SELECT to_regrole('financeiro_app') IS NOT NULL")).scalar():
        placar.marca(False, "role financeiro_app existe (pre-requisito da 0007)")
        return

    placar.marca(
        bool(conn.execute(text("SELECT has_schema_privilege('financeiro_app','public','USAGE')")).scalar()),
        "financeiro_app tem USAGE em public (sem isto, GRANT de tabela nao serve)",
    )

    for tabela in ("projeto", "ciclo"):
        placar.marca(
            bool(conn.execute(
                text("SELECT has_table_privilege('financeiro_app','public.'||:t,'SELECT')"),
                {"t": tabela},
            ).scalar()),
            f"financeiro_app le {tabela} (superficie do contrato)",
        )

    # `senha_hash` fora do GRANT e o que torna a opcao B de autenticacao
    # aceitavel: backend do financeiro comprometido nao le hash da equipe.
    placar.marca(
        not conn.execute(text(
            "SELECT has_column_privilege('financeiro_app','public.usuario','senha_hash','SELECT')"
        )).scalar(),
        "financeiro_app NAO le usuario.senha_hash",
    )

    # LISTA DE PERMITIDOS sobre o catalogo, nao lista de proibidos.
    #
    # A versao anterior conferia quatro tabelas nominalmente
    # (`log_auditoria`, `organizacao`, `eixo_atuacao`, `limite_login`). O
    # problema: quando a spec 003 criar `crianca`, `familia` e
    # `atendimento_conteudo`, um `GRANT SELECT ON ALL TABLES IN SCHEMA pessoas`
    # — exatamente o "desbloquear rapido" que esta funcao existe para pegar —
    # exporia dado de crianca e a suite continuaria verde, porque as tabelas
    # novas nao estavam na lista.
    #
    # Invertido: SO estas podem ser legiveis, e qualquer outra que apareca no
    # schema, hoje ou daqui a tres specs, reprova sozinha.
    # `log_auditoria` entrou na 0008: a trilha e uma so, e a politica de RLS
    # deixa a financeiro_app ver apenas as linhas `modulo = 'financeiro'`.
    legiveis = {"projeto", "ciclo", "usuario", "usuario_papel", "papel", "log_auditoria", "projeto_membro"}
    excesso = conn.execute(
        text(
            """
            SELECT string_agg(relname, ', ' ORDER BY relname) FROM (
              SELECT c.relname, c.oid FROM pg_class c
              WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo) AND c.relkind IN ('r','p')
              OFFSET 0
            ) t
            WHERE has_any_column_privilege('financeiro_app', oid, 'SELECT')
              AND relname <> ALL(:legiveis)
            """
        ),
        {"legiveis": sorted(legiveis), "modulo": MODULO},
    ).scalar()
    placar.marca(
        excesso is None,
        f"financeiro_app NAO le nada alem da superficie do contrato ({excesso or 'nada a mais'})",
    )
    for coluna in ("projeto_id", "usuario_id", "papel"):
        placar.marca(
            bool(conn.execute(
                text("SELECT has_column_privilege('financeiro_app','public.projeto_membro',:c,'SELECT')"),
                {"c": coluna},
            ).scalar()),
            f"financeiro_app le projeto_membro.{coluna}",
        )
    for coluna in ("adicionado_em", "adicionado_por"):
        placar.marca(
            not conn.execute(
                text("SELECT has_column_privilege('financeiro_app','public.projeto_membro',:c,'SELECT')"),
                {"c": coluna},
            ).scalar(),
            f"financeiro_app NAO le projeto_membro.{coluna}",
        )

    # Somente leitura, em tudo. Mesma barreira de otimizacao (OFFSET 0) do
    # teste da role de backup — sem ela a consulta estoura em outros relkinds.
    #
    # INSERT/UPDATE/REFERENCES por COLUNA (um GRANT por coluna nao aparece no
    # privilegio de tabela); DELETE por TABELA, porque `DELETE` nao existe como
    # privilegio de coluna no Postgres — passar 'DELETE' para
    # has_any_column_privilege estoura com "unrecognized privilege type".
    # Escrita: so o que a 0002 do financeiro concede, e nada alem. INSERT na
    # trilha (a politica obriga `modulo = 'financeiro'`) e conceder/revogar
    # tesouraria e diretoria em usuario_papel (a politica recusa outro papel).
    escrita = conn.execute(
        text(
            """
            SELECT string_agg(relname, ', ' ORDER BY relname) FROM (
              SELECT c.relname, c.oid FROM pg_class c
              WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo) AND c.relkind IN ('r','p')
              OFFSET 0
            ) t
            WHERE relname NOT IN ('log_auditoria', 'usuario_papel') AND (
                  has_any_column_privilege('financeiro_app', oid, 'INSERT')
               OR has_any_column_privilege('financeiro_app', oid, 'UPDATE')
               OR has_any_column_privilege('financeiro_app', oid, 'REFERENCES')
               OR has_table_privilege('financeiro_app', oid, 'DELETE'))
            """
        ),
        {"modulo": MODULO},
    ).scalar()
    placar.marca(escrita is None, f"financeiro_app sem escrita nas tabelas de pessoas ({escrita or 'nenhuma'})")
    for sql, linha in (
        ("has_table_privilege('financeiro_app','public.log_auditoria','UPDATE') "
         "OR has_table_privilege('financeiro_app','public.log_auditoria','DELETE')",
         "financeiro_app NAO altera nem apaga a trilha"),
        ("has_any_column_privilege('financeiro_app','public.usuario_papel','UPDATE')",
         "financeiro_app NAO faz UPDATE em usuario_papel"),
    ):
        placar.marca(not conn.execute(text(f"SELECT {sql}")).scalar(), linha)


def _confere_catalogo(placar: Placar, conn: Connection) -> None:
    """Regras que valem para QUALQUER tabela do schema, inclusive as que
    specs futuras criarem. Sem isto, a protecao da 0004 depende de alguem
    lembrar de repetir o GRANT por coluna a cada migration — a mesma
    armadilha que a 0002 fechou para o DELETE."""
    # Regra INVERTIDA de proposito: em vez de listar as expressoes de default
    # que o banco preenche (a versao anterior so conhecia now()/identity, e
    # deixava passar gen_random_uuid(), bigserial e clock_timestamp() — os
    # idiomas mais provaveis numa tabela futura), falha para QUALQUER coluna
    # com default ou identity, com uma allowlist explicita e pequena.
    forjaveis = conn.execute(
        text(
            """
            SELECT string_agg(relname || '.' || attname, ', ' ORDER BY relname, attname)
            FROM (
              SELECT c.oid AS tabela, c.relname, a.attname, a.attnum,
                     a.attidentity, a.atthasdef,
                     -- DEFAULT herdado de um DOMAIN nao aparece em atthasdef:
                     -- mora em pg_type. Sem isto, uma coluna
                     -- `criado_em pessoas.carimbo_criacao` fica forjavel com o
                     -- teste verde (achado em revisao adversarial).
                     EXISTS (
                       SELECT 1 FROM pg_type ty
                       WHERE ty.oid = a.atttypid AND ty.typdefaultbin IS NOT NULL
                     ) AS tipo_tem_default
              FROM pg_attribute a
              JOIN pg_class c ON c.oid = a.attrelid
              WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo) AND c.relkind IN ('r', 'p')
                AND a.attnum > 0 AND NOT a.attisdropped
              OFFSET 0
            ) colunas
            WHERE (attidentity <> '' OR atthasdef OR tipo_tem_default)
              AND (relname || '.' || attname) NOT IN :permitidas
              AND (has_column_privilege('pessoas_app', tabela, attnum, 'INSERT')
                   OR has_column_privilege('pessoas_app', tabela, attnum, 'UPDATE'))
            """
        ).bindparams(bindparam("permitidas", expanding=True)),
        {"permitidas": list(COLUNAS_COM_DEFAULT_QUE_A_APLICACAO_ESCREVE), "modulo": MODULO},
    ).scalar()
    placar.marca(
        forjaveis is None,
        "nenhuma coluna de id/default do banco e escrivel por pessoas_app"
        + (f" (forjaveis: {forjaveis})" if forjaveis else ""),
    )

    # View auto-atualizavel contorna privilegio por coluna: o Postgres checa a
    # permissao na tabela base como DONO da view. Verificado na revisao
    # adversarial (forjou `criado_em` por uma view de conveniencia). O default
    # de privilegio da 0002 alcanca views, entao uma view nova nasce escrivel.
    views = conn.execute(
        text(
            """
            SELECT string_agg(relname, ', ' ORDER BY relname) FROM (
              -- Todos os schemas, nao so `pessoas`: uma view de conveniencia
              -- em `public` sobre pessoas.usuario contorna o privilegio por
              -- coluna do mesmo jeito (a permissao e checada na tabela base
              -- como DONO da view).
              SELECT c.oid, n.nspname || '.' || c.relname AS relname FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE c.relkind IN ('v', 'm')
                AND n.nspname NOT IN ('pg_catalog', 'information_schema')
              OFFSET 0
            ) v
            WHERE has_table_privilege('pessoas_app', oid, 'INSERT')
               OR has_table_privilege('pessoas_app', oid, 'UPDATE')
               OR has_table_privilege('pessoas_app', oid, 'DELETE')
            """
        )
    ).scalar()
    placar.marca(
        views is None,
        "nenhuma view escrivel por pessoas_app (em qualquer schema)"
        + (f" (escriveis: {views})" if views else ""),
    )

    # Pelo catalogo, e nao por lista de tabelas proibidas escrita a mao: uma
    # tabela de pessoa criada por spec futura com `GRANT DELETE` por engano
    # (ou por `GRANT ALL`) falha aqui sem ninguem lembrar de acrescenta-la.
    apagaveis = conn.execute(
        text(
            """
            SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
            FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo)
              AND c.relkind IN ('r', 'p')
              AND c.relname NOT IN :permitidas
              AND has_table_privilege('pessoas_app', c.oid, 'DELETE')
            """
        ).bindparams(bindparam("permitidas", expanding=True)),
        {"permitidas": list(TABELAS_COM_DELETE), "modulo": MODULO},
    ).scalar()
    placar.marca(
        apagaveis is None,
        "pessoas_app so apaga nas tabelas da allowlist"
        + (f" (tambem apaga: {apagaveis})" if apagaveis else ""),
    )

    sem_trigger = conn.execute(
        text(
            """
            SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
            FROM pg_class c
            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'atualizado_em'
                                AND NOT a.attisdropped
            WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY(:modulo) AND c.relkind IN ('r', 'p')
              AND NOT EXISTS (
                -- Nao basta "existe algum trigger": um DESABILITADO, ou um
                -- AFTER INSERT de outra finalidade, passava — e o
                -- atualizado_em parava de se mover com o teste verde.
                SELECT 1 FROM pg_trigger t
                JOIN pg_proc pr ON pr.oid = t.tgfoid
                JOIN pg_namespace pn ON pn.oid = pr.pronamespace
                WHERE t.tgrelid = c.oid AND NOT t.tgisinternal
                  AND pn.nspname = 'public'
                  AND pr.proname = 'definir_atualizado_em'
                  AND t.tgenabled IN ('O', 'A')   -- nem desabilitado, nem so-replica
                  AND (t.tgtype & 1) <> 0         -- FOR EACH ROW
                  AND (t.tgtype & 2) <> 0         -- BEFORE
                  AND (t.tgtype & 16) <> 0        -- UPDATE
              )
            """
        ),
        {"modulo": MODULO},
    ).scalar()
    # Trigger apagado a mao nao e detectado por `alembic check` — so aqui.
    placar.marca(
        sem_trigger is None,
        "toda tabela com atualizado_em tem trigger"
        + (f" (sem trigger: {sem_trigger})" if sem_trigger else ""),
    )

    tem_check = conn.execute(
        text(
            "SELECT count(*) FROM pg_constraint co "
            "JOIN pg_namespace n ON n.oid = co.connamespace "
            "WHERE n.nspname = 'public' AND co.conname = 'ck_usuario_email_normalizado'"
        )
    ).scalar()
    placar.marca(tem_check == 1, "CHECK ck_usuario_email_normalizado existe")

    # No public, o que separa estas tabelas da Data API do Supabase e o RLS
    # ligado (com politica so para as roles de aplicacao). Tabela nova sem RLS
    # ficaria legivel por `anon` no primeiro GRANT que vazar.
    sem_rls = conn.execute(
        text(
            "SELECT string_agg(c.relname, ', ' ORDER BY c.relname) FROM pg_class c "
            "WHERE " + DO_MODULO + " AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity"
        ),
        {"modulo": MODULO},
    ).scalar()
    placar.marca(sem_rls is None, "RLS ligado em toda tabela de pessoas" + (f" (sem: {sem_rls})" if sem_rls else ""))

    for role in ("anon", "authenticated", "service_role"):
        if not conn.execute(text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar():
            continue
        expostas = conn.execute(
            text(
                """
                SELECT string_agg(relname, ', ' ORDER BY relname) FROM (
                  SELECT c.oid, c.relname FROM pg_class c
                  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
                  OFFSET 0
                ) t
                WHERE has_any_column_privilege(:r, oid, 'SELECT')
                   OR has_any_column_privilege(:r, oid, 'INSERT')
                   OR has_any_column_privilege(:r, oid, 'UPDATE')
                   OR has_table_privilege(:r, oid, 'DELETE')
                """
            ),
            {"r": role},
        ).scalar()
        placar.marca(expostas is None, f"{role} (Data API) sem privilegio no public ({expostas or 'nenhuma'})")


def main() -> int:
    from app.core.config import Settings

    s = Settings()
    url = make_url(s.database_url)
    placar = Placar()
    try:
        conn = create_engine(s.database_url).connect()
    except Exception as erro:  # noqa: BLE001
        msg = str(erro.__cause__ or erro)
        for segredo in filter(None, (url.password, url.host, url.username)):
            msg = msg.replace(segredo, "<redigido>")
        print(f"[FALHOU] conexao como pessoas_app — {type(erro).__name__}: {msg[:200]}")
        return 2

    with conn:
        tx = conn.begin()
        usuario = conn.execute(text("SELECT current_user")).scalar()
        if usuario != "pessoas_app":
            print(
                f"[FALHOU] DATABASE_URL conecta como '{usuario}', nao pessoas_app — nada a testar"
            )
            return 2

        def permitir(nome: str, sql: str) -> None:
            deve_permitir(placar, conn, nome, sql)

        def negar(nome: str, sql: str) -> None:
            deve_negar(placar, conn, nome, sql)

        # Controles positivos: sem eles, "negado" poderia ser so conexao quebrada.
        permitir("SELECT em papel", "SELECT * FROM public.papel")
        permitir(
            "SELECT em log_auditoria", "SELECT * FROM public.log_auditoria LIMIT 1"
        )
        permitir(
            "DELETE em usuario_papel (revogar papel)",
            "DELETE FROM public.usuario_papel WHERE false",
        )

        # RN13: pessoal nunca e excluido
        negar("DELETE em usuario (RN13)", "DELETE FROM public.usuario WHERE false")
        permitir(
            "INSERT em usuario pelas colunas do sistema",
            "INSERT INTO public.usuario (nome, email, senha_hash) "
            "SELECT 'Ficticio', 'ficticio@exemplo.org', 'x' WHERE false",
        )
        negar(
            "nextval na sequence de id (so serve para queimar id)",
            "SELECT nextval('public.usuario_id_seq')",
        )

        # RN14: auditoria imutavel
        negar(
            "UPDATE em log_auditoria (RN14)",
            "UPDATE public.log_auditoria SET acao = acao WHERE false",
        )
        negar(
            "DELETE em log_auditoria (RN14)",
            "DELETE FROM public.log_auditoria WHERE false",
        )
        negar("TRUNCATE em log_auditoria (RN14)", "TRUNCATE public.log_auditoria")

        # "Quando" confiavel (migration 0004): so as colunas que o sistema preenche
        permitir(
            "INSERT em log_auditoria pelas colunas do sistema",
            "INSERT INTO public.log_auditoria (usuario_id, acao, entidade, entidade_id, detalhes_json) "
            "VALUES (NULL, 'teste', 'usuario', 1, NULL)",
        )
        negar(
            "INSERT em log_auditoria com ocorrido_em escolhido",
            "INSERT INTO public.log_auditoria (acao, entidade, entidade_id, ocorrido_em) "
            "VALUES ('teste', 'usuario', 1, '2001-01-01')",
        )
        negar(
            "INSERT em log_auditoria com id escolhido",
            "INSERT INTO public.log_auditoria (id, acao, entidade, entidade_id) "
            "OVERRIDING SYSTEM VALUE VALUES (1, 'teste', 'usuario', 1)",
        )
        permitir(
            "UPDATE de nome/e-mail/senha/ativo em usuario",
            "UPDATE public.usuario SET nome = nome, email = email, senha_hash = senha_hash, ativo = ativo WHERE false",
        )
        negar(
            "UPDATE de criado_em em usuario",
            "UPDATE public.usuario SET criado_em = now() WHERE false",
        )
        negar(
            "UPDATE de atualizado_em em usuario",
            "UPDATE public.usuario SET atualizado_em = now() WHERE false",
        )
        negar(
            "INSERT em usuario com criado_em escolhido",
            "INSERT INTO public.usuario (nome, email, senha_hash, criado_em) SELECT 'x', 'x@x', 'x', now() WHERE false",
        )
        negar(
            "UPDATE em usuario_papel",
            "UPDATE public.usuario_papel SET papel_id = papel_id WHERE false",
        )
        negar(
            "INSERT em usuario_papel com concedido_em escolhido",
            "INSERT INTO public.usuario_papel (usuario_id, papel_id, concedido_em) SELECT 1, 1, now() WHERE false",
        )
        negar(
            "INSERT em organizacao (linha unica)",
            "INSERT INTO public.organizacao (nome, capacidade_maxima_atendimento) SELECT 'x', 1 WHERE false",
        )
        negar(
            "UPDATE de singleton em organizacao",
            "UPDATE public.organizacao SET singleton = singleton WHERE false",
        )
        permitir(
            "UPDATE dos campos editaveis de organizacao",
            "UPDATE public.organizacao SET nome = nome, capacidade_maxima_atendimento = capacidade_maxima_atendimento, "
            "horario_funcionamento = horario_funcionamento WHERE false",
        )

        # Papeis sao lista fechada (docs/PERSONAS.md) — so migration altera
        negar("INSERT em papel", "INSERT INTO public.papel DEFAULT VALUES")
        negar("UPDATE em papel", "UPDATE public.papel SET codigo = codigo WHERE false")

        # DDL: a aplicacao nunca muda schema, nem o trigger de atualizado_em
        negar(
            "CREATE TABLE em public", "CREATE TABLE public.tabela_indevida (id int)"
        )
        negar(
            "ALTER TABLE em log_auditoria",
            "ALTER TABLE public.log_auditoria DISABLE TRIGGER ALL",
        )
        negar(
            "desligar trigger de atualizado_em",
            "ALTER TABLE public.usuario DISABLE TRIGGER tg_usuario_atualizado_em",
        )
        negar(
            "trocar a funcao do trigger",
            "CREATE OR REPLACE FUNCTION public.definir_atualizado_em() RETURNS trigger "
            "LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$",
        )
        negar("DROP TABLE usuario", "DROP TABLE public.usuario")
        # Vizinha de schema, nunca de dado: o financeiro mora no mesmo public.
        if conn.execute(text("SELECT to_regclass('public.lancamento') IS NOT NULL")).scalar():
            negar("ler lancamento (tabela do financeiro)", "SELECT 1 FROM public.lancamento LIMIT 1")
        negar("ler alembic_version", "SELECT * FROM public.alembic_version_pessoas")
        # Virar a dona das tabelas anularia tudo acima. O nome da dona muda por
        # ambiente (postgres no Supabase), entao vem do catalogo.
        dona = conn.execute(
            text(
                "SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'usuario'"
            )
        ).scalar()
        negar(f"SET ROLE para a dona das tabelas ({dona})", f'SET ROLE "{dona}"')

        # Auto-concessao: o Postgres emite WARNING e nao concede nada, entao o
        # que se confere e o efeito no catalogo, nao o erro.
        tenta(conn, "GRANT DELETE ON public.usuario TO pessoas_app")
        tenta(conn, "GRANT UPDATE, DELETE ON public.log_auditoria TO pessoas_app")
        tenta(conn, "GRANT UPDATE (criado_em) ON public.usuario TO pessoas_app")
        concedido = conn.execute(
            text(
                "SELECT has_table_privilege('public.usuario', 'DELETE') "
                "OR has_table_privilege('public.log_auditoria', 'UPDATE') "
                "OR has_table_privilege('public.log_auditoria', 'DELETE') "
                "OR has_column_privilege('public.usuario', 'criado_em', 'UPDATE')"
            )
        ).scalar()
        placar.marca(not concedido, "auto-GRANT nao concedeu nada")

        _confere_catalogo(placar, conn)
        _confere_role_de_backup(placar, conn)
        _confere_role_do_financeiro(placar, conn)
        tx.rollback()

    print(f"\n{'TODOS OK' if not placar.falhas else f'{placar.falhas} FALHA(S)'}")
    return 1 if placar.falhas else 0


if __name__ == "__main__":
    sys.exit(main())
