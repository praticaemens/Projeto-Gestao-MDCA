# Backup das tabelas de pessoas — plano B

> **Desde 2026-11-10 (migration `0008_public`) as tabelas de pessoas moram no `public`, ao lado das do financeiro.** O `backup_pessoas.sh` passou a despejar o `public` **menos o que a `pessoas_backup` não pode ler**: as tabelas do financeiro, inclusive as que ele criar no futuro, saem sozinhas. Com `--enable-row-security`, a `log_auditoria` (que é das duas trilhas) entra só com as linhas `modulo = 'pessoas'`. Onde este documento fala em "schema `pessoas`", leia "tabelas de pessoas no `public`".

> Decidido em 2026-09-15. O plano Free do Supabase **não faz backup nenhum** (backup diário só existe a partir do Pro, e guarda 7 dias), e este sistema promete guarda de 20 anos (`CONTEXTO_MDCA.md` §7.2). Enquanto a MDCA não assumir o custo do Pro, o backup é nosso.

## Como funciona

```
GitHub Actions (diário, 03:00 de Brasília)
  └─ pg_dump --schema=pessoas          role pessoas_backup: só SELECT
       └─ age --encrypt                chaves PÚBLICAS de infra/backup/destinatarios-age.txt
            └─ R2, bucket privado      pessoas/diario/pessoas-<data>.dump.age
                                       (no dia 1º, cópia também em pessoas/mensal/)
```

- **Script:** `infra/backup/backup_pessoas.sh`. **Workflow:** `.github/workflows/pessoas-backup.yml`, desligado até a variável de repositório `PESSOAS_BACKUP_ATIVO=true`.
- **Por que uma role própria (`pessoas_backup`):** a credencial do dump fica no GitHub. Ela precisa ler tudo, mas é a de menor poder que consegue isso — nunca a `pessoas_app` (escreve) nem a de migration (dona de tudo). A migration `0005` concede só `SELECT`, e `backend/scripts/testa_privilegios.py` falha se ela ganhar qualquer escrita, inclusive por coluna ou em sequência. O provisionamento também dá a ela `CONNECTION LIMIT 1` e `idle_in_transaction_session_timeout = 60s`, porque uma sessão dela segurando lock trava migration e aplicação (o `pg_dump` mantém ACCESS SHARE em tudo).
- **Por que cifrar no CI com chave pública:** quem chega ao bucket não lê nada sem a chave privada, que nunca entra no CI.
- **TLS é imposto pelo script** (`PGSSLMODE=require`, e valor mais fraco vindo do ambiente é recusado — só `PESSOAS_BACKUP_SEM_TLS_LOCAL=1` libera, e ainda assim o servidor precisa responder que está em loopback), e `sslmode=` na URL é recusado — na URL ele pode aparecer duas vezes, valer o último, ou vir escondido em outro parâmetro. O script também pergunta ao servidor se a sessão está cifrada, mas só **avisa**: atrás do Session pooler do Supabase essa resposta descreve a conexão pooler↔Postgres, não cliente↔pooler. **Confira na primeira execução** o que o servidor responde por lá, e não transforme o aviso em recusa sem essa conferência.
- **Por que o arquivo de chaves é versionado:** se a chave pública viesse de uma variável do GitHub, qualquer admin do repositório poderia trocá-la em silêncio — os backups seguintes deixariam de abrir para os guardiões e passariam a abrir para quem trocou, sem nada falhar até o próximo teste de restauração. No arquivo, a troca exige PR revisado.
- **O `sha256` de cada arquivo vai para o log do job.** Quem tem o token do R2 consegue *pôr* um backup forjado no bucket (por exemplo, com um admin de senha conhecida); o log é um canal independente para conferir antes de restaurar. Logs do Actions duram 90 dias por padrão.

## O que este backup NÃO protege

- **Quem tem os segredos do GitHub lê todo o dado de criança.** O segredo com a URL do banco e a senha da `pessoas_backup` lê o schema inteiro pelo pooler, de qualquer lugar. Cifrar o arquivo protege o bucket, **não** a credencial. O que limita isso é quem tem permissão de escrita no repositório e quem pode aprovar execução no environment — e isso é decisão de quem administra o repositório, não do script.
- **`default_transaction_read_only` não é controle de segurança:** a própria role desliga com um `SET`. O controle real é a ausência de `GRANT`, verificada pelo teste de privilégio.
- **Schema `financeiro`** — do outro time. O script serve para eles com outro schema e outra role.
- **Arquivos no R2** (quando o upload existir) e **exportação aberta para a MDCA** (constituição §5) são outras entregas.

## Configuração inicial — checklist

1. **Chaves age** (cada guardião na sua máquina): `age-keygen -o pessoas-backup-<nome>.key`. A linha `# public key: age1...` entra em `infra/backup/destinatarios-age.txt` por PR; o arquivo `.key` vai para o cofre pessoal, de preferência protegido por senha, e **nunca** para o repositório, o GitHub ou o R2.
2. **Role no Supabase:** seção 3 de `infra/supabase-provisionamento.sql` no SQL Editor, com senha própria (`openssl rand -hex 32`). Apagar o snippet depois. Então `alembic upgrade head` (migration `0005`) e `python -m scripts.valida_ambiente`.
3. **R2:** bucket privado; token de API com permissão de objeto **restrita a esse bucket**; regra de expiração no prefixo `pessoas/diario/`. Avaliar *bucket lock* antes de entrar dado real: o mesmo token que grava também apaga.
4. **GitHub**, environment `pessoas-backup` (Settings → Environments), **com regra de branch restrita à `main`** e com a `main` protegida (sem isso, qualquer pessoa com escrita alcança os segredos por um branch próprio):
   - segredos: `PESSOAS_BACKUP_DATABASE_URL` (libpq, **sem senha**: `postgresql://pessoas_backup.<ref>@<host do Session pooler>:5432/postgres?sslmode=require`), `PESSOAS_BACKUP_DB_PASSWORD`, `PESSOAS_BACKUP_R2_ENDPOINT_URL`, `PESSOAS_BACKUP_R2_ACCESS_KEY_ID`, `PESSOAS_BACKUP_R2_SECRET_ACCESS_KEY`;
   - variável: `PESSOAS_BACKUP_R2_BUCKET`;
   - variável de repositório `PESSOAS_BACKUP_ATIVO=true` (liga o agendamento).
5. **Primeira execução:** Actions → "pessoas — backup diario" → Run workflow. Conferir o arquivo no bucket e fazer o teste de restauração abaixo.
6. **Quem recebe o aviso de falha:** o job abre uma *issue* quando falha, porque a notificação automática de workflow agendado vai só para quem criou ou editou o cron — depois do semestre, ninguém. Confirme que alguém da operação acompanha as issues do repositório. Enquanto o problema durar, o cron abre uma issue por dia.
7. **Duas formas de o backup parar sem falhar** (nenhuma dispara a issue, porque não há falha):
   - o GitHub **desabilita workflow agendado depois de cerca de 60 dias sem atividade no repositório** — cenário literal de um projeto de semestre, e o e-mail de aviso vai para o dono do repositório;
   - se a variável `PESSOAS_BACKUP_ATIVO` sumir ou vier escrita diferente de `true` (por exemplo `True`), o job é **pulado** e a execução fica verde.
   Por isso a conferência de data do arquivo mais recente, no teste de restauração abaixo, é o que de fato detecta parada.

## Teste de restauração — mensal, e sempre depois de mudar algo aqui

Backup nunca restaurado é suposição. Na máquina de um guardião, com um Postgres **local e vazio**:

```bash
aws s3 ls s3://<bucket>/pessoas/diario/ --endpoint-url <endpoint> | tail -3   # o mais recente é de ontem?
aws s3 cp s3://<bucket>/pessoas/diario/<arquivo>.dump.age . --endpoint-url <endpoint>
sha256sum <arquivo>.dump.age                                                  # confere com o log do job
infra/backup/testa_restauracao_pessoas.sh <arquivo>.dump.age pessoas-backup-<nome>.key \
  postgresql://<usuario>@127.0.0.1:5432/<banco_vazio>
```

O script recusa destino que não seja local (quem responde é o próprio servidor, não o texto da URL) ou que já tenha o schema `pessoas`, restaura sem donos e sem ACLs (as roles de produção não existem ali) e imprime migration, contagens e triggers. **Confira também a data do arquivo mais recente:** se o backup parar de rodar, a regra de expiração do bucket apaga os últimos bons cerca de um mês depois. Apague o banco local no fim — ele contém dado real.

| Data | Arquivo testado | Quem | Resultado |
|---|---|---|---|
| 2026-09-15 | dump de banco local com dados fictícios (teste do próprio script) | agente, no desenvolvimento | ok |

## Restauração de verdade (desastre)

O passo que parece óbvio **não funciona**: o provisionamento cria o schema `pessoas` e o dump também traz `CREATE SCHEMA pessoas`. Com `--exit-on-error`, o `pg_restore` aborta no primeiro comando e o banco fica com **zero tabela** (verificado em 2026-09-15). Use a lista filtrada:

```bash
# 1. Projeto Supabase novo (mesma região, us-east-1) e provisionamento completo
#    (infra/supabase-provisionamento.sql: schemas e as três roles).
# 2. Decifrar num diretório privado — este arquivo está em texto claro:
umask 077 && age --decrypt --identity pessoas-backup-<nome>.key <arquivo>.dump.age > pessoas.dump
# 3. Restaurar tudo MENOS a criação do schema, mantendo as ACLs (as roles já existem):
pg_restore -l pessoas.dump | grep -v ' SCHEMA - pessoas ' > lista.txt
pg_restore --dbname="$DATABASE_URL_MIGRATIONS_LIBPQ" -L lista.txt --no-owner --exit-on-error pessoas.dump
shred -u pessoas.dump
# 4. Conferir antes de religar a aplicação:
python -m scripts.valida_ambiente && python -m scripts.testa_privilegios
```

Verificado em banco local: os 247 grants de coluna da migration 0004, os dois `ALTER DEFAULT PRIVILEGES` e os dois triggers voltam idênticos.

## Manutenção

- **Versão do cliente:** o workflow instala `postgresql-client-17` porque o servidor é 17.6. Quando o Supabase subir para o 18, o `pg_dump` 17 falha alto — trocar a versão no workflow. Quem restaura precisa de cliente igual ou mais novo que o servidor.
- **Janela de lock:** o `pg_dump` roda com `--lock-wait-timeout=60s` e as migrations com `SET LOCAL lock_timeout = '10s'`, para que um deploy durante o backup falhe rápido em vez de pendurar a aplicação atrás da fila de locks.

## Decisões em aberto (time e MDCA)

- **Quem guarda a chave privada?** Uma chave só, perdida, inutiliza todos os backups, num sistema que promete 20 anos. Nossa recomendação técnica é mais de um guardião, e que a MDCA tenha uma cópia antes da entrega — mas quem são essas pessoas é decisão da ONG, não do time.
- **Por quanto tempo os diários ficam no R2?** Guardar mais protege contra corrupção descoberta tarde; guardar menos reduz cópias de dado de criança (LGPD, minimização). Sugestão de partida: 35 dias para o diário e 12 meses para o mensal.
- **Bucket lock no R2** antes de entrar dado real, contra apagamento com o token do próprio CI.
- **Vale um *dead-man's switch*?** Um job semanal que lista `pessoas/diario/` e abre issue se o arquivo mais recente tiver mais de 48 h detecta as três paradas silenciosas de uma vez (workflow desabilitado, job pulado, expiração apagando tudo). Custa mais um workflow e mais um token de leitura no R2.
- **Quem tem escrita e administração no repositório**, já que isso equivale a acesso de leitura ao banco.
