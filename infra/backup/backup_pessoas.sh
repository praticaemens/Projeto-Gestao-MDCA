#!/usr/bin/env bash
# Backup diario do schema `pessoas` — plano B (pessoas/docs/BACKUP.md).
#
# O dump e cifrado com age ANTES de tocar o disco: nenhum arquivo em texto
# claro com dado de crianca existe, nem temporariamente. So as chaves PUBLICAS
# dos guardioes ficam no repositorio; a privada, que decifra, nunca entra no CI.
#
# Variaveis obrigatorias:
#   PESSOAS_BACKUP_DATABASE_URL  URL libpq (postgresql://...) da role
#                                pessoas_backup, SEM senha
#   PGPASSWORD                   senha da role (nao entra na URL: linha de
#                                comando aparece em `ps`, e erro de parse do
#                                libpq ecoa pedaco da senha no log)
# Destino — uma das duas:
#   PESSOAS_BACKUP_DESTINO_LOCAL  diretorio local (usado nos testes)
#   R2_BUCKET + R2_ENDPOINT_URL + AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY
# Opcional:
#   PESSOAS_BACKUP_DESTINATARIOS  arquivo de chaves age (padrao: ao lado deste script)
set -euo pipefail
umask 077

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
destinatarios="${PESSOAS_BACKUP_DESTINATARIOS:-$aqui/destinatarios-age.txt}"

falha() { echo "backup_pessoas: $*" >&2; exit 2; }

url="${PESSOAS_BACKUP_DATABASE_URL:-}"
[[ -n "$url" ]] || falha "PESSOAS_BACKUP_DATABASE_URL nao definida"
[[ -n "${PGPASSWORD:-}" ]] || falha "PGPASSWORD nao definida"
[[ -r "$destinatarios" ]] || falha "arquivo de chaves age nao encontrado: $destinatarios"
grep -qE '^age1[a-z0-9]+$' "$destinatarios" || falha \
  "nenhuma chave publica age em $destinatarios — ver pessoas/docs/BACKUP.md"

case "$url" in
  postgresql://*|postgres://*) ;;
  *) falha "a URL precisa ser libpq (postgresql://), nao a do SQLAlchemy (postgresql+psycopg://)" ;;
esac
# host=/hostaddr=/service= e multi-host mandam a conexao para outro lugar sem
# mudar o que se le na URL.
case "$url" in
  *host=*|*hostaddr=*|*service=*|*,*) falha "URL com host=/hostaddr=/service= ou multi-host nao e aceita" ;;
  *://*:*@*|*password=*|*passfile=*) falha "a senha nao vai na URL (aparece em ps e em erro de parse): use PGPASSWORD" ;;
  # sslmode na URL e ilusao de controle: aparece duas vezes, vale o ultimo, e
  # pode vir escondido dentro de outro parametro. Quem decide aqui e o script.
  *sslmode=*) falha "nao ponha sslmode na URL: o script exige TLS por PGSSLMODE" ;;
esac
# Vale para psql e pg_dump abaixo. Parametro na URL venceria a variavel — por
# isso sslmode na URL e recusado acima.
# Quem chama nao pode REBAIXAR o TLS: com PGSSLMODE=disable herdado do
# ambiente, o dump inteiro saia em claro e o unico rastro era um aviso que
# parecia normal (achado em revisao adversarial). A unica excecao e explicita
# e so vale contra banco local — conferido depois, com o servidor respondendo.
if [[ -n "${PESSOAS_BACKUP_SEM_TLS_LOCAL:-}" ]]; then
  export PGSSLMODE="${PGSSLMODE:-prefer}"
else
  case "${PGSSLMODE:-require}" in
    require|verify-ca|verify-full) ;;
    *) falha "PGSSLMODE=${PGSSLMODE} rebaixa o TLS; use require, verify-ca ou verify-full" ;;
  esac
  export PGSSLMODE="${PGSSLMODE:-require}"
fi
for programa in pg_dump psql age; do
  command -v "$programa" >/dev/null || falha "programa ausente: $programa"
done

# Quem responde se a conexao esta cifrada e onde o servidor esta e o proprio
# servidor. Checar isso por texto da URL e ilusao: `sslmode` aparece duas
# vezes, dentro da senha, etc.
leitura=$(psql "$url" -Atc "SELECT
  coalesce((SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()), false),
  coalesce(inet_server_addr() <<= inet '127.0.0.0/8' OR inet_server_addr() = inet '::1', true),
  current_user") || falha "nao consegui conectar para conferir a conexao"
IFS='|' read -r tls local_ usuario <<<"$leitura"
[[ "$usuario" == "pessoas_backup" ]] || falha "conectou como '$usuario'; o backup roda com pessoas_backup"
# O TLS de verdade e imposto pelo PGSSLMODE acima. Esta leitura e informativa:
# atras do Session pooler do Supabase, `pg_stat_ssl` descreve a conexao
# pooler->Postgres, nao cliente->pooler, entao `f` aqui nao significa que o
# backup viajou em claro. Nao transformar isto em recusa sem antes conferir o
# comportamento real atras do pooler (docs/BACKUP.md).
if [[ -n "${PESSOAS_BACKUP_SEM_TLS_LOCAL:-}" && "$local_" != "t" ]]; then
  falha "PESSOAS_BACKUP_SEM_TLS_LOCAL so vale para banco local, e o servidor nao esta em loopback"
fi
if [[ "$tls" != "t" && "$local_" != "t" ]]; then
  echo "backup_pessoas: aviso — o servidor respondeu ssl=f (esperado atras do pooler; TLS exigido por PGSSLMODE=$PGSSLMODE)" >&2
fi

carimbo="$(date -u +%Y-%m-%dT%H%M%SZ)"
nome="pessoas-${carimbo}.dump.age"
temporario="$(mktemp -d)"
trap 'rm -rf "$temporario"' EXIT

# --format=custom: restauracao seletiva, sem depender de ordem de script.
# --lock-wait-timeout: se uma migration estiver segurando lock, falhar em 1
# minuto e melhor do que pendurar o job (e a fila de locks atras dele).
# Donos e ACLs vao no dump; quem restaura decide se aplica (docs/BACKUP.md).
#
# Desde a migration 0008 pessoas mora no `public`, ao lado do financeiro. O
# dump e do `public` MENOS o que esta role nao pode ler: as tabelas do
# financeiro, inclusive as que ele criar no futuro, saem sozinhas. Lista de
# tabelas (`--table`) nao serve: deixaria de fora as funcoes dos gatilhos e a
# restauracao quebraria. `--enable-row-security`: na `log_auditoria`, que e
# das duas trilhas, a politica entrega so `modulo = 'pessoas'`.
excluir="$(psql "$url" -Atc "SELECT string_agg('--exclude-table=public.' || quote_ident(relname), ' ')
  FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm', 'S')
    AND NOT has_table_privilege(oid, 'SELECT')")" || falha "nao consegui listar as tabelas do public"
# shellcheck disable=SC2086 # $excluir e uma lista de opcoes: sem aspas de proposito
pg_dump --dbname="$url" --schema=public $excluir --enable-row-security --format=custom --no-password \
  --lock-wait-timeout=60s \
  | age --encrypt --recipients-file "$destinatarios" --output "$temporario/$nome"

tamanho="$(stat -c %s "$temporario/$nome")"
(( tamanho > 1024 )) || falha "arquivo cifrado suspeito de tao pequeno (${tamanho} bytes)"
# Impresso no log do job para dar um canal independente do bucket: quem tiver
# o token do R2 consegue POR um arquivo forjado la, mas nao mudar este log.
soma="$(sha256sum "$temporario/$nome" | cut -d' ' -f1)"

if [[ -n "${PESSOAS_BACKUP_DESTINO_LOCAL:-}" ]]; then
  mkdir -p "$PESSOAS_BACKUP_DESTINO_LOCAL"
  cp "$temporario/$nome" "$PESSOAS_BACKUP_DESTINO_LOCAL/$nome"
  echo "backup ok: $PESSOAS_BACKUP_DESTINO_LOCAL/$nome (${tamanho} bytes) sha256=${soma}"
  exit 0
fi

: "${R2_BUCKET:?}" "${R2_ENDPOINT_URL:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
command -v aws >/dev/null || falha "programa ausente: aws"
# R2 nao implementa os checksums que o AWS CLI passou a enviar por padrao.
export AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
enviar() {
  aws s3 cp "$temporario/$nome" "s3://${R2_BUCKET}/$1/${nome}" \
    --endpoint-url "$R2_ENDPOINT_URL" --only-show-errors
  echo "backup ok: $1/${nome} (${tamanho} bytes) sha256=${soma}"
}
enviar "pessoas/diario"
# Copia mensal num prefixo de retencao longa: a regra de expiracao do diario
# apagaria os ultimos backups bons cerca de um mes depois de o backup parar.
if [[ "$(date -u +%d)" == "01" ]]; then
  enviar "pessoas/mensal"
fi
