-- Provisionamento de um ambiente Supabase (staging/produção) para o módulo
-- `pessoas`. Rodar UMA VEZ, no SQL Editor do projeto, com a role admin,
-- ANTES do primeiro `alembic upgrade head`.
--
-- Equivalente ao que infra/postgres-init/01-schemas.sql faz automaticamente
-- no Postgres local do docker-compose. Aqui é manual porque a senha da role
-- é um segredo real e nunca pode entrar em arquivo versionado.
--
-- Este arquivo existe por um achado de revisão adversarial: o provisionamento
-- do ambiente Supabase foi feito por um script ad-hoc, não versionado, que
-- rodava `DROP ROLE IF EXISTS pessoas_app` antes do `CREATE ROLE`. Se aquele
-- script fosse executado uma segunda vez com o sistema em uso, o `DROP ROLE`
-- falharia (a role tem privilégios em ~9 tabelas) — e a "solução" que se acha
-- pesquisando o erro é `DROP OWNED BY pessoas_app`, que apaga todos os GRANTs
-- e as entradas de ALTER DEFAULT PRIVILEGES. O resultado seria downtime total
-- (`permission denied for schema pessoas` em toda requisição) com recuperação
-- não óbvia, porque os GRANTs vivem dentro de migrations já aplicadas, que a
-- constituição §3 proíbe editar e cujo replay dropa todas as tabelas.
--
-- Por isso este script é idempotente e NUNCA dropa nada.

-- 1. Schemas. Um por módulo, dono único por schema.
CREATE SCHEMA IF NOT EXISTS pessoas;
CREATE SCHEMA IF NOT EXISTS financeiro;

-- 2. Role de runtime da aplicação.
--    Deliberadamente SEM CREATE no schema: pessoas_app só lê/escreve linha,
--    nunca cria/altera tabela. As migrations rodam com a role admin do
--    projeto (DATABASE_URL_MIGRATIONS), que é dona das tabelas — é essa
--    separação que faz os REVOKE de RN01/RN14 serem inreversíveis pela
--    própria aplicação (verificado: pessoas_app não consegue se
--    auto-conceder privilégio, porque não é dona e não tem GRANT OPTION).
--
--    Troque <SENHA> por uma senha forte gerada aleatoriamente, guarde-a só
--    no gerenciador de segredos / no .env local, e NÃO deixe este arquivo
--    com a senha preenchida.
--
--    Gere com `openssl rand -hex 32` (hex não precisa de escape na URL) e
--    use um valor EXCLUSIVO desta role — nunca reaproveite a senha do
--    postgres nem o JWT_SECRET (ver PADROES_TECNICOS.md seção 6).
--    Depois de rodar, apague do SQL Editor o snippet/histórico com a senha:
--    o projeto é compartilhado com o time do financeiro.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'pessoas_app') THEN
        CREATE ROLE pessoas_app WITH LOGIN PASSWORD '<SENHA>';
    END IF;
END
$$;

GRANT USAGE ON SCHEMA pessoas TO pessoas_app;

-- 3. Conferência da postura da Data API do Supabase (ver PADROES_TECNICOS.md,
--    "Data API do Supabase"). As três devem dar `false`/vazio — se alguma der
--    diferente, o dado de criança está alcançável pela chave pública.
--    SELECT has_schema_privilege('anon','pessoas','USAGE');
--    SELECT has_schema_privilege('authenticated','pessoas','USAGE');
--    SELECT * FROM information_schema.role_table_grants
--     WHERE table_schema='pessoas' AND grantee IN ('anon','authenticated','PUBLIC');
