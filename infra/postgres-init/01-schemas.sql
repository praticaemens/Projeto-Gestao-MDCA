-- Roda uma vez, na primeira criação do volume do Postgres local (docker-entrypoint-initdb.d).
-- Um schema por módulo, dono único por schema: pessoas nunca cria tabela em financeiro, e vice-versa.
CREATE SCHEMA IF NOT EXISTS pessoas;
CREATE SCHEMA IF NOT EXISTS financeiro;

-- Role de runtime do backend de pessoas (DATABASE_URL local, PADROES_TECNICOS.md
-- seção "Role de banco"). Senha fixa aceitável aqui: banco só tem dado
-- fictício e nunca sai da máquina local. Em Supabase/staging/produção esta
-- role é criada manualmente, com senha real, nunca em arquivo versionado —
-- ver specs/001-cadastro-usuario-acesso/tarefas.md, Fase -1.
--
-- Deliberadamente SEM CREATE no schema: pessoas_app só lê/escreve linha,
-- nunca cria/altera tabela — migration roda como o superusuário local
-- (POSTGRES_USER do docker-compose), nunca como pessoas_app. É a mesma
-- separação de privilégio do Supabase (DATABASE_URL vs. DATABASE_URL_MIGRATIONS),
-- reproduzida aqui para que testar localmente valide o modelo de permissão
-- de verdade, não só o schema das tabelas.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'pessoas_app') THEN
        CREATE ROLE pessoas_app WITH LOGIN PASSWORD 'pessoas_app_dev';
    END IF;
END
$$;
GRANT USAGE ON SCHEMA pessoas TO pessoas_app;

-- Role de backup do módulo pessoas (pessoas/docs/BACKUP.md): só leitura.
-- Pré-requisito da migration 0005, que concede o SELECT.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'pessoas_backup') THEN
        CREATE ROLE pessoas_backup WITH LOGIN PASSWORD 'pessoas_backup_dev';
    END IF;
END
$$;
ALTER ROLE pessoas_backup SET default_transaction_read_only = on;
ALTER ROLE pessoas_backup CONNECTION LIMIT 1;
ALTER ROLE pessoas_backup SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE pessoas_app SET idle_in_transaction_session_timeout = '30s';

-- Role de runtime do módulo financeiro. Criada aqui (e não só no Supabase)
-- porque a migration 0007 do módulo pessoas concede leitura a ela — e uma
-- migration que falha por role inexistente para o `alembic upgrade head` do
-- banco local e do CI. Senha fixa, mesmo critério das outras: banco local,
-- dado fictício, nunca sai da máquina.
--
-- O módulo financeiro cria as próprias tabelas no schema `financeiro`; aqui
-- só existe a role, para o GRANT da 0007 ter a quem conceder.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'financeiro_app') THEN
        CREATE ROLE financeiro_app WITH LOGIN PASSWORD 'financeiro_app_dev';
    END IF;
END
$$;
GRANT USAGE ON SCHEMA financeiro TO financeiro_app;
ALTER ROLE financeiro_app SET idle_in_transaction_session_timeout = '30s';

-- Marca de banco descartável. A suíte de testes (pessoas/backend/tests/conftest.py)
-- se recusa a rodar — e portanto a dar TRUNCATE — em banco sem esta marca.
-- Estar em localhost não basta: o teste de restauração de backup manda restaurar
-- um dump com dado real num Postgres local (pessoas/docs/BACKUP.md).
DO $$
BEGIN
    EXECUTE format(
        'COMMENT ON DATABASE %I IS %L',
        current_database(),
        'descartavel: banco local de desenvolvimento e teste — a suíte apaga usuários e auditoria'
    );
END
$$;
