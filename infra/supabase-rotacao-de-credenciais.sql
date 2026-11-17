-- Rotação de credenciais do módulo `pessoas` no Supabase.
--
-- Rodar no SQL Editor do projeto, com a role `postgres`. Diferente do
-- `supabase-provisionamento.sql` (que roda uma vez, na criação do ambiente),
-- este script é para quando uma credencial vaza ou expira — e pode rodar
-- quantas vezes for preciso.
--
-- ORDEM IMPORTA, e o passo 1 não está aqui: a senha da role `postgres` é
-- trocada no painel (Settings → Database → Reset database password), não por
-- SQL, e ela é COMPARTILHADA com o time do financeiro — avise antes, porque
-- as conexões deles param no mesmo instante. Ver docs/RUNBOOK_ROTACAO.md.
--
-- Gere cada senha com `openssl rand -hex 32` (hex não precisa de escape na
-- URL) e use um valor DIFERENTE por role. Depois de rodar, apague o snippet
-- do SQL Editor: o projeto é compartilhado, e o histórico de queries fica
-- visível para quem tem acesso ao painel.

-- ---------------------------------------------------------------------------
-- 1. Senhas das roles do módulo.
--    CREATE ... IF NOT EXISTS não serve aqui: as roles já existem, e o que se
--    quer é justamente trocar a senha delas. `ALTER ROLE` não falha se a role
--    não existir? Falha, sim — e é o comportamento desejado: se a role sumiu,
--    é sinal de que algo aconteceu com o ambiente, e o script para.
-- ---------------------------------------------------------------------------
ALTER ROLE pessoas_app    WITH PASSWORD '<NOVA_SENHA_APP>';
ALTER ROLE pessoas_backup WITH PASSWORD '<NOVA_SENHA_BACKUP>';

-- ---------------------------------------------------------------------------
-- 2. Reafirma os limites das roles. São idempotentes, e rodar de novo protege
--    contra o caso em que alguém com a credencial vazada afrouxou algo.
-- ---------------------------------------------------------------------------
ALTER ROLE pessoas_backup SET default_transaction_read_only = on;
ALTER ROLE pessoas_backup CONNECTION LIMIT 1;
ALTER ROLE pessoas_backup SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE pessoas_app    SET idle_in_transaction_session_timeout = '30s';

--    Atenção: NÃO acrescente aqui um `ALTER ROLE ... NOSUPERUSER NOBYPASSRLS`.
--    Parece a linha óbvia para "reafirmar que a role não tem poder", mas o
--    `postgres` do Supabase não é superusuário e o comando falha com
--    "permission denied to alter role" — abortando o script no meio, antes de
--    derrubar as sessões antigas. Testado. Quem confere esses atributos é a
--    consulta 4.1 no fim deste arquivo (e o inventário, no backend).

-- ---------------------------------------------------------------------------
-- 3. Derruba as sessões que ainda usam a senha antiga. Sem isto, uma conexão
--    já aberta com a credencial vazada continua valendo até cair sozinha.
--    Não afeta o schema `financeiro`: só mata sessões DESTAS duas roles.
-- ---------------------------------------------------------------------------
SELECT pg_terminate_backend(pid), usename, application_name
FROM pg_stat_activity
WHERE usename IN ('pessoas_app', 'pessoas_backup')
  AND pid <> pg_backend_pid();

-- ---------------------------------------------------------------------------
-- 4. Conferência. Rode e LEIA o resultado — é a parte que diz se a rotação
--    resolveu. O detalhamento completo sai de
--    `python -m scripts.inventario_seguranca`, no backend.
-- ---------------------------------------------------------------------------

-- 4.1 As duas roles existem, podem logar e não têm poder administrativo:
SELECT rolname, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb,
       rolbypassrls, rolconnlimit
FROM pg_roles
WHERE rolname IN ('pessoas_app', 'pessoas_backup');

-- 4.2 Ninguém foi adicionado como membro delas (um membro herda os
--     privilégios e é a forma discreta de manter acesso depois de um vazamento):
SELECT r.rolname AS papel, m.rolname AS membro
FROM pg_auth_members am
JOIN pg_roles r ON r.oid = am.roleid
JOIN pg_roles m ON m.oid = am.member
WHERE r.rolname IN ('pessoas_app', 'pessoas_backup');

-- 4.3 A Data API continua sem alcançar as tabelas (no `public`, USAGE no schema e normal;
--     o que protege e nenhum grant de tabela + RLS ligado) (as três primeiras colunas
--     têm que dar `false`, e a contagem, 0):
SELECT papel,
       CASE WHEN to_regrole(papel) IS NULL THEN NULL
            ELSE has_schema_privilege(papel, 'public', 'USAGE') END AS usa_o_schema
FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS papel;

SELECT count(*) AS grants_indevidos
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC');

-- 4.4 Nenhuma função SECURITY DEFINER no schema (é o jeito clássico de deixar
--     uma porta aberta que sobrevive à troca de senha). Esperado: 0 linhas.
SELECT n.nspname, p.proname, pg_get_userbyid(p.proowner) AS dono
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;

-- 4.5 Quem tem privilégio no `public` (pessoas e financeiro desde a migration 0008), por role. Esperado: só
--     `pessoas_app` (escrita limitada), `pessoas_backup` (só SELECT) e o dono.
SELECT grantee, privilege_type, count(*) AS tabelas
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
GROUP BY grantee, privilege_type
ORDER BY grantee, privilege_type;
