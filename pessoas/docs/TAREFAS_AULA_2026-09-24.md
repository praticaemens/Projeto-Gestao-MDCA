# Tarefas da aula — 24 de setembro de 2026

> Quatro tarefas independentes entre si: ninguém precisa esperar ninguém para começar. Cada uma cabe numa aula. Referência de estado: `RETOMADA.md`.
>
> **Regra que vale para as quatro:** branch por tarefa (`feat/pessoas/<assunto>`), PR pequeno, e nada de dado real de criança em lugar nenhum.

---

## 1 · Backend — o app FastAPI mínimo de pé

**Uma pessoa · ~1 aula**

### Objetivo

Criar `pessoas/backend/main.py`: a aplicação FastAPI que hoje não existe. Sem nenhuma rota de negócio — só o esqueleto correto.

### Por que importa

Tudo o que já está pronto (segurança, serviços, banco) é inalcançável por HTTP. Esta tarefa é o que transforma o projeto em algo que "roda", e é pré-requisito do deploy (tarefa 4).

### Passos

1. `main.py` na raiz de `backend/`, instanciando `FastAPI(title="MDCA — módulo pessoas")`.
2. **CORS restrito** à origem que vem de `settings.cors_origins_list` — nunca `["*"]`, mesmo em desenvolvimento (constituição §7).
3. **`/docs` e `/redoc` só fora de produção:** passe `docs_url=None, redoc_url=None` quando `settings.is_production`. Motivo: a documentação automática expõe o formato dos dados de criança.
4. **`ProxyHeadersMiddleware` confiando em exatamente um salto** (o proxy do provedor — Render, desde 2026-09-29). Sem isso, o IP do cliente vem de um cabeçalho que qualquer um forja, e o rate limit por IP da Fase 5 não vale nada.
5. Uma rota `GET /saude` devolvendo `{"status": "ok"}` — sem tocar no banco, porque ela vai ser usada para checar se o processo subiu.
6. Testes em `tests/test_main.py` com `TestClient`: `/saude` responde 200; com `ENVIRONMENT=production`, `/docs` responde 404.

### Pronto quando

`uvicorn main:app` sobe, `curl localhost:8000/saude` responde, `pytest` continua verde e `ruff check` passa.

### Não faça

Não crie rota de usuário, login ou projeto — elas dependem de decisões das outras tarefas e entram depois.

### Referência

`specs/001-cadastro-usuario-acesso/tarefas.md`, Fase 0 (dois últimos itens); `PADROES_TECNICOS.md` §2.

---

## 2 · Backend — token JWT e o hash dummy do login

**Uma pessoa · ~1 aula**

### Objetivo

Criar `app/core/jwt.py` (emitir e validar token) e a constante `HASH_DUMMY` em `app/core/security.py`. São as duas peças que faltam antes de existir rota de login.

### Por que importa

Sem elas, a rota de login não tem como ser escrita. E o `HASH_DUMMY` resolve um vazamento sutil: se o e-mail não existe e o sistema responde na hora, enquanto com e-mail existente demora o tempo do bcrypt, qualquer um descobre quais e-mails estão cadastrados só cronometrando as respostas.

### Passos

1. `jwt.py` com duas funções: `emitir_token(usuario_id) -> str` e `ler_token(token) -> int` (devolve o `sub`, ou levanta erro próprio se assinatura ou validade não baterem).
2. O payload tem **só `sub` e `exp`**. Nada de papéis dentro do token: eles são lidos do banco a cada requisição, porque revogar acesso precisa valer na hora.
3. `exp` vem de `settings.jwt_expires_minutes`; a assinatura, de `settings.jwt_secret`. Nada de valor fixo no código.
4. `HASH_DUMMY` em `security.py`: um hash bcrypt gerado uma vez, no import, com o mesmo custo dos hashes reais. O login vai comparar contra ele quando o e-mail não existir.
5. Testes: token emitido é lido de volta e devolve o mesmo id; token com assinatura trocada é recusado; token expirado é recusado (gere um com validade negativa); `verificar_senha("qualquer", HASH_DUMMY)` devolve `False` e leva tempo parecido com um hash real.

### Pronto quando

`pytest` verde e nenhuma das funções aceita um token que deveria recusar.

### Não faça

Não escreva a rota `/auth/login` nem as dependências de autorização: isso é a Fase 3 completa e depende também da tarefa 1.

### Referência

`specs/001-cadastro-usuario-acesso/plano.md` §4; `tarefas.md`, Fase 3.

---

## 3 · Frontend — a camada de API, independente das telas

**Uma pessoa · ~1 aula**

### Objetivo

Escrever, em TypeScript puro, o cliente HTTP e os tipos que **qualquer** tela vai usar: `frontend/src/api/cliente.ts` e `frontend/src/types/`.

### Por que importa, e por que não colide com a importação do Lovable

As telas que vierem do time do financeiro provavelmente trazem chamadas de API espalhadas dentro dos componentes — é o que essas ferramentas geram. Refatorar isso significa mover essas chamadas **para** uma camada como esta. Fazer a camada agora não atrapalha a importação: dá o alvo para onde a refatoração vai apontar.

Por isso, escreva tudo sem importar React. São funções e tipos; sobrevivem a qualquer decisão sobre o scaffold.

### Passos

1. `types/api.ts`: os dois envelopes do nosso contrato.
   - erro: `{ erro: { codigo: string; mensagem: string; detalhes: unknown[] } }`
   - página: `{ itens: T[]; total: number; pagina: number; tamanho: number }`
2. `api/cliente.ts`: uma função `requisitar<T>(caminho, opcoes)` que
   - monta a URL a partir de `import.meta.env.VITE_API_URL` + `/api/v1`;
   - manda `Authorization: Bearer <token>` quando houver token;
   - em erro, lê o envelope e levanta um `ErroDaApi` com `codigo`, `mensagem` e o status HTTP — a tela nunca deve ver um JSON cru;
   - trata `401` (sessão caiu) e `403` (sem permissão) como casos distintos, porque a interface reage diferente a cada um.
3. `types/dominio.ts`: os tipos das entidades que as specs já descrevem — `Usuario`, `Papel`, `Projeto`, `Ciclo`, `DiaAtividade`. Copie os campos das specs 001 e 002, não invente.
4. Um mock simples (`api/mock.ts` ou MSW, escolha sua) devolvendo dados fictícios nesses formatos, para as telas terem contra o que rodar antes das rotas existirem.
5. Teste com Vitest: erro do backend vira `ErroDaApi` com o código certo; resposta paginada é tipada; requisição sem token não manda o header.

### Pronto quando

`npm run build` e `npm test` passam, e nada dentro de `api/` ou `types/` importa React.

### Não faça

Não invente endpoint que a spec não descreve. Faltou algo para a tela? Isso vira pergunta na spec, não rota combinada no grupo.

### Detalhes que já estão decididos

Datas trafegam em UTC (ISO 8601) e são convertidas **só na exibição**. Paginação é `?pagina=&tamanho=`. Nada de `DELETE`: neste sistema, desativar é `PATCH` de status.

### Referência

`PADROES_TECNICOS.md` §2 (contrato de API) e §1 (stack do frontend); specs 001 e 002.

---

## 4 · Estrutura — subir o backend no Cloud Run (ambiente de staging)

> **Desatualizada desde 2026-09-29.** O backend saiu do Cloud Run para o **Render**: ativar o faturamento do Google exigiu depósito de R$ 150. Os passos abaixo ficam como registro do que foi planejado naquela aula; o procedimento válido é o `DEPLOY.md`. O que continua valendo: segredo nunca vai para o repositório, `DATABASE_URL_MIGRATIONS` nunca vai para o servidor de aplicação, e a região é N. Virginia.

**Uma ou duas pessoas · ~1 aula**

### Objetivo

Deixar o caminho de deploy pronto e documentado, e publicar o app assim que a tarefa 1 aterrissar. Hoje o sistema existe só na máquina de cada um.

### Por que importa

É o que permite o frontend apontar para uma URL de verdade, e o que revela cedo os problemas que só aparecem fora da máquina de quem escreveu (variável faltando, porta errada, timeout de banco).

### Passos

1. **Projeto no Google Cloud** com billing ativo, e as APIs Cloud Run, Artifact Registry e Secret Manager habilitadas.
2. **Segredos no Secret Manager**, nunca em variável de ambiente escrita à mão no painel: `DATABASE_URL`, `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`, `ENVIRONMENT`. A `DATABASE_URL_MIGRATIONS` **não** vai para o Cloud Run — migration não roda no servidor de aplicação.
3. **`Procfile`** em `pessoas/backend/`, porque o deploy usa buildpacks (sem Dockerfile):
   ```
   web: uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}
   ```
4. **Deploy** a partir de `pessoas/backend/`:
   ```bash
   gcloud run deploy mdca-pessoas --source . \
     --region us-east4 --max-instances 3 --allow-unauthenticated \
     --set-secrets DATABASE_URL=mdca-database-url:latest,JWT_SECRET=mdca-jwt-secret:latest
   ```
   - `us-east4` é a região decidida, do lado do banco.
   - `--max-instances 3` não é enfeite: o plano Free do Supabase tem 60 conexões no total, divididas com o time do financeiro.
   - `--allow-unauthenticated` aqui significa "sem a camada de IAM do Google" — a proteção é o nosso JWT mais o CORS restrito, que é o que a constituição exige. Um navegador não consegue autenticar via IAM.
5. **Conferir**: `GET /saude` responde pela URL pública, e `/docs` **não** responde, porque `ENVIRONMENT=production`.
6. **Documentar** os comandos e o que foi criado em `pessoas/docs/DEPLOY.md`, no mesmo formato dos runbooks que já existem — quem repetir isso em dois meses não vai lembrar.

### Pronto quando

A URL pública responde `/saude` e o `DEPLOY.md` permite alguém refazer tudo sem adivinhar nada.

### Se a tarefa 1 ainda não estiver pronta

Faça os passos 1, 2, 3 e 6 mesmo assim — nenhum depende do `main.py`. O deploy fica para o fim da aula ou para a próxima.

### Não faça

Não coloque segredo no `gcloud run deploy --set-env-vars`, nem no repositório. Não publique o frontend ainda: isso depende de como as telas do Lovable vão entrar.

### Referência

`PADROES_TECNICOS.md` §1 (região) e §6 (variáveis, pool e `--max-instances`); `specs/000-constituicao.md` §7.

---

## À parte: as telas que vieram do time do financeiro

Isso não é uma das quatro tarefas porque não é trabalho de código ainda — é levantamento, e sai melhor conversando.

**Quem:** um integrante do frontend, sentado com o time do financeiro. (O outro toca a tarefa 3, que não depende disto.)

**O que trazer de volta, por escrito:**

- Que ferramenta gerou as telas e qual stack saiu (versão de React, roteador, biblioteca de componentes, Tailwind ou não) — e se bate com a nossa (`PADROES_TECNICOS.md` §1).
- Onde estão as chamadas de API: dentro dos componentes, num hook, num arquivo só? É o tamanho da refatoração.
- Se alguma tela fala direto com o Supabase pela chave pública. **Se falar, isso não entra**: nosso acesso a dado passa pelo backend, com autorização e auditoria — o schema `pessoas` não é alcançável pela Data API, e não vai ser.
- Se tem regra de negócio escrita na tela (cálculo, validação, decisão de permissão). Anote quais: viram tarefa de backend, não sobem para produção no frontend.
- Quais telas são do domínio **deles** e quais são do nosso — não vamos importar tela de orçamento e nota fiscal.

**Como decidir depois:** com essa lista na mão, a escolha é entre importar as telas e refatorar, ou usá-las só como referência visual e reconstruir sobre a nossa camada. A resposta depende do tamanho da lista, e ninguém precisa decidir hoje.
