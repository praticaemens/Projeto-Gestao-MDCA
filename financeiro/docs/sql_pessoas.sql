-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE pessoas.alembic_version (
  version_num character varying NOT NULL,
  CONSTRAINT alembic_version_pkey PRIMARY KEY (version_num)
);
CREATE TABLE pessoas.eixo_atuacao (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  codigo character varying NOT NULL UNIQUE,
  nome character varying NOT NULL,
  CONSTRAINT eixo_atuacao_pkey PRIMARY KEY (id)
);
CREATE TABLE pessoas.organizacao (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  nome character varying NOT NULL,
  capacidade_maxima_atendimento integer NOT NULL CHECK (capacidade_maxima_atendimento > 0),
  horario_funcionamento character varying,
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT organizacao_pkey PRIMARY KEY (id)
);
CREATE TABLE pessoas.organizacao_eixo (
  organizacao_id bigint NOT NULL,
  eixo_atuacao_id bigint NOT NULL,
  CONSTRAINT organizacao_eixo_pkey PRIMARY KEY (organizacao_id, eixo_atuacao_id),
  CONSTRAINT fk_organizacao_eixo_organizacao_id_organizacao FOREIGN KEY (organizacao_id) REFERENCES pessoas.organizacao(id),
  CONSTRAINT fk_organizacao_eixo_eixo_atuacao_id_eixo_atuacao FOREIGN KEY (eixo_atuacao_id) REFERENCES pessoas.eixo_atuacao(id)
);
CREATE TABLE pessoas.papel (
  id smallint GENERATED ALWAYS AS IDENTITY NOT NULL,
  codigo character varying NOT NULL UNIQUE,
  descricao character varying NOT NULL,
  CONSTRAINT papel_pkey PRIMARY KEY (id)
);
CREATE TABLE pessoas.usuario (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  nome character varying NOT NULL,
  email character varying NOT NULL UNIQUE CHECK (email::text = lower(email::text) AND length(email::text) <= 254 AND email::text ~ '^[a-z0-9!#$%&''*+/=?^_`{|}~.-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'::text AND email::text !~ '^\.'::text AND email::text !~ '\.\.'::text AND email::text !~ '\.@'::text),
  senha_hash character varying NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT usuario_pkey PRIMARY KEY (id)
);
CREATE TABLE pessoas.usuario_papel (
  usuario_id bigint NOT NULL,
  papel_id smallint NOT NULL,
  concedido_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT usuario_papel_pkey PRIMARY KEY (usuario_id, papel_id),
  CONSTRAINT fk_usuario_papel_usuario_id_usuario FOREIGN KEY (usuario_id) REFERENCES pessoas.usuario(id),
  CONSTRAINT fk_usuario_papel_papel_id_papel FOREIGN KEY (papel_id) REFERENCES pessoas.papel(id)
);
CREATE TABLE pessoas.log_auditoria (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  usuario_id bigint,
  acao character varying NOT NULL,
  entidade character varying NOT NULL,
  entidade_id bigint NOT NULL,
  ocorrido_em timestamp with time zone NOT NULL DEFAULT now(),
  detalhes_json jsonb,
  CONSTRAINT log_auditoria_pkey PRIMARY KEY (id),
  CONSTRAINT fk_log_auditoria_usuario_id_usuario FOREIGN KEY (usuario_id) REFERENCES pessoas.usuario(id)
);
CREATE TABLE pessoas.limite_login (
  chave character varying NOT NULL,
  janela_inicio timestamp with time zone NOT NULL,
  contador integer NOT NULL DEFAULT 1,
  CONSTRAINT limite_login_pkey PRIMARY KEY (chave, janela_inicio)
);
CREATE TABLE pessoas.projeto (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  nome character varying NOT NULL,
  tipo character varying NOT NULL CHECK (tipo::text = ANY (ARRAY['edital_externo'::character varying, 'projeto_da_casa'::character varying, 'a_definir'::character varying]::text[])),
  eixo_atuacao_id bigint NOT NULL,
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT projeto_pkey PRIMARY KEY (id),
  CONSTRAINT fk_projeto_eixo_atuacao_id_eixo_atuacao FOREIGN KEY (eixo_atuacao_id) REFERENCES pessoas.eixo_atuacao(id)
);
CREATE TABLE pessoas.ciclo (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  projeto_id bigint NOT NULL,
  ano smallint NOT NULL CHECK (ano >= 2000 AND ano <= 2100),
  data_inicio date NOT NULL,
  data_fim date NOT NULL,
  vagas integer NOT NULL CHECK (vagas > 0),
  status character varying NOT NULL DEFAULT 'planejado'::character varying CHECK (status::text = ANY (ARRAY['planejado'::character varying, 'em_execucao'::character varying, 'encerrado'::character varying]::text[])),
  renovacao_de_ciclo_id bigint,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  atualizado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT ciclo_pkey PRIMARY KEY (id),
  CONSTRAINT fk_ciclo_projeto_id_projeto FOREIGN KEY (projeto_id) REFERENCES pessoas.projeto(id),
  CONSTRAINT fk_ciclo_renovacao_de_ciclo_id_ciclo FOREIGN KEY (renovacao_de_ciclo_id) REFERENCES pessoas.ciclo(id)
);
CREATE TABLE pessoas.dia_atividade (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  ciclo_id bigint NOT NULL,
  dia_semana smallint NOT NULL CHECK (dia_semana >= 1 AND dia_semana <= 7),
  hora_inicio time without time zone NOT NULL,
  hora_fim time without time zone NOT NULL,
  criado_em timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT dia_atividade_pkey PRIMARY KEY (id),
  CONSTRAINT fk_dia_atividade_ciclo_id_ciclo FOREIGN KEY (ciclo_id) REFERENCES pessoas.ciclo(id)
);
