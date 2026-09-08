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
