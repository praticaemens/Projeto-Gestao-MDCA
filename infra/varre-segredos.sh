#!/usr/bin/env bash
# Varre o repositorio atras de credencial — no que esta rastreado hoje e,
# com --historico, em todos os commits.
#
# Complementa o hook de .githooks/pre-commit: o hook impede ENTRAR, este
# script acha o que JA entrou. Imprime caminho e motivo, nunca o valor.
#
#   infra/varre-segredos.sh              # arquivos rastreados agora
#   infra/varre-segredos.sh --historico  # todos os blobs de todos os commits
set -uo pipefail
cd "$(dirname "$0")/.."

HEX64='(^|[^0-9a-fA-F])[0-9a-f]{64}([^0-9a-fA-F]|$)'

CONTADOR=$(mktemp); trap 'rm -f "$CONTADOR"' EXIT; echo 0 > "$CONTADOR"

# `analisa` roda em subshell quando chamada via pipe (`git cat-file | analisa`),
# entao uma variavel comum nao sobreviveria e o script sairia com codigo 0
# mesmo tendo achado segredo — inutil em CI. O contador vai para arquivo.
analisa() {  # $1 = rotulo, stdin = conteudo
    local texto; texto=$(cat)
    # Senha de desenvolvimento local e modelo nao sao segredo.
    # Senha de desenvolvimento, modelo, ou banco em localhost (Postgres
    # efemero de CI, cluster local) nao sao credencial de producao.
    grep -qE '_dev@|<SENHA>|<senha>|SUA_SENHA' <<<"$texto" && return 0
    if grep -qE 'postgres(ql)?(\+[a-z]+)?://[^@]+@(localhost|127\.0\.0\.1)' <<<"$texto" \
       && ! grep -qE "$HEX64" <<<"$texto"; then return 0; fi
    if grep -qE "$HEX64" <<<"$texto"; then
        echo "  $1 — hexadecimal de 64 caracteres"
        echo $(( $(cat "$CONTADOR") + 1 )) > "$CONTADOR"; return 0
    fi
    if grep -qE 'postgres(ql)?(\+[a-z]+)?://[^:@/[:space:]]+:[^@/[:space:]]{8,}@' <<<"$texto"; then
        echo "  $1 — URL de banco com senha"
        echo $(( $(cat "$CONTADOR") + 1 )) > "$CONTADOR"
    fi
}

echo "=== arquivos rastreados ==="
while IFS= read -r f; do
    case "$f" in *.env.example) continue ;; *:*) echo "  $f — nome com ':'"; echo $(( $(cat "$CONTADOR") + 1 )) > "$CONTADOR"; continue ;; esac
    [ -f "$f" ] || continue
    grep -Iq . "$f" 2>/dev/null || continue   # pula binario (imagem, fonte)
    analisa "$f" < "$f"
done < <(git ls-files)

if [ "${1:-}" = "--historico" ]; then
    echo "=== historico completo (pode demorar) ==="
    while read -r sha caminho; do
        case "$caminho" in *.env.example) continue ;; esac
        git cat-file -p "$sha" 2>/dev/null | analisa "$caminho (blob ${sha:0:8})"
    done < <(git rev-list --all --objects | awk 'NF==2')
fi

echo
achados=$(cat "$CONTADOR")
if [ "$achados" -gt 0 ]; then
    echo "$achados achado(s). Credencial que ja foi commitada precisa ser ROTACIONADA —"
    echo "apagar o arquivo nao desfaz a exposicao. Ver pessoas/docs/RUNBOOK_ROTACAO.md."
    exit 1
fi
echo "nada encontrado."
