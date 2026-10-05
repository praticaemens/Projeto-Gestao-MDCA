#!/usr/bin/env bash
# Teste de restauracao de um backup do schema `pessoas` (pessoas/docs/BACKUP.md).
#
# Roda na maquina de um guardiao da chave privada — NUNCA no CI: o CI so tem
# as chaves publicas, e e isso que impede um vazamento das credenciais do
# GitHub de virar vazamento de dado de crianca.
#
# Uso: testa_restauracao_pessoas.sh <arquivo.dump.age> <chave-age> <URL libpq de banco LOCAL vazio>
set -euo pipefail
umask 077

[[ $# -eq 3 ]] || { echo "uso: $0 <arquivo.dump.age> <chave-age> <url-local>" >&2; exit 2; }
arquivo="$1"; chave="$2"; destino="$3"

case "$destino" in
  *host=*|*hostaddr=*|*service=*|*,*) echo "recusado: URL com host=/hostaddr=/service= ou multi-host" >&2; exit 2 ;;
esac

# Quem diz se o banco e local e o proprio servidor, nao o texto da URL.
leitura=$(psql "$destino" -Atc "SELECT
  coalesce(inet_server_addr() IS NULL OR inet_server_addr() <<= inet '127.0.0.0/8'
           OR inet_server_addr() = inet '::1', false),
  to_regnamespace('pessoas') IS NOT NULL,
  current_database()") || { echo "recusado: nao consegui conectar no destino" >&2; exit 2; }
IFS='|' read -r local_ tem_schema banco <<<"$leitura"
[[ "$local_" == "t" ]] || { echo "recusado: o destino ($banco) nao esta em loopback" >&2; exit 2; }
[[ "$tem_schema" == "f" ]] || { echo "recusado: o destino ja tem schema pessoas — use um banco vazio" >&2; exit 2; }

# --no-owner/--no-acl: as roles de producao nao existem no banco de teste.
age --decrypt --identity "$chave" "$arquivo" \
  | pg_restore --dbname="$destino" --no-owner --no-acl --exit-on-error

psql "$destino" -At -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'migration aplicada: ' || version_num FROM pessoas.alembic_version;
SELECT 'papeis: ' || count(*) FROM pessoas.papel;
SELECT 'usuarios: ' || count(*) FROM pessoas.usuario;
-- projeto/ciclo/dia_atividade (spec 002, migration 0006): faltavam aqui —
-- o script foi escrito antes delas existirem e nunca foi atualizado. Sem
-- isso, uma restauracao que perdesse essas tres tabelas ainda dizia "ok"
-- (achado no teste de restauracao de 2026-10-05, docs/BACKUP.md).
SELECT 'projetos: ' || count(*) FROM pessoas.projeto;
SELECT 'ciclos: ' || count(*) FROM pessoas.ciclo;
SELECT 'dias de atividade: ' || count(*) FROM pessoas.dia_atividade;
SELECT 'registros de auditoria: ' || count(*) FROM pessoas.log_auditoria;
SELECT 'ultimo registro de auditoria: ' || coalesce(max(ocorrido_em)::text, '(nenhum)') FROM pessoas.log_auditoria;
SELECT 'triggers de atualizado_em: ' || count(*) FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'pessoas' AND NOT t.tgisinternal;
SQL

# So aqui: antes, um erro na conferencia acima passava e o script dizia "ok".
echo "restauracao ok (conferencia acima sem erro)"
