# Deploy do backend (Render)

Runbook do ambiente de execução do módulo `pessoas`. Mesmo formato dos outros runbooks: quem repetir isto em dois meses não deve precisar adivinhar nada.

> **Estado em 2026-09-30: o backend está no ar.**
>
> **URL: `https://projeto-gestao-mdca.onrender.com`**
>
> O nome do serviço no Render foi criado como `projeto-gestao-mdca` (nome do repositório) e depois renomeado no painel — mas **o subdomínio `.onrender.com` é fixado na criação e não muda com o rename**. Fica assim; trocar exigiria recriar o serviço e redigitar a credencial do banco, o que não compensa por estética. Se a MDCA tiver domínio próprio um dia, o plano Hobby inclui dois domínios personalizados e isso torna a URL irrelevante.
>
> Verificado em 2026-09-30, de fora: `/saude` responde `{"status":"ok","ambiente":"staging"}`; `/docs` responde 200 (staging); rota protegida sem token responde 401 no envelope do projeto; e o login com uma conta do seed devolve token, `/auth/eu` traz o papel certo e `/projetos` devolve os 24 projetos semeados. Ou seja: Render → Supabase → dados, a cadeia inteira.

## Por que Render, e não Google Cloud Run

Decidido em **2026-09-29**, substituindo a escolha anterior. O motivo é um fato novo e concreto, não preferência técnica:

**A conta de faturamento do Google Cloud exigiu um depósito de R$ 150 (cartão) ou R$ 200 (Pix) para ser ativada.** É um pré-pagamento único, documentado, reembolsável — mas só no encerramento da conta, que é exatamente o que não queremos fazer, já que o projeto será entregue à MDCA. Na prática seriam R$ 150 imobilizados por tempo indeterminado, saindo do bolso de um aluno, numa ONG que não tem garantia de conseguir pagar nada.

Isso derruba a premissa que sustentava a escolha do Cloud Run no guia do Prof. Filipo Novo Mór e no `CONTEXTO_MDCA.md` §8: *"todos os serviços têm camada gratuita permanente"*.

Comparativo verificado em 2026-09-29:

| Opção | Cartão | Dorme | Limite | Veredito |
|---|---|---|---|---|
| **Render** | **não exige** — suspende em vez de cobrar | sim, 15 min | 512 MB, 0,1 CPU, 750 h/mês por workspace | **escolhida** |
| Koyeb | exige, com pré-autorização de US$ 29 | — | 1 serviço, Frankfurt ou Washington DC | descartada |
| Railway | exige | — | US$ 5 uma vez, depois US$ 5/mês | descartada |
| Fly.io | exige | trial de 2 h | sem camada gratuita para contas novas | descartada |
| Google Cloud Run | depósito de R$ 150 | não | — | descartada |
| Azure for Students | não exige | — | US$ 100, e-mail acadêmico, expira | plano B |

O frontend **não muda**: Cloudflare Pages, que é gratuito de verdade e sem cartão.

## O que fica onde

| Coisa | Onde | Região |
|---|---|---|
| Backend `pessoas` | Render, `https://projeto-gestao-mdca.onrender.com` | **`virginia`** (US East) |
| Backend `financeiro` | Render, workspace **próprio** do outro time | a combinar |
| Frontend | Cloudflare Pages | borda global |
| Banco | Supabase, projeto único, dois schemas | `us-east-1` (N. Virginia) |
| Segredos | Variáveis de ambiente do serviço no Render | — |

**A região `virginia` não é detalhe.** Todo o raciocínio do `PADROES_TECNICOS.md` §1 é que a latência que pesa é backend↔banco, não usuário↔backend. O Supabase está em `us-east-1`, que é N. Virginia — a região `virginia` do Render é o mesmo metrô, poucos milissegundos. Escolher `oregon` (o padrão do Render) somaria ~70 ms **por consulta**, e cada requisição faz várias.

### Cada time no seu workspace — ao contrário do que faríamos no Google

**Cada time cria o seu próprio workspace no Render.** Isso é o inverso da decisão que tínhamos tomado para o Google Cloud (projeto compartilhado, serviços separados). Três motivos, do mais forte para o mais fraco:

**1. Segredo.** Quem tem acesso ao workspace lê as variáveis de ambiente de todos os serviços dele pelo painel — inclusive o nosso `DATABASE_URL` e o `JWT_SECRET`. Workspaces separados é a única forma de os dois times fazerem deploy sem um ver a credencial do outro. No Google Cloud dava para resolver com IAM por segredo; aqui, não.

**2. Minutos de build e banda.** São **500 minutos de pipeline e 5 GB de saída por workspace, por mês** — e, diferente das horas de instância, esses dois são consumidos mesmo com o serviço dormindo. Dois times empurrando para a `main` dividem os mesmos 500 minutos; quem estourar derruba o build do outro.

**3. Horas de instância.** São **750 por workspace** (o mês tem 744), e **serviço dormindo não consome nada** — verificado na documentação do Render em 2026-09-30. Então dois serviços que dormem cabem tranquilamente. O risco real aqui é estreito: se um time puser um robô de *keep-alive*, ele sozinho consome a cota inteira e suspende os serviços **dos dois**.

> Registro de correção: a primeira versão deste runbook dizia que dois serviços no mesmo workspace "competem pela mesma cota e se derrubam", sem a ressalva de que serviço dormindo não conta hora. A conclusão não muda, mas o motivo principal é o segredo, não a cota.

**Workspaces separados não são um truque para multiplicar cota gratuita** — são dois times diferentes, cada um dono do seu deploy. O mais limpo é o time do financeiro criar a própria conta; segunda opção é um workspace separado na mesma conta, que a documentação do Render confirma ter alocação própria.

O que continua compartilhado é só o banco.

## 1. ⬜ Criar a conta e o workspace

- Conta no Render vinculada ao GitHub da organização, para o deploy automático funcionar.
- **Não** vincular cartão. Sem cartão, o pior caso é o serviço suspender — nunca gerar fatura.
- Workspace deste módulo: `<PREENCHER>`

## 2. ⬜ Criar o Web Service

New → Web Service → conectar o repositório `praticaemens/Projeto-Gestao-MDCA`.

| Campo | Valor |
|---|---|
| Name | `mdca-pessoas` |
| Language | `Python 3` |
| Branch | `main` |
| **Root Directory** | `pessoas/backend` |
| **Region** | **`Virginia (US East)`** |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/saude` |
| Instance Type | `Free` |

Três coisas que dão erro se passarem batido:

- **`app.main:app`, não `main:app`.** O código vive no pacote `app/`. O exemplo genérico da documentação do Render usa `main:app` e dá `ModuleNotFoundError` só no deploy, nunca na máquina de quem escreveu.
- **`$PORT` é obrigatório.** O Render atribui a porta; porta fixa faz o serviço nunca responder e o deploy expirar no health check.
- **O Render não lê `Procfile`** (isso é Heroku). O comando de início é o do painel, ou o `render.yaml`. Havia um `Procfile` neste repositório enquanto a escolha era Cloud Run; foi removido.

### Filtro de build — obrigatório num monorepo

Por padrão o Render **reconstrói o serviço a cada push na branch**, não importa o que mudou. Neste repositório isso significa que um commit só de documentação, ou uma mudança no frontend, dispara um build inteiro do backend e queima minutos dos 500 do mês.

No serviço → Settings → Build & Deploy → **Build Filters**:

| Campo | Valor |
|---|---|
| Included Paths | `pessoas/backend/**` |
| Ignored Paths | `pessoas/backend/tests/**`, `**/*.md` |

Com pelo menos um *included path*, tudo que não casa é ignorado automaticamente. Os testes ficam de fora porque não vão para o servidor; os `.md` porque documentação não muda o que roda.

Quando o serviço do financeiro existir, ele usa `financeiro/backend/**` — e aí os dois param de se reconstruir à toa.

## 3. ⬜ Fixar a versão do Python

O padrão do Render para serviços novos é **3.14.3**, e nossas dependências estão pinadas para rodar em 3.12 (`bcrypt==4.0.1`, `psycopg==3.2.3`). Deixar no padrão é pedir erro de compilação no build.

Defina a variável de ambiente `PYTHON_VERSION` = **`3.12.14`** (mesma versão do venv local). Precisa ser a versão completa, com o patch.

> A alternativa é um arquivo `.python-version`, mas ele vai na raiz do repositório — que aqui é o monorepo compartilhado com o financeiro, e serviria para os dois. Enquanto os dois times não combinarem isso, a variável de ambiente é a opção sem efeito colateral.

## 4. ⬜ Variáveis de ambiente

No serviço → Environment. **Nada disso vai para o repositório.**

| Chave | Valor | Segredo? |
|---|---|---|
| `ENVIRONMENT` | `staging` (ver abaixo) | não |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` enquanto o Pages não existe | não |
| `PYTHON_VERSION` | `3.12.14` | não |
| `DATABASE_URL` | a do `.env`, role `pessoas_app` | **sim** |
| `JWT_SECRET` | o do `.env` | **sim** |

### `staging` agora, `production` antes do primeiro dado real

Pelo `CONTEXTO_MDCA.md` §8.4, produção é o ambiente com **dados reais, só após a entrega**. O banco hoje tem os dados fictícios do seed, então este serviço é **staging** — e isso tem dois efeitos concretos: `/docs` fica disponível (útil para o time de frontend) e `CORS_ALLOWED_ORIGINS` deixa de ser obrigatório pelo validador de configuração.

⬜ **Bloqueio, não lembrete:** antes de qualquer dado real de criança entrar no banco, trocar para `ENVIRONMENT=production` e apontar o CORS para a URL do Pages. Com `production`, `/docs` responde 404 — coberto por `tests/test_main.py::test_documentacao_desligada_em_producao`.

**`DATABASE_URL_MIGRATIONS` não entra aqui, em hipótese alguma.** Migration não roda no servidor de aplicação, e aquela credencial é dona das tabelas. Alguém que descubra uma injeção na aplicação com a credencial errada não lê dados: apaga tabela.

Quem tem acesso ao workspace lê as variáveis pelo painel — inclusive `DATABASE_URL` e `JWT_SECRET`. Convide só quem precisa fazer deploy, e trate o convite com o mesmo cuidado do acesso ao Supabase.

**Rotação:** trocar o valor no painel dispara um deploy novo. O procedimento completo está em `RUNBOOK_ROTACAO.md`.

### Migration não roda no deploy — alguém roda

O Render não executa `alembic upgrade head`, e isso é de propósito: a `DATABASE_URL_MIGRATIONS` não vai para o servidor de aplicação. Consequência operacional que precisa de dono: **toda migration nova é aplicada à mão**, de uma máquina de desenvolvimento, antes do deploy que depende dela.

```bash
cd pessoas/backend
python -m alembic upgrade head      # usa DATABASE_URL_MIGRATIONS do .env
python -m scripts.valida_ambiente   # confere sem imprimir valor nenhum
```

Ordem importa: migration primeiro, deploy depois. O contrário derruba a aplicação até a migration rodar.

**Migration 0008 (`projeto.responsavel_id`, PR #12 da spec 002) — aplicar ANTES do merge/deploy.** O código desse PR mapeia `projeto.responsavel_id`; se ele subir (o Render faz deploy automático do `main`) antes de a coluna existir, todo `SELECT` de `Projeto` dá `UndefinedColumn` → **500 em `GET`/`POST /projetos`, `PATCH /projetos/{id}` e `GET /ciclos?responsavel_id=`**. Antes de aplicar, a mudança precisa do aceite do financeiro registrado no `CONTRATO-PROJETO-CICLO.md` (linha de 2026-10-29). Se o merge tiver de acontecer antes da migration, desligue o auto-deploy no Render durante a janela.

Pré-checagem, para o caso de o índice único de renovação voltar (hoje ele **não** está na 0008 — a regra "renovado no máximo uma vez" é provisória e fica só no serviço, pergunta P-6 da spec 002). Rode no SQL Editor de staging e de produção antes de criar o índice; o resultado tem de ser vazio, senão o `CREATE UNIQUE INDEX` falha e alguém precisa decidir qual renovação vale:

```sql
SELECT renovacao_de_ciclo_id, count(*)
FROM pessoas.ciclo
WHERE renovacao_de_ciclo_id IS NOT NULL
GROUP BY 1
HAVING count(*) > 1;
```

O `downgrade` da 0008 apaga a coluna, e com ela os responsáveis já cadastrados.

## 5. ⬜ Conferir depois do deploy

```bash
URL=https://projeto-gestao-mdca.onrender.com
curl -s "$URL/saude"
curl -s -o /dev/null -w '%{http_code}\n' "$URL/docs"   # 200 em staging, 404 em production
```

`/saude` responde `{"status":"ok","ambiente":"staging"}` sem tocar no banco — de propósito: ela diz "o processo está de pé", não "o banco está de pé". Se o Supabase piscar, derrubar o serviço junto só piora.

`/docs` aberto em **produção** exporia o formato dos dados de criança (`PADROES_TECNICOS.md` §2). Em staging, com dados fictícios, ele é útil e está ligado.

Primeira requisição depois de um tempo parado leva **30 a 60 segundos** — ver abaixo.

## Frontend no Cloudflare Pages

| Campo | Valor |
|---|---|
| Projeto | `projeto-gestao-mdca` → `https://projeto-gestao-mdca.pages.dev` |
| Root directory | `pessoas/frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` (relativo ao root directory, **não** `pessoas/frontend/dist`) |
| Build watch paths → Include | `pessoas/frontend/*` |

**A URL da API vive em `pessoas/frontend/.env.production`, versionado — não no painel.** O Vite lê esse arquivo sozinho no `npm run build`. Em 2026-10-01 a variável ficou só no painel do Cloudflare e **não entrou no build duas vezes seguidas**; configuração que mora só num painel não aparece em revisão de código, não tem histórico, e ninguém descobre que sumiu até o site quebrar. O painel continua podendo sobrescrever, se alguém precisar apontar para outro backend sem mexer no código.

Só variável `VITE_*` e só valor público entram ali: tudo que começa com `VITE_` é gravado dentro do bundle que qualquer visitante baixa. Há teste que falha se outra coisa aparecer no arquivo.

### Use sempre `projeto-gestao-mdca.pages.dev`, nunca a URL com hash

A Cloudflare publica cada deploy em dois endereços: o fixo do projeto e um com o hash do commit (`cbd9858f.projeto-gestao-mdca.pages.dev`). **Só o fixo funciona.**

O `CORS_ALLOWED_ORIGINS` do backend é uma lista exata, e o endereço com hash é outra origem — o navegador bloqueia a chamada e a tela mostra "Não foi possível falar com o servidor", como se o backend estivesse fora do ar. Os dois endereços servem o mesmo arquivo; muda só a origem.

Isso é consequência de uma decisão, não um defeito: aceitar os subdomínios de deploy exigiria curinga no CORS, e num sistema com dado de criança isso é trocar segurança por conveniência. **Passe sempre o endereço fixo para o time.**

**Como conferir que um deploy do frontend deu certo**, sem abrir o navegador:

```bash
U=https://projeto-gestao-mdca.pages.dev
curl -s "$U/?cb=$(date +%s)" | grep -oE '/assets/[A-Za-z0-9_-]+\.js'   # tem que ser /assets/, nao /src/main.tsx
curl -s "$U/assets/ui-XXXX.js" | grep -c 'onrender.com/api/v1'          # tem que ser > 0
```

A CDN cacheia com força: use `?cb=<timestamp>` ao conferir, senão você olha a versão antiga e conclui a coisa errada.

## O serviço dorme. Isso é parte do combinado.

O plano gratuito do Render suspende o serviço após **15 minutos** sem requisição, e ele leva de 30 a 60 segundos para voltar. Na prática: a primeira pessoa a abrir o sistema de manhã espera um minuto; o resto do dia é normal.

**Não resolva isso com um robô de ping.** Manter o serviço acordado 24 h consome as 750 horas do mês inteiro, e aí ele não suspende por inatividade: suspende por cota, até virar o mês. O jeito certo é a tela avisar que está acordando (o frontend já tem estado de carregamento) e a MDCA saber que é assim.

## Pontos que não mudaram com a troca de provedor

- **Session pooler, não Direct connection.** A Direct connection do Supabase resolve só em IPv6 — `RUNBOOK_PROJETO_NOVO.md` e `PADROES_TECNICOS.md` §6.
- **`ProxyHeadersMiddleware` confiando em exatamente um salto.** O Render também põe um proxy na frente. Sem isso, o IP do cliente vem de um cabeçalho forjável e o rate limit por IP não vale nada.
- **Pool pequeno.** O banco Free tem 60 conexões para os dois módulos; `DB_POOL_SIZE=2` e `DB_MAX_OVERFLOW=3`. No plano gratuito do Render há uma instância só, então o teto é 5 conexões — mais folgado que no Cloud Run, onde havia até 3 instâncias.

## Registro do que foi feito

| Data | O quê | Por quem |
|---|---|---|
| 2026-09-29 | Tentativa de Google Cloud: gcloud instalado, login, projeto `projetomdca` definido | Paulo |
| 2026-09-29 | **Abandonado o Google Cloud** — depósito de R$ 150 para ativar faturamento | Paulo |
| 2026-09-29 | Decidido Render, região `virginia`; este runbook reescrito | Paulo |
| ⬜ | Conta e workspace no Render | |
| ⬜ | Web Service criado e configurado | |
| ⬜ | Variáveis de ambiente | |
| 2026-09-30 | `app/main.py`, rotas de autenticação, rate limit e RBAC (Fase 3 da spec 001) | Paulo |
| 2026-09-30 | Web Service criado, variáveis configuradas, **primeiro deploy no ar** | Paulo |
| 2026-09-30 | Verificado de fora: `/saude`, `/docs`, 401 sem token, e login ponta a ponta com conta do seed | Paulo |
| ⬜ | Filtro de build nos dois serviços | |
| ⬜ | Cloudflare Pages + fechar o CORS com a URL dele | |
| ⬜ | Trocar para `ENVIRONMENT=production` antes do primeiro dado real | |

### Sobras do Google Cloud, para limpar

O projeto `projetomdca` e o `mdca-pessoas-backend` ficaram criados e vazios, sem faturamento ativo, na conta `prati.ens@gmail.com`. Não custam nada parados. Apagar quando alguém confirmar que não há nada dentro. O `gcloud` instalado em `~/google-cloud-sdk` também pode sair.
