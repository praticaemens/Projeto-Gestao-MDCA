# Criar o projeto no Supabase do zero

> Para quando não existe ambiente ainda — projeto novo, projeto apagado, ou um ambiente de staging separado. Escrito e **testado** em 2026-09-22: a sequência abaixo foi rodada inteira contra um cluster Postgres 17 limpo que imita um projeto Supabase recém-criado (role de migration sem superusuário). Ao fim: 5 migrations aplicadas, 30/30 checagens, privilégios OK, primeiro admin criado.
>
> Se o ambiente **já existe** e o que você quer é trocar senha, o runbook é outro: `RUNBOOK_ROTACAO.md`. O script de provisionamento **não troca a senha de uma role que já existe** — ele só cria a que falta, e passaria batido em silêncio.

## Antes de começar

- **Avise o time do financeiro.** O projeto é compartilhado (decisão registrada em `../../CONTRATO-PROJETO-CICLO.md`): eles precisam do novo endereço e da nova senha, e se o projeto anterior foi apagado, o schema `financeiro` foi junto — eles vão ter que recriar o deles.
- **Tenha onde guardar quatro segredos.** Gerenciador de senhas, não bloco de notas nem conversa de grupo.
- **O plano Free deixa dois projetos ativos por organização.** Se o slot estiver cheio, o projeto antigo precisa ser apagado ou pausado antes.

## 1. Gere os segredos primeiro

Quatro valores, todos diferentes. Gere agora e guarde, porque alguns só aparecem uma vez:

```bash
echo "senha do banco (postgres): $(openssl rand -hex 32)"
echo "senha pessoas_app:         $(openssl rand -hex 32)"
echo "senha pessoas_backup:      $(openssl rand -hex 32)"
echo "JWT_SECRET:                $(openssl rand -hex 32)"
```

Hex de propósito: não tem caractere que precise de escape dentro de uma URL de conexão (`@`, `:`, `/`, `%` dariam dor de cabeça).

## 2. Crie o projeto no painel

- **Organização:** a mesma do financeiro (decisão de 2026-09-22).
- **Nome:** algo que diga o que é, por exemplo `mdca-producao`.
- **Database password:** cole a primeira senha do passo 1 (não use a que o painel sugere — você já tem a sua e ela está guardada).
- **Region:** **East US (North Virginia) `us-east-1`**. Escolha a região *específica*, não a opção genérica — o motivo está em `PADROES_TECNICOS.md` §1 (o backend do financeiro só tem região nos EUA, e os dois precisam ficar do lado do banco).

Espere o projeto terminar de subir antes do próximo passo.

## 3. Rode o provisionamento (SQL Editor)

Abra `infra/supabase-provisionamento.sql`, troque `<SENHA>` pela senha da `pessoas_app` e `<SENHA_BACKUP>` pela da `pessoas_backup`, cole no SQL Editor e rode. Ele cria os dois schemas (`pessoas` e `financeiro`), as duas roles do módulo e os limites delas.

**Apague o snippet do SQL Editor depois.** O histórico de queries fica visível para quem tem acesso ao painel, e o projeto é compartilhado.

## 4. Monte o `.env`

No painel: **Connect** → aba **Session pooler** (não "Direct connection": ela só resolve em IPv6, e o Render, como a maioria dos ambientes, é IPv4). Copie a URI e ajuste três coisas:

- troque `postgresql://` por `postgresql+psycopg://`;
- acrescente `?sslmode=require` no fim;
- use o usuário certo em cada linha.

```
ENVIRONMENT=local
DATABASE_URL=postgresql+psycopg://pessoas_app.<ref>:<senha_app>@<host-do-pooler>:5432/postgres?sslmode=require
DATABASE_URL_MIGRATIONS=postgresql+psycopg://postgres.<ref>:<senha_do_banco>@<host-do-pooler>:5432/postgres?sslmode=require
JWT_SECRET=<jwt_secret>
```

O `<ref>` e o host saem da própria URI que o painel mostra. Confira que o host tem `us-east-1`.

## 5. Crie as tabelas

```bash
cd pessoas/backend
.venv/bin/alembic upgrade head
```

São cinco migrations (`0001`…`0005`). Elas criam as 9 tabelas, semeiam 3 eixos de atuação, os 4 papéis de acesso (`admin`, `coordenacao`, `educador`, `psicologo`) e a linha única da organização, e aplicam todo o modelo de privilégio.

## 6. Confira antes de confiar

```bash
.venv/bin/python -m scripts.valida_ambiente       # formato do .env, região, senhas distintas, Data API
.venv/bin/python -m scripts.testa_privilegios     # RN13/RN14 e o privilégio por coluna, na prática
.venv/bin/python -m scripts.inventario_seguranca  # quem loga, quem herda o quê, o que alcança o schema
```

Os três não imprimem nenhum valor do `.env`. O esperado: `30/30 checagens OK`, `TODOS OK` e `nada fora do esperado`.

## 7. Crie o primeiro admin

```bash
.venv/bin/python -m scripts.criar_admin --nome "Seu Nome" --email voce@exemplo.org
```

Pede a senha duas vezes, no terminal. Sem isso ninguém entra no sistema depois: criar usuário exige ser admin, e o banco nasce com zero usuários.

## 8. Feche o ambiente

- **Settings → Data API:** confirme que `pessoas` **não** aparece em *Exposed schemas* (só `public` e `graphql_public`). No painel de 2026 essa opção não fica mais em "Settings → API", que hoje só tem *API Keys*. Se aparecer, o cadastro de crianças fica legível pela chave pública, sem passar pelo nosso backend.
- Mande para o time do financeiro o novo `<ref>` e a senha do banco, pelo canal combinado (não por mensagem de grupo).
- Guarde os quatro segredos no gerenciador de senhas.
- Anote a data no histórico de `RUNBOOK_ROTACAO.md` — a partir daqui, troca de senha segue aquele runbook.

## Depois disso, o que falta para o ambiente estar completo

- **Backup** (`BACKUP.md`): chave age, bucket no R2, segredos no GitHub. Enquanto não existir, **não há backup nenhum** — o plano Free do Supabase não faz.
- **Deploy** do backend no Render (região `virginia`) e do frontend no Pages — nada disso existe ainda. Ver `DEPLOY.md`.

## Armadilhas já pagas (não repita)

- **Roles do Postgres são do cluster inteiro, não do banco.** Num cluster onde a role já existe, o `CREATE ROLE ... IF NOT EXISTS` do provisionamento pula em silêncio e a senha nova **não** é aplicada. Em projeto novo isso não acontece; em ambiente que já existe, use o runbook de rotação.
- **Não acrescente `ALTER ROLE ... NOSUPERUSER NOBYPASSRLS`** a nenhum destes scripts: o `postgres` do Supabase não é superusuário e o comando aborta o script no meio.
- **Direct connection não funciona** no Render nem na maioria dos CIs: é IPv6. Sempre Session pooler.
