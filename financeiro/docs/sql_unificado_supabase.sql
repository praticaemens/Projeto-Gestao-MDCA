-- ============================================================================
-- Sistema MDCA — Schema Unificado (Pessoas + Financeiro) para Supabase
-- PostgreSQL 17 | Sem redundância de tabelas
-- ============================================================================
-- Como executar:
--   Cole este script no SQL Editor do Supabase e clique em "Run".
--   Por padrão ele cria todas as tabelas no schema `public` (ou altere o
--   `SET search_path` abaixo se desejar outro nome de schema único).
--
-- Tabelas unificadas (evitando duplicação entre Pessoas e Financeiro):
--   • `usuario`, `papel`, `usuario_papel`: autenticação e RBAC único para os
--     dois módulos (`admin`, `coordenacao`, `educador`, `psicologo`,
--     `tesouraria`, `diretoria`).
--   • `log_auditoria`: trilha de auditoria única e imutável (trigger contra
--     UPDATE, DELETE e TRUNCATE) para ambos os módulos.
--   • `projeto`, `projeto_membro`, `ciclo`, `dia_atividade`: núcleo comum.
--   • `lancamento`: unifica entradas (doações, editais) e saídas (gastos).
--   • `comprovante`: unifica anexos/NFs de lançamentos e de itens de inventário.
-- ============================================================================

BEGIN;

SET search_path TO public;

-- ============================================================================
-- FUNÇÕES E TRIGGERS GERAIS (`atualizado_em` e `log_auditoria_imutavel`)
-- ============================================================================

CREATE OR REPLACE FUNCTION definir_atualizado_em() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW IS DISTINCT FROM OLD THEN
        NEW.atualizado_em := now();
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION log_auditoria_imutavel() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'log_auditoria e somente insercao (RN14 / US 20)';
END
$$;


-- ============================================================================
-- 1. NÚCLEO COMPARTILHADO: ORGANIZAÇÃO, IDENTIDADE, ACESSO E AUDITORIA
-- ============================================================================

CREATE TABLE IF NOT EXISTS eixo_atuacao (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    codigo VARCHAR(30) NOT NULL,
    nome VARCHAR(80) NOT NULL,
    CONSTRAINT eixo_atuacao_pkey PRIMARY KEY (id),
    CONSTRAINT uq_eixo_atuacao_codigo UNIQUE (codigo)
);

CREATE TABLE IF NOT EXISTS organizacao (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome VARCHAR(200) NOT NULL,
    capacidade_maxima_atendimento INTEGER NOT NULL,
    horario_funcionamento VARCHAR(200),
    singleton BOOLEAN DEFAULT true NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT organizacao_pkey PRIMARY KEY (id),
    CONSTRAINT uq_organizacao_singleton UNIQUE (singleton),
    CONSTRAINT ck_organizacao_singleton CHECK (singleton),
    CONSTRAINT ck_organizacao_capacidade_positiva CHECK (capacidade_maxima_atendimento > 0)
);

CREATE TABLE IF NOT EXISTS organizacao_eixo (
    organizacao_id BIGINT NOT NULL,
    eixo_atuacao_id BIGINT NOT NULL,
    CONSTRAINT organizacao_eixo_pkey PRIMARY KEY (organizacao_id, eixo_atuacao_id),
    CONSTRAINT fk_organizacao_eixo_organizacao
        FOREIGN KEY (organizacao_id) REFERENCES organizacao (id),
    CONSTRAINT fk_organizacao_eixo_eixo_atuacao
        FOREIGN KEY (eixo_atuacao_id) REFERENCES eixo_atuacao (id)
);

-- Unifica os papéis de Pessoas e Financeiro numa só tabela
CREATE TABLE IF NOT EXISTS papel (
    id SMALLINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    codigo VARCHAR(30) NOT NULL,
    descricao VARCHAR(200) NOT NULL,
    CONSTRAINT papel_pkey PRIMARY KEY (id),
    CONSTRAINT uq_papel_codigo UNIQUE (codigo)
);

CREATE TABLE IF NOT EXISTS usuario (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome VARCHAR(200) NOT NULL,
    email VARCHAR(320) NOT NULL,
    senha_hash VARCHAR(255) NOT NULL,
    ativo BOOLEAN DEFAULT true NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT usuario_pkey PRIMARY KEY (id),
    CONSTRAINT uq_usuario_email UNIQUE (email),
    CONSTRAINT ck_usuario_email_normalizado CHECK (
        email = lower(email)
        AND length(email) <= 254
        AND email ~ '^[a-z0-9!#$%&''*+/=?^_`{|}~.-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'
        AND email !~ '^\.' AND email !~ '\.\.' AND email !~ '\.@'
    )
);

-- Unifica `pessoas.usuario_papel` e `financeiro.acesso_usuario`
CREATE TABLE IF NOT EXISTS usuario_papel (
    usuario_id BIGINT NOT NULL,
    papel_id SMALLINT NOT NULL,
    concedido_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    concedido_por BIGINT,
    CONSTRAINT usuario_papel_pkey PRIMARY KEY (usuario_id, papel_id),
    CONSTRAINT fk_usuario_papel_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario (id),
    CONSTRAINT fk_usuario_papel_papel
        FOREIGN KEY (papel_id) REFERENCES papel (id),
    CONSTRAINT fk_usuario_papel_concedido_por
        FOREIGN KEY (concedido_por) REFERENCES usuario (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_usuario_papel_papel_id ON usuario_papel (papel_id);

CREATE TABLE IF NOT EXISTS limite_login (
    chave VARCHAR(80) NOT NULL,
    janela_inicio TIMESTAMPTZ NOT NULL,
    contador INTEGER DEFAULT 1 NOT NULL,
    CONSTRAINT limite_login_pkey PRIMARY KEY (chave, janela_inicio)
);

CREATE INDEX IF NOT EXISTS ix_limite_login_janela ON limite_login (janela_inicio);

-- Unifica `pessoas.log_auditoria` e `financeiro.log_auditoria`
CREATE TABLE IF NOT EXISTS log_auditoria (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    modulo VARCHAR(20) DEFAULT 'pessoas' NOT NULL,
    usuario_id BIGINT,
    acao VARCHAR(50) NOT NULL,
    entidade VARCHAR(50) NOT NULL,
    entidade_id BIGINT NOT NULL,
    ocorrido_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    antes JSONB,
    depois JSONB,
    detalhes_json JSONB,
    CONSTRAINT log_auditoria_pkey PRIMARY KEY (id),
    CONSTRAINT fk_log_auditoria_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario (id),
    CONSTRAINT ck_log_auditoria_modulo
        CHECK (modulo IN ('pessoas', 'financeiro'))
);

CREATE INDEX IF NOT EXISTS ix_log_auditoria_modulo_entidade
    ON log_auditoria (modulo, entidade, entidade_id);
CREATE INDEX IF NOT EXISTS ix_log_auditoria_entidade
    ON log_auditoria (entidade, entidade_id);
CREATE INDEX IF NOT EXISTS ix_log_auditoria_usuario_id
    ON log_auditoria (usuario_id);
CREATE INDEX IF NOT EXISTS ix_log_auditoria_ocorrido_em
    ON log_auditoria (ocorrido_em);

DROP TRIGGER IF EXISTS log_auditoria_imutavel ON log_auditoria;
CREATE TRIGGER log_auditoria_imutavel
    BEFORE UPDATE OR DELETE ON log_auditoria
    FOR EACH ROW EXECUTE FUNCTION log_auditoria_imutavel();

DROP TRIGGER IF EXISTS log_auditoria_sem_truncate ON log_auditoria;
CREATE TRIGGER log_auditoria_sem_truncate
    BEFORE TRUNCATE ON log_auditoria
    FOR EACH STATEMENT EXECUTE FUNCTION log_auditoria_imutavel();


-- ============================================================================
-- 2. NÚCLEO COMPARTILHADO: PROJETOS, CICLOS, DIAS DE ATIVIDADE E MEMBROS
-- ============================================================================

CREATE TABLE IF NOT EXISTS projeto (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome VARCHAR(200) NOT NULL,
    tipo VARCHAR(30) NOT NULL,
    eixo_atuacao_id BIGINT NOT NULL,
    responsavel_id BIGINT,
    descricao TEXT,
    ativo BOOLEAN DEFAULT true NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT projeto_pkey PRIMARY KEY (id),
    CONSTRAINT fk_projeto_eixo_atuacao
        FOREIGN KEY (eixo_atuacao_id) REFERENCES eixo_atuacao (id),
    CONSTRAINT fk_projeto_responsavel
        FOREIGN KEY (responsavel_id) REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT ck_projeto_tipo
        CHECK (tipo IN ('edital_externo', 'projeto_da_casa', 'a_definir'))
);

CREATE INDEX IF NOT EXISTS ix_projeto_eixo_atuacao_id ON projeto (eixo_atuacao_id);
CREATE INDEX IF NOT EXISTS ix_projeto_responsavel_id ON projeto (responsavel_id);

CREATE TABLE IF NOT EXISTS projeto_membro (
    projeto_id BIGINT NOT NULL,
    usuario_id BIGINT NOT NULL,
    papel VARCHAR(20) DEFAULT 'coordenador' NOT NULL,
    adicionado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    adicionado_por BIGINT,
    CONSTRAINT projeto_membro_pkey PRIMARY KEY (projeto_id, usuario_id),
    CONSTRAINT fk_projeto_membro_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id),
    CONSTRAINT fk_projeto_membro_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario (id),
    CONSTRAINT fk_projeto_membro_adicionado_por
        FOREIGN KEY (adicionado_por) REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT ck_projeto_membro_papel
        CHECK (papel IN ('coordenador', 'educador', 'membro', 'fiscal', 'leitura'))
);

CREATE INDEX IF NOT EXISTS ix_projeto_membro_usuario_id ON projeto_membro (usuario_id);

CREATE TABLE IF NOT EXISTS ciclo (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    projeto_id BIGINT NOT NULL,
    ano SMALLINT NOT NULL,
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    vagas INTEGER NOT NULL,
    status VARCHAR(20) DEFAULT 'planejado' NOT NULL,
    renovacao_de_ciclo_id BIGINT,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT ciclo_pkey PRIMARY KEY (id),
    CONSTRAINT fk_ciclo_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id),
    CONSTRAINT fk_ciclo_renovacao
        FOREIGN KEY (renovacao_de_ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT ck_ciclo_status
        CHECK (status IN ('planejado', 'em_execucao', 'encerrado')),
    CONSTRAINT ck_ciclo_vigencia
        CHECK (data_fim >= data_inicio),
    CONSTRAINT ck_ciclo_vagas
        CHECK (vagas > 0),
    CONSTRAINT ck_ciclo_ano
        CHECK (ano BETWEEN 2000 AND 2100),
    CONSTRAINT ck_ciclo_renovacao
        CHECK (renovacao_de_ciclo_id <> id)
);

CREATE INDEX IF NOT EXISTS ix_ciclo_projeto_id ON ciclo (projeto_id);
CREATE INDEX IF NOT EXISTS ix_ciclo_status ON ciclo (status);

CREATE TABLE IF NOT EXISTS dia_atividade (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    ciclo_id BIGINT NOT NULL,
    dia_semana SMALLINT NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fim TIME NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT dia_atividade_pkey PRIMARY KEY (id),
    CONSTRAINT fk_dia_atividade_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT uq_dia_atividade_ciclo_dia_hora
        UNIQUE (ciclo_id, dia_semana, hora_inicio),
    CONSTRAINT ck_dia_atividade_dia_semana
        CHECK (dia_semana BETWEEN 1 AND 7),
    CONSTRAINT ck_dia_atividade_horario
        CHECK (hora_fim > hora_inicio)
);

CREATE INDEX IF NOT EXISTS ix_dia_atividade_ciclo_id ON dia_atividade (ciclo_id);


-- ============================================================================
-- 3. MÓDULO PESSOAS: FAMÍLIAS, CRIANÇAS, FILA, MATRÍCULAS, FREQUÊNCIA E PSICOSSOCIAL
-- ============================================================================

CREATE TABLE IF NOT EXISTS familia (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome_referencia VARCHAR(200) NOT NULL,
    endereco TEXT,
    observacoes TEXT,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT familia_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS responsavel (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    familia_id BIGINT NOT NULL,
    nome VARCHAR(200) NOT NULL,
    parentesco VARCHAR(50) NOT NULL,
    telefone VARCHAR(30),
    email VARCHAR(320),
    documento VARCHAR(30),
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT responsavel_pkey PRIMARY KEY (id),
    CONSTRAINT fk_responsavel_familia
        FOREIGN KEY (familia_id) REFERENCES familia (id)
);

CREATE INDEX IF NOT EXISTS ix_responsavel_familia_id ON responsavel (familia_id);

CREATE TABLE IF NOT EXISTS crianca (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    familia_id BIGINT NOT NULL,
    nome VARCHAR(200) NOT NULL,
    data_nascimento DATE NOT NULL,
    situacao_aprovacao_externa VARCHAR(30) DEFAULT 'aprovado' NOT NULL,
    ativo BOOLEAN DEFAULT true NOT NULL,
    desativado_em TIMESTAMPTZ,
    motivo_desativacao TEXT,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT crianca_pkey PRIMARY KEY (id),
    CONSTRAINT fk_crianca_familia
        FOREIGN KEY (familia_id) REFERENCES familia (id),
    CONSTRAINT ck_crianca_situacao_aprovacao
        CHECK (situacao_aprovacao_externa IN ('aguardando_cras', 'aprovado', 'dispensado')),
    CONSTRAINT ck_crianca_desativacao_completa
        CHECK (ativo = true OR (desativado_em IS NOT NULL AND motivo_desativacao IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS ix_crianca_familia_id ON crianca (familia_id);
CREATE INDEX IF NOT EXISTS ix_crianca_ativo ON crianca (ativo);

CREATE TABLE IF NOT EXISTS consentimento (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    crianca_id BIGINT NOT NULL,
    responsavel_id BIGINT NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    assinado_em TIMESTAMPTZ NOT NULL,
    revogado_em TIMESTAMPTZ,
    arquivo_ref VARCHAR(500),
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT consentimento_pkey PRIMARY KEY (id),
    CONSTRAINT fk_consentimento_crianca
        FOREIGN KEY (crianca_id) REFERENCES crianca (id),
    CONSTRAINT fk_consentimento_responsavel
        FOREIGN KEY (responsavel_id) REFERENCES responsavel (id),
    CONSTRAINT ck_consentimento_tipo
        CHECK (tipo IN ('termo_lgpd', 'uso_imagem', 'participacao'))
);

CREATE INDEX IF NOT EXISTS ix_consentimento_crianca_id ON consentimento (crianca_id);
CREATE INDEX IF NOT EXISTS ix_consentimento_responsavel_id ON consentimento (responsavel_id);

CREATE TABLE IF NOT EXISTS fila_espera (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome VARCHAR(200) NOT NULL,
    contato_responsavel VARCHAR(200),
    projeto_interesse_id BIGINT,
    situacao_cras VARCHAR(50),
    status VARCHAR(30) DEFAULT 'aguardando' NOT NULL,
    entrou_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    observacao TEXT,
    CONSTRAINT fila_espera_pkey PRIMARY KEY (id),
    CONSTRAINT fk_fila_espera_projeto
        FOREIGN KEY (projeto_interesse_id) REFERENCES projeto (id),
    CONSTRAINT ck_fila_espera_status
        CHECK (status IN ('aguardando', 'convocado', 'matriculado', 'desistente'))
);

CREATE INDEX IF NOT EXISTS ix_fila_espera_projeto_id ON fila_espera (projeto_interesse_id);
CREATE INDEX IF NOT EXISTS ix_fila_espera_status ON fila_espera (status);

CREATE TABLE IF NOT EXISTS matricula (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    crianca_id BIGINT NOT NULL,
    ciclo_id BIGINT NOT NULL,
    data_entrada DATE NOT NULL,
    data_saida DATE,
    status VARCHAR(30) DEFAULT 'ativa' NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT matricula_pkey PRIMARY KEY (id),
    CONSTRAINT uq_matricula_crianca_ciclo UNIQUE (crianca_id, ciclo_id),
    CONSTRAINT fk_matricula_crianca
        FOREIGN KEY (crianca_id) REFERENCES crianca (id),
    CONSTRAINT fk_matricula_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT ck_matricula_status
        CHECK (status IN ('ativa', 'encerrada', 'transferida')),
    CONSTRAINT ck_matricula_datas
        CHECK (data_saida IS NULL OR data_saida >= data_entrada)
);

CREATE INDEX IF NOT EXISTS ix_matricula_crianca_id ON matricula (crianca_id);
CREATE INDEX IF NOT EXISTS ix_matricula_ciclo_id ON matricula (ciclo_id);

CREATE TABLE IF NOT EXISTS sessao (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    ciclo_id BIGINT NOT NULL,
    data DATE NOT NULL,
    observacao TEXT,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT sessao_pkey PRIMARY KEY (id),
    CONSTRAINT uq_sessao_ciclo_data UNIQUE (ciclo_id, data),
    CONSTRAINT fk_sessao_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id)
);

CREATE INDEX IF NOT EXISTS ix_sessao_ciclo_id ON sessao (ciclo_id);

CREATE TABLE IF NOT EXISTS presenca (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    sessao_id BIGINT NOT NULL,
    matricula_id BIGINT NOT NULL,
    status VARCHAR(25) NOT NULL,
    registrado_por_usuario_id BIGINT NOT NULL,
    registrado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT presenca_pkey PRIMARY KEY (id),
    CONSTRAINT uq_presenca_sessao_matricula UNIQUE (sessao_id, matricula_id),
    CONSTRAINT fk_presenca_sessao
        FOREIGN KEY (sessao_id) REFERENCES sessao (id),
    CONSTRAINT fk_presenca_matricula
        FOREIGN KEY (matricula_id) REFERENCES matricula (id),
    CONSTRAINT fk_presenca_registrado_por
        FOREIGN KEY (registrado_por_usuario_id) REFERENCES usuario (id),
    CONSTRAINT ck_presenca_status
        CHECK (status IN ('presente', 'falta', 'falta_justificada'))
);

CREATE INDEX IF NOT EXISTS ix_presenca_sessao_id ON presenca (sessao_id);
CREATE INDEX IF NOT EXISTS ix_presenca_matricula_id ON presenca (matricula_id);

CREATE TABLE IF NOT EXISTS atendimento_psicossocial (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    crianca_id BIGINT NOT NULL,
    profissional_usuario_id BIGINT NOT NULL,
    data_atendimento DATE NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT atendimento_psicossocial_pkey PRIMARY KEY (id),
    CONSTRAINT fk_atendimento_psicossocial_crianca
        FOREIGN KEY (crianca_id) REFERENCES crianca (id),
    CONSTRAINT fk_atendimento_psicossocial_profissional
        FOREIGN KEY (profissional_usuario_id) REFERENCES usuario (id)
);

CREATE INDEX IF NOT EXISTS ix_atendimento_psicossocial_crianca_id
    ON atendimento_psicossocial (crianca_id);
CREATE INDEX IF NOT EXISTS ix_atendimento_psicossocial_profissional_id
    ON atendimento_psicossocial (profissional_usuario_id);

-- Separada fisicamente de `atendimento_psicossocial` (RN08: confidencialidade)
CREATE TABLE IF NOT EXISTS atendimento_conteudo (
    atendimento_id BIGINT NOT NULL,
    conteudo TEXT NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT atendimento_conteudo_pkey PRIMARY KEY (atendimento_id),
    CONSTRAINT fk_atendimento_conteudo_atendimento
        FOREIGN KEY (atendimento_id) REFERENCES atendimento_psicossocial (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS entrega_beneficio (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    ciclo_id BIGINT NOT NULL,
    familia_id BIGINT,
    crianca_id BIGINT,
    tipo VARCHAR(80) NOT NULL,
    quantidade INTEGER DEFAULT 1 NOT NULL,
    entregue_em DATE NOT NULL,
    registrado_por_usuario_id BIGINT NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT entrega_beneficio_pkey PRIMARY KEY (id),
    CONSTRAINT fk_entrega_beneficio_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT fk_entrega_beneficio_familia
        FOREIGN KEY (familia_id) REFERENCES familia (id),
    CONSTRAINT fk_entrega_beneficio_crianca
        FOREIGN KEY (crianca_id) REFERENCES crianca (id),
    CONSTRAINT fk_entrega_beneficio_usuario
        FOREIGN KEY (registrado_por_usuario_id) REFERENCES usuario (id),
    CONSTRAINT ck_entrega_beneficio_quantidade
        CHECK (quantidade > 0),
    CONSTRAINT ck_entrega_beneficio_destinatario
        CHECK (num_nonnulls(familia_id, crianca_id) = 1)
);

CREATE INDEX IF NOT EXISTS ix_entrega_beneficio_ciclo_id ON entrega_beneficio (ciclo_id);
CREATE INDEX IF NOT EXISTS ix_entrega_beneficio_familia_id ON entrega_beneficio (familia_id);
CREATE INDEX IF NOT EXISTS ix_entrega_beneficio_crianca_id ON entrega_beneficio (crianca_id);


-- ============================================================================
-- 4. MÓDULO FINANCEIRO: CATEGORIAS, CONTAS, ORÇAMENTOS, LANÇAMENTOS E PATRIMÔNIO
-- ============================================================================

CREATE TABLE IF NOT EXISTS categoria (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    nome VARCHAR(80) NOT NULL,
    tipo VARCHAR(10) NOT NULL,
    ativa BOOLEAN DEFAULT true NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT categoria_pkey PRIMARY KEY (id),
    CONSTRAINT uq_categoria_id_tipo UNIQUE (id, tipo),
    CONSTRAINT ck_categoria_tipo CHECK (tipo IN ('entrada', 'saida', 'item'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_categoria_nome_sem_caixa
    ON categoria (lower(nome));

CREATE TABLE IF NOT EXISTS conta_financeira (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    projeto_id BIGINT,
    nome VARCHAR(120) NOT NULL,
    ativa BOOLEAN DEFAULT true NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT conta_financeira_pkey PRIMARY KEY (id),
    CONSTRAINT fk_conta_financeira_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id)
);

CREATE INDEX IF NOT EXISTS ix_conta_financeira_projeto_id
    ON conta_financeira (projeto_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_conta_financeira_projeto_nome
    ON conta_financeira (coalesce(projeto_id, 0), lower(nome));

CREATE TABLE IF NOT EXISTS orcamento (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    projeto_id BIGINT NOT NULL,
    ciclo_id BIGINT,
    conta_financeira_id BIGINT,
    exercicio SMALLINT NOT NULL,
    valor_previsto NUMERIC(14, 2) NOT NULL,
    alerta_percentual SMALLINT DEFAULT 80 NOT NULL,
    observacoes TEXT DEFAULT '' NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    criado_por BIGINT NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_por BIGINT NOT NULL,
    CONSTRAINT orcamento_pkey PRIMARY KEY (id),
    CONSTRAINT uq_orcamento_projeto_exercicio UNIQUE (projeto_id, exercicio),
    CONSTRAINT fk_orcamento_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id),
    CONSTRAINT fk_orcamento_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT fk_orcamento_conta_financeira
        FOREIGN KEY (conta_financeira_id) REFERENCES conta_financeira (id),
    CONSTRAINT fk_orcamento_criado_por
        FOREIGN KEY (criado_por) REFERENCES usuario (id),
    CONSTRAINT fk_orcamento_atualizado_por
        FOREIGN KEY (atualizado_por) REFERENCES usuario (id),
    CONSTRAINT ck_orcamento_exercicio CHECK (exercicio BETWEEN 2000 AND 2100),
    CONSTRAINT ck_orcamento_valor_previsto CHECK (valor_previsto >= 0),
    CONSTRAINT ck_orcamento_alerta_percentual CHECK (alerta_percentual BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS ix_orcamento_ciclo_id ON orcamento (ciclo_id);
CREATE INDEX IF NOT EXISTS ix_orcamento_conta_financeira_id ON orcamento (conta_financeira_id);

CREATE TABLE IF NOT EXISTS lancamento (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    tipo VARCHAR(10) NOT NULL,
    valor NUMERIC(14, 2) NOT NULL,
    data DATE NOT NULL,
    vencimento DATE,
    descricao VARCHAR(200) NOT NULL,
    categoria_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    projeto_id BIGINT,
    ciclo_id BIGINT,
    conta_financeira_id BIGINT NOT NULL,
    fonte_recurso VARCHAR(30) NOT NULL,
    forma_pagamento VARCHAR(30) NOT NULL,
    contato VARCHAR(200) DEFAULT '' NOT NULL,
    observacoes TEXT DEFAULT '' NOT NULL,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    criado_por BIGINT NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_por BIGINT NOT NULL,
    excluido_em TIMESTAMPTZ,
    excluido_por BIGINT,
    CONSTRAINT lancamento_pkey PRIMARY KEY (id),
    CONSTRAINT fk_lancamento_categoria_tipo
        FOREIGN KEY (categoria_id, tipo) REFERENCES categoria (id, tipo),
    CONSTRAINT fk_lancamento_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id),
    CONSTRAINT fk_lancamento_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT fk_lancamento_conta_financeira
        FOREIGN KEY (conta_financeira_id) REFERENCES conta_financeira (id),
    CONSTRAINT fk_lancamento_criado_por
        FOREIGN KEY (criado_por) REFERENCES usuario (id),
    CONSTRAINT fk_lancamento_atualizado_por
        FOREIGN KEY (atualizado_por) REFERENCES usuario (id),
    CONSTRAINT fk_lancamento_excluido_por
        FOREIGN KEY (excluido_por) REFERENCES usuario (id),
    CONSTRAINT ck_lancamento_tipo
        CHECK (tipo IN ('entrada', 'saida')),
    CONSTRAINT ck_lancamento_valor_positivo
        CHECK (valor > 0),
    CONSTRAINT ck_lancamento_status_do_tipo
        CHECK (
            (tipo = 'saida' AND status IN ('Pago', 'A pagar', 'Aguardando NF', 'Vencido'))
            OR (tipo = 'entrada' AND status IN ('Recebido', 'A receber', 'Vencido'))
        ),
    CONSTRAINT ck_lancamento_pendente_tem_vencimento
        CHECK (status NOT IN ('A pagar', 'A receber') OR vencimento IS NOT NULL),
    CONSTRAINT ck_lancamento_fonte_recurso
        CHECK (fonte_recurso IN ('Doações', 'Edital ou convênio', 'Recursos próprios', 'Outra fonte')),
    CONSTRAINT ck_lancamento_forma_pagamento
        CHECK (forma_pagamento IN ('PIX', 'Boleto', 'Transferência', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Cheque', 'Outra'))
);

CREATE INDEX IF NOT EXISTS ix_lancamento_data ON lancamento (data);
CREATE INDEX IF NOT EXISTS ix_lancamento_vencimento ON lancamento (vencimento);
CREATE INDEX IF NOT EXISTS ix_lancamento_categoria_id ON lancamento (categoria_id);
CREATE INDEX IF NOT EXISTS ix_lancamento_projeto_id ON lancamento (projeto_id);
CREATE INDEX IF NOT EXISTS ix_lancamento_ciclo_id ON lancamento (ciclo_id);
CREATE INDEX IF NOT EXISTS ix_lancamento_conta_financeira_id ON lancamento (conta_financeira_id);

CREATE TABLE IF NOT EXISTS item (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    tipo VARCHAR(15) NOT NULL,
    nome VARCHAR(200) NOT NULL,
    descricao TEXT DEFAULT '' NOT NULL,
    categoria_id BIGINT NOT NULL,
    projeto_id BIGINT,
    ciclo_id BIGINT,
    lancamento_id BIGINT,
    quantidade INTEGER DEFAULT 1 NOT NULL,
    valor_unitario NUMERIC(14, 2) DEFAULT 0 NOT NULL,
    data_aquisicao DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'em_estoque' NOT NULL,
    numero_patrimonio VARCHAR(30),
    localizacao VARCHAR(150),
    responsavel_id BIGINT,
    valor_residual NUMERIC(14, 2),
    taxa_depreciacao_anual NUMERIC(5, 2),
    vida_util_meses SMALLINT,
    data_baixa DATE,
    tipo_baixa VARCHAR(20),
    motivo_baixa TEXT,
    baixado_por BIGINT,
    criado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    criado_por BIGINT NOT NULL,
    atualizado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    atualizado_por BIGINT NOT NULL,
    CONSTRAINT item_pkey PRIMARY KEY (id),
    CONSTRAINT uq_item_numero_patrimonio UNIQUE (numero_patrimonio),
    CONSTRAINT fk_item_categoria
        FOREIGN KEY (categoria_id) REFERENCES categoria (id),
    CONSTRAINT fk_item_projeto
        FOREIGN KEY (projeto_id) REFERENCES projeto (id),
    CONSTRAINT fk_item_ciclo
        FOREIGN KEY (ciclo_id) REFERENCES ciclo (id),
    CONSTRAINT fk_item_lancamento
        FOREIGN KEY (lancamento_id) REFERENCES lancamento (id) ON DELETE SET NULL,
    CONSTRAINT fk_item_responsavel
        FOREIGN KEY (responsavel_id) REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT fk_item_baixado_por
        FOREIGN KEY (baixado_por) REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT fk_item_criado_por
        FOREIGN KEY (criado_por) REFERENCES usuario (id),
    CONSTRAINT fk_item_atualizado_por
        FOREIGN KEY (atualizado_por) REFERENCES usuario (id),
    CONSTRAINT ck_item_tipo CHECK (tipo IN ('consumo', 'permanente')),
    CONSTRAINT ck_item_quantidade_positiva CHECK (quantidade > 0),
    CONSTRAINT ck_item_valor_unitario_nao_negativo CHECK (valor_unitario >= 0),
    CONSTRAINT ck_item_status CHECK (status IN ('em_estoque', 'em_uso', 'em_manutencao', 'baixado', 'extraviado')),
    CONSTRAINT ck_item_permanente_patrimonio
        CHECK (tipo <> 'permanente' OR numero_patrimonio IS NOT NULL),
    CONSTRAINT ck_item_depreciacao_faixa
        CHECK (taxa_depreciacao_anual IS NULL OR (taxa_depreciacao_anual >= 0 AND taxa_depreciacao_anual <= 100)),
    CONSTRAINT ck_item_valor_residual_nao_negativo
        CHECK (valor_residual IS NULL OR valor_residual >= 0),
    CONSTRAINT ck_item_tipo_baixa
        CHECK (tipo_baixa IS NULL OR tipo_baixa IN ('descartado', 'doado', 'perdido', 'quebrado', 'outro')),
    CONSTRAINT ck_item_baixa_completa
        CHECK (status <> 'baixado' OR (data_baixa IS NOT NULL AND tipo_baixa IS NOT NULL AND motivo_baixa IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS ix_item_categoria_id ON item (categoria_id);
CREATE INDEX IF NOT EXISTS ix_item_projeto_id ON item (projeto_id);
CREATE INDEX IF NOT EXISTS ix_item_ciclo_id ON item (ciclo_id);
CREATE INDEX IF NOT EXISTS ix_item_lancamento_id ON item (lancamento_id);
CREATE INDEX IF NOT EXISTS ix_item_tipo ON item (tipo);
CREATE INDEX IF NOT EXISTS ix_item_status ON item (status);

-- Unifica comprovantes/NFs de `lancamento` (US 1) e de `item` (US 10)
CREATE TABLE IF NOT EXISTS comprovante (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    lancamento_id BIGINT,
    item_id BIGINT,
    nome VARCHAR(255) NOT NULL,
    tipo_mime VARCHAR(50) NOT NULL,
    tamanho INTEGER NOT NULL,
    conteudo BYTEA,
    storage_key VARCHAR(500),
    enviado_em TIMESTAMPTZ DEFAULT now() NOT NULL,
    enviado_por BIGINT NOT NULL,
    CONSTRAINT comprovante_pkey PRIMARY KEY (id),
    CONSTRAINT uq_comprovante_lancamento UNIQUE (lancamento_id),
    CONSTRAINT uq_comprovante_item UNIQUE (item_id),
    CONSTRAINT fk_comprovante_lancamento
        FOREIGN KEY (lancamento_id) REFERENCES lancamento (id) ON DELETE CASCADE,
    CONSTRAINT fk_comprovante_item
        FOREIGN KEY (item_id) REFERENCES item (id) ON DELETE CASCADE,
    CONSTRAINT fk_comprovante_enviado_por
        FOREIGN KEY (enviado_por) REFERENCES usuario (id),
    CONSTRAINT ck_comprovante_alvo_unico
        CHECK (num_nonnulls(lancamento_id, item_id) = 1),
    CONSTRAINT ck_comprovante_armazenamento
        CHECK (num_nonnulls(conteudo, storage_key) >= 1),
    CONSTRAINT ck_comprovante_tamanho
        CHECK (tamanho > 0 AND tamanho <= 10485760),
    CONSTRAINT ck_comprovante_tipo_mime
        CHECK (tipo_mime IN ('application/pdf', 'image/jpeg', 'image/png'))
);


-- ============================================================================
-- 5. TRIGGERS DE `atualizado_em` AUTOMÁTICO
-- ============================================================================

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'organizacao', 'usuario', 'projeto', 'ciclo',
        'familia', 'responsavel', 'crianca', 'matricula', 'atendimento_conteudo',
        'categoria', 'conta_financeira', 'orcamento', 'lancamento', 'item'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS tg_%I_atualizado_em ON %I', t, t);
        EXECUTE format(
            'CREATE TRIGGER tg_%I_atualizado_em BEFORE UPDATE ON %I '
            'FOR EACH ROW EXECUTE FUNCTION definir_atualizado_em()',
            t, t
        );
    END LOOP;
END
$$;


-- ============================================================================
-- 6. SEEDS INICIAIS (Eixos, Organização, Papéis Unificados e Categorias)
-- ============================================================================

INSERT INTO eixo_atuacao (codigo, nome) VALUES
    ('educacao', 'Educação'),
    ('nutricao', 'Nutrição'),
    ('apoio_psicossocial', 'Apoio Psicossocial')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO organizacao (nome, capacidade_maxima_atendimento, singleton)
VALUES ('MDCA — Movimento pelos Direitos da Criança e do Adolescente', 150, true)
ON CONFLICT (singleton) DO NOTHING;

INSERT INTO papel (codigo, descricao) VALUES
    ('admin', 'Administrador(a) do sistema'),
    ('coordenacao', 'Coordenação'),
    ('educador', 'Educador(a)/Professor(a)'),
    ('psicologo', 'Psicólogo(a)/Equipe psicossocial'),
    ('tesouraria', 'Tesouraria / Financeiro'),
    ('diretoria', 'Diretoria')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO categoria (nome, tipo) VALUES
    ('Material didático', 'saida'),
    ('Logística', 'saida'),
    ('Atividades', 'saida'),
    ('Manutenção', 'saida'),
    ('Serviços', 'saida'),
    ('Doação PJ', 'entrada'),
    ('Doação PF', 'entrada'),
    ('Eventos', 'entrada'),
    ('Editais e convênios', 'entrada'),
    ('Outras entradas', 'entrada'),
    ('Equipamentos e Informática', 'item'),
    ('Mobiliário', 'item'),
    ('Material Pedagógico e Consumo', 'item')
ON CONFLICT ((lower(nome))) DO NOTHING;

COMMIT;
