# Rotação de credenciais — passo a passo

> Para quando uma credencial vaza, alguém sai do time, ou passou tempo demais. Escrito e **testado** em 2026-09-22 contra um Postgres 17 local que imita o Supabase (role de migration sem superusuário). O que está aqui roda; o que foi tentado e não funciona está marcado.
>
> Tempo: uns 20 minutos, a maior parte esperando você e o time do financeiro se acertarem.

## Antes de começar

**Avise o time do financeiro.** A senha da role `postgres` é a senha do banco do projeto, e ela é a mesma para os dois módulos: no instante em que você reseta, as conexões deles param. Combine a janela.

**Saiba o que vazou.** O `.env` do backend tem três segredos, e eles se rotacionam em lugares diferentes:

| Segredo | Onde se troca | Quem mais usa |
|---|---|---|
| Senha da role `postgres` (`DATABASE_URL_MIGRATIONS`) | Painel do Supabase → Settings → Database → Reset database password | **O time do financeiro também** |
| Senha da role `pessoas_app` (`DATABASE_URL`) | SQL, neste runbook | Só a nossa aplicação |
| `JWT_SECRET` | Só no `.env` | Ninguém — é nosso |

A senha da `pessoas_backup` entra na mesma lista quando o backup for ligado (`BACKUP.md`).

**O que NÃO precisa rotacionar:** a *publishable key* do Supabase é pública por definição (vai no bundle do frontend). Se o que vazou incluir a **secret key / service_role**, ela precisa ser rotacionada no painel — e aí avise o financeiro também.

## Passo a passo

### 1. Gere as senhas novas

```bash
openssl rand -hex 32   # pessoas_app
openssl rand -hex 32   # pessoas_backup
openssl rand -hex 32   # JWT_SECRET
```

Hex não tem caractere que precise de escape na URL. **Uma senha diferente por role** — senha repetida entre as duas URLs anula a separação de privilégio, e `JWT_SECRET` igual a senha de banco faz um vazamento abrir as duas portas.

### 2. Reset da senha do `postgres` (painel)

Settings → Database → Reset database password. Guarde o valor; ele entra no `DATABASE_URL_MIGRATIONS`.

### 3. Rode o SQL de rotação

Cole `infra/supabase-rotacao-de-credenciais.sql` no SQL Editor, troque os dois `<NOVA_SENHA_...>` e rode. Ele:

- troca as senhas de `pessoas_app` e `pessoas_backup` (se a role não existir, o script para — é o comportamento certo, significa que o ambiente não é o que você pensa);
- reafirma limite de conexão e tempo de transação ociosa;
- **derruba as sessões abertas** dessas duas roles (sem isso, uma conexão aberta com a credencial vazada continua valendo);
- imprime cinco conferências no fim. **Leia o resultado** — é a parte que diz se a rotação resolveu.

> Se a role `pessoas_backup` ainda não existir, rode antes a seção 3 do `infra/supabase-provisionamento.sql`, que a cria.

**Depois de rodar, apague o snippet do SQL Editor.** O histórico de queries fica visível para quem tem acesso ao painel — e o projeto é compartilhado.

### 4. Atualize o `.env` e confira sem abrir o arquivo

No `pessoas/backend/.env`: as duas senhas novas nas duas URLs (mantendo `?sslmode=require`) e o `JWT_SECRET` novo. Depois:

```bash
cd pessoas/backend
.venv/bin/python -m scripts.valida_ambiente      # formato, região, senhas distintas, conexão das duas roles
.venv/bin/python -m scripts.testa_privilegios    # RN13/RN14 e o modelo de privilégio, na prática
.venv/bin/python -m scripts.inventario_seguranca # quem consegue logar, quem herda o quê, o que alcança o schema
```

Os três não imprimem nenhum valor do `.env`.

### 5. Leia o inventário com atenção

É o passo que responde "além da senha, ficou alguma porta aberta?". O que **não** pode aparecer:

- role nossa (`pessoas_app`, `pessoas_backup`) com superusuário, `createrole`, `createdb` ou `bypassrls`;
- alguém herdando privilégio das nossas roles — **exceto** a role dona do schema, que aparece porque quem cria uma role vira administrador dela (normal, o script já marca como esperado);
- `anon`, `authenticated` ou `service_role` alcançando o schema `pessoas`;
- função `SECURITY DEFINER` no schema (é o jeito clássico de deixar uma porta que sobrevive à troca de senha);
- servidor externo (FDW) configurado.

Roles desconhecidas aparecem com `?`. No projeto compartilhado, as do time do financeiro caem nessa lista — confirme com eles em vez de supor.

### 6. Se havia suspeita de acesso indevido

- Confira as contagens de `usuario` e `log_auditoria` no inventário contra o que você espera.
- O plano Free do Supabase guarda pouco log; se for preciso investigar quem conectou, é no painel (Logs), e logo — a janela é curta.
- Registre o incidente e a data da rotação na tabela abaixo.

## Histórico de rotações

| Data | Motivo | O que foi rotacionado | Quem |
|---|---|---|---|
| 2026-09-22 | Credenciais do `.env` vazadas por um integrante | `postgres`, `pessoas_app`, `JWT_SECRET` | (preencher) |

## O que foi testado deste runbook

Contra Postgres 17 local com autenticação real e role de migration **sem** superusuário:

- o SQL roda do começo ao fim e as conferências imprimem;
- a senha antiga **deixa de conectar** e a nova conecta;
- a aplicação volta a funcionar, com `testa_privilegios` verde e os 160 testes passando;
- o inventário não acusa nada fora do esperado.

Uma armadilha encontrada no teste, registrada para ninguém repetir: **não acrescente `ALTER ROLE ... NOSUPERUSER NOBYPASSRLS` ao script.** Parece a linha óbvia para reafirmar que a role não tem poder, mas o `postgres` do Supabase não é superusuário e o comando falha com `permission denied to alter role`, abortando o script **antes** de derrubar as sessões antigas.
