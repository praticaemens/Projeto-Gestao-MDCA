#!/usr/bin/env bash
# Postgres 17 local e descartável, SEM docker e SEM sudo.
#
# O caminho normal para subir o banco local é o `docker compose up -d` da raiz
# (ver README). Este script existe para quem não tem Docker na máquina (caso
# comum no WSL da faculdade) e para o CI, e sobe um cluster equivalente:
#
#   dono           -> roda as migrations; NÃO é superusuário, como o `postgres`
#                     do Supabase (é isso que faz o teste de privilégio valer)
#   pessoas_app    -> runtime da aplicação
#   pessoas_backup -> somente leitura, para o pg_dump (docs/BACKUP.md)
#
# O banco nasce marcado como descartável: a suíte de testes se recusa a rodar
# (e a apagar dados) em banco sem essa marca.
#
# Uso:
#   infra/postgres-local-sem-docker.sh          # sobe/recria e imprime o env
#   eval "$(infra/postgres-local-sem-docker.sh --somente-env)"
#
# Variáveis: MDCA_PG_DIR (padrão ~/.cache/mdca-postgres-local), MDCA_PG_PORTA
# (padrão 54329). Recriar apaga TUDO que estiver no cluster — é descartável.
set -euo pipefail

DIRETORIO="${MDCA_PG_DIR:-$HOME/.cache/mdca-postgres-local}"
PORTA="${MDCA_PG_PORTA:-54329}"
VERSAO="17.10.0"
PYTHON="${MDCA_PYTHON:-$(dirname "$0")/../pessoas/backend/.venv/bin/python}"

imprimir_env() {
  cat <<EOT
export ENVIRONMENT=local
export DATABASE_URL=postgresql+psycopg://pessoas_app:pessoas_app_dev@127.0.0.1:${PORTA}/mdca
export DATABASE_URL_MIGRATIONS=postgresql+psycopg://dono:dono_dev@127.0.0.1:${PORTA}/mdca
export JWT_SECRET=segredo-so-de-teste-local-nao-usar-em-lugar-nenhum-0123456789
export PATH="${DIRETORIO}/bin:\$PATH"
export LD_LIBRARY_PATH="${DIRETORIO}/lib-extra"
# Superusuário local, para criar banco de rascunho e inspecionar o catálogo.
export URL_LOCAL_SUPER=postgresql://superlocal:superlocal_dev@127.0.0.1:${PORTA}/postgres
export URL_LOCAL_BACKUP=postgresql://pessoas_backup:pessoas_backup_dev@127.0.0.1:${PORTA}/mdca
EOT
}

if [[ "${1:-}" == "--somente-env" ]]; then imprimir_env; exit 0; fi

mkdir -p "$DIRETORIO"

# 1. Binários do Postgres (wheel do PyPI: é só um tar.gz dentro, sem instalar nada).
if [[ ! -x "$DIRETORIO/bin/initdb" ]]; then
  echo "baixando Postgres $VERSAO..."
  "$PYTHON" - "$DIRETORIO" "$VERSAO" <<'PY'
import json, pathlib, sys, urllib.request, zipfile
destino, versao = pathlib.Path(sys.argv[1]), sys.argv[2]
pacote = destino / "pkg"
pacote.mkdir(parents=True, exist_ok=True)
dados = json.load(urllib.request.urlopen(f"https://pypi.org/pypi/postgresql-binaries/{versao}/json", timeout=60))
url = next(f["url"] for f in dados["urls"] if "manylinux" in f["filename"] and "x86_64" in f["filename"])
arquivo = pacote / "postgres.whl"
arquivo.write_bytes(urllib.request.urlopen(url, timeout=300).read())
zipfile.ZipFile(arquivo).extractall(pacote)
PY
  tar xzf "$DIRETORIO"/pkg/postgresql_binaries/postgresql-*-x86_64-unknown-linux-gnu.tar.gz \
    -C "$DIRETORIO" --strip-components=1
fi

# 2. libxml2.so.2: o Ubuntu 26.04 só tem a .so.16, e o binário do Postgres pede
#    a .2 (usada só pelo tipo xml). Extrai o .deb do repositório oficial, sem root.
if [[ ! -e "$DIRETORIO/lib-extra/libxml2.so.2" ]]; then
  mkdir -p "$DIRETORIO/lib-extra" "$DIRETORIO/deb"
  if ! ldd "$DIRETORIO/bin/postgres" 2>/dev/null | grep -q "libxml2.so.2 => /"; then
    (cd "$DIRETORIO/deb" && apt download libxml2-16 >/dev/null 2>&1) || true
    for pacote in "$DIRETORIO"/deb/*.deb; do
      [[ -e "$pacote" ]] && dpkg -x "$pacote" "$DIRETORIO/deb/raiz"
    done
    origem=$(find "$DIRETORIO/deb/raiz" -name "libxml2.so.16*" -type f | head -1)
    [[ -n "$origem" ]] && ln -sf "$origem" "$DIRETORIO/lib-extra/libxml2.so.2"
  fi
fi
export LD_LIBRARY_PATH="$DIRETORIO/lib-extra"

# 3. Cluster novo. Sem socket unix: o caminho pode passar dos 107 bytes que o
#    Postgres aceita, e o erro que ele dá nesse caso não é óbvio.
"$DIRETORIO/bin/pg_ctl" -D "$DIRETORIO/data" stop -m immediate >/dev/null 2>&1 || true
rm -rf "$DIRETORIO/data"
# --auth=scram-sha-256, e não `trust`: com `trust` a senha não é conferida,
# e um teste de rotação de credencial passaria sem testar nada.
printf '%s' "superlocal_dev" > "$DIRETORIO/senha-inicial"
"$DIRETORIO/bin/initdb" -D "$DIRETORIO/data" -U superlocal --auth=scram-sha-256 \
  --pwfile="$DIRETORIO/senha-inicial" --encoding=UTF8 --locale=C.UTF-8 >/dev/null
rm -f "$DIRETORIO/senha-inicial"
"$DIRETORIO/bin/pg_ctl" -D "$DIRETORIO/data" \
  -o "-p $PORTA -k '' -c listen_addresses=127.0.0.1" -l "$DIRETORIO/pg.log" -w start >/dev/null

P="$DIRETORIO/bin/psql -h 127.0.0.1 -p $PORTA -v ON_ERROR_STOP=1 -q"
# Cada conexão com a senha da sua própria role (a autenticação agora é real).
PGPASSWORD=superlocal_dev $P -U superlocal -d postgres \
  -c "CREATE ROLE dono LOGIN PASSWORD 'dono_dev' NOSUPERUSER CREATEROLE" \
  -c "CREATE DATABASE mdca OWNER dono"
PGPASSWORD=dono_dev $P -U dono -d mdca -c "CREATE SCHEMA pessoas" -c "CREATE SCHEMA financeiro"
# Mesmo conteúdo de infra/postgres-init/01-schemas.sql (o init do docker-compose).
PGPASSWORD=dono_dev $P -U dono -d mdca -f "$(dirname "$0")/postgres-init/01-schemas.sql" >/dev/null

echo "Postgres $VERSAO no ar em 127.0.0.1:$PORTA (dados em $DIRETORIO/data)."
echo "Para usar:  eval \"\$($0 --somente-env)\""
