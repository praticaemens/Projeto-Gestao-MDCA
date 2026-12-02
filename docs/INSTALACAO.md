# Tutorial de instalação

Sistema de gestão da ONG MDCA: cadastro de crianças, projetos e matrículas
(módulo de administração) e controle financeiro (módulo financeiro), com uma
interface única que reúne os dois.

Este tutorial cobre **Windows** e **Linux**. Depois de instalar, siga o
[Tutorial de teste](TESTE.md).

---

## Antes de instalar: o sistema já está no ar

Se o objetivo é apenas conferir a aplicação funcionando, não é preciso
instalar nada:

**https://projeto-gestao-mdca.pages.dev**

As contas de acesso estão no [Tutorial de teste](TESTE.md).

O passo a passo abaixo é para quem vai rodar o projeto na própria máquina.

---

## Como o projeto está organizado

| Pasta | O que é |
|---|---|
| `pessoas/backend` | **Módulo de Administração** — API de crianças, famílias, projetos, matrículas, frequência e psicossocial |
| `financeiro/backend` | **Módulo Financeiro** — API de lançamentos, orçamento, inventário, doações e prestação de contas |
| `mdca-telas` | Interface única, com os três portais (administrativo, financeiro, psicologia) |

Os dois módulos compartilham **um único banco PostgreSQL**, mas cada um tem a
sua própria cadeia de migrations. Esse detalhe é a causa do problema mais
comum da seção de solução de problemas.

---

## Pré-requisitos

| | Versão | Como conferir |
|---|---|---|
| Git | qualquer | `git --version` |
| Python | 3.12 ou mais novo | `python --version` (Windows) / `python3 --version` (Linux) |
| Node.js | 20 ou mais novo | `node --version` |
| Docker Desktop | qualquer | `docker --version` |

**Windows:** instale o [Git](https://git-scm.com/download/win), o
[Python](https://www.python.org/downloads/windows/) (marque **"Add Python to
PATH"** durante a instalação), o [Node.js](https://nodejs.org/) e o
[Docker Desktop](https://www.docker.com/products/docker-desktop/). Use o
**PowerShell** para todos os comandos.

**Linux (Debian/Ubuntu):**

```bash
sudo apt update
sudo apt install -y git python3 python3-venv python3-pip docker.io docker-compose-v2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo usermod -aG docker $USER   # saia e entre de novo para valer
```

---

## Passo 1 — Clonar o repositório

**Windows (PowerShell):**

```powershell
git clone https://github.com/praticaemens/Projeto-Gestao-MDCA.git
cd Projeto-Gestao-MDCA
git config core.hooksPath .githooks
```

**Linux:**

```bash
git clone https://github.com/praticaemens/Projeto-Gestao-MDCA.git
cd Projeto-Gestao-MDCA
git config core.hooksPath .githooks
```

> **A terceira linha não é opcional.** O Git não ativa hooks automaticamente.
> Sem ela, um `git add` distraído leva arquivos de senha para dentro do
> repositório — o que já aconteceu duas vezes neste projeto.

---

## Passo 2 — Subir o banco de dados

Na raiz do repositório, nos dois sistemas:

```
docker compose up -d
```

Sobe um PostgreSQL na porta 5432, com os schemas já criados, compartilhado
pelos dois módulos. Confira que subiu:

```
docker ps
```

Deve aparecer um contêiner chamado `mdca_postgres`.

> **Linux sem Docker.** Há um script que sobe um cluster equivalente sem
> exigir `sudo`:
> ```bash
> ./infra/postgres-local-sem-docker.sh
> ```

---

## Passo 3 — Módulo de Administração (`pessoas/backend`)

**Windows (PowerShell):**

```powershell
cd pessoas\backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
Copy-Item .env.example .env
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\python -m seeds.dados_ficticios
.\.venv\Scripts\uvicorn app.main:app --reload
```

**Linux:**

```bash
cd pessoas/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/python -m seeds.dados_ficticios
.venv/bin/uvicorn app.main:app --reload
```

Os valores de `.env.example` já servem para o ambiente local; não é preciso
editar nada.

O comando de seed popula o banco com dados fictícios: oito contas cobrindo
todos os papéis, 24 projetos, 42 crianças, famílias, matrículas e frequência.
Todo nome traz "Fictício" no sobrenome, de propósito, para que dado de teste
nunca seja confundido com dado real. É idempotente — executar duas vezes não
duplica nada.

> **Anote a senha.** O seed sorteia uma senha por execução e a exibe **uma
> única vez**, ao final. Ela não fica gravada em lugar nenhum. É com ela que
> você entra no sistema.

A API fica em **http://localhost:8000**. Confira abrindo
http://localhost:8000/saude — deve responder `{"status":"ok"}`.

**Deixe este terminal aberto** e abra um novo para o próximo passo.

---

## Passo 4 — Módulo Financeiro (`financeiro/backend`)

**Windows (PowerShell), em um novo terminal, na raiz do repositório:**

```powershell
cd financeiro\backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --reload --port 8001
```

**Linux:**

```bash
cd financeiro/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8001
```

> **O `JWT_SECRET` tem de ser o mesmo nos dois módulos.** Este módulo não
> emite token: ele valida o que o login do outro emitiu. Se os valores
> diferirem, o login funciona e o portal financeiro recusa tudo com 401 — um
> sintoma difícil de diagnosticar. Os dois `.env.example` já trazem o mesmo
> valor, então copiar os dois resolve.

> **São duas cadeias de migrations independentes.** Executar
> `alembic upgrade head` no módulo de administração **não** migra o
> financeiro. Cada módulo tem a sua própria tabela de versão dentro do mesmo
> banco. Esquecer este passo é a causa mais comum de telas vazias e erro 500.

A API fica em **http://localhost:8001**. Confira em
http://localhost:8001/saude.

**Deixe este terminal aberto** e abra um terceiro.

---

## Passo 5 — Interface (`mdca-telas`)

**Windows (PowerShell), na raiz do repositório:**

```powershell
cd mdca-telas
npm install
Copy-Item .env.example .env
npm run dev
```

**Linux:**

```bash
cd mdca-telas
npm install
cp .env.example .env
npm run dev
```

São **duas variáveis**, não uma: o login fica no módulo de administração e o
portal financeiro conversa com o próprio backend. Faltando qualquer uma, o
login não funciona, porque a tela chama os dois em sequência.

O endereço aparece no terminal, normalmente **http://localhost:5173**.

---

## Pronto

Três terminais abertos:

| Terminal | Serviço | Endereço |
|---|---|---|
| 1 | Módulo de Administração | http://localhost:8000 |
| 2 | Módulo Financeiro | http://localhost:8001 |
| 3 | Interface | http://localhost:5173 |

Abra o endereço da interface e siga o [Tutorial de teste](TESTE.md).

---

## Solução de problemas

| Sintoma | Causa e solução |
|---|---|
| **Erro de CORS no navegador** | Quase nunca é CORS de fato. Uma resposta **500** não passa pelo middleware e chega sem o cabeçalho, levando o navegador a culpar o CORS. Verifique o status na aba Network do DevTools, não a mensagem do console. |
| **Telas vazias ou erro 500 nas listagens** | Migration pendente. Confira as **duas** cadeias: `alembic current` em cada backend. |
| **`alembic` para na migration 0007** | Banco local criado antes de 06/10/2026 não tem a role `financeiro_app`; o PostgreSQL só executa os scripts de inicialização na primeira criação do volume. Use `docker compose down -v` para recriar do zero. |
| **`python` não é reconhecido** (Windows) | O Python não entrou no PATH. Reinstale marcando "Add Python to PATH", ou use `py -3` no lugar de `python`. |
| **`.\.venv\Scripts\...` não executa** (Windows) | Política de execução do PowerShell. Rode `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` nesse terminal. |
| **`docker compose` não encontrado** | Docker Desktop não está em execução (Windows) ou o pacote `docker-compose-v2` não foi instalado (Linux). |
| **`permission denied` no Docker** (Linux) | Falta o grupo: `sudo usermod -aG docker $USER` e entrar de novo na sessão. |
| **Porta 5432 já em uso** | Há outro PostgreSQL na máquina. Pare o serviço local, ou altere a porta no `docker-compose.yml`. |
| **Commit recusado por "credencial"** | É a trava do passo 1 funcionando. Não use `--no-verify`: remova o valor do arquivo. |

---

## Onde o sistema está hospedado

| Serviço | O que hospeda | Endereço |
|---|---|---|
| GitHub | Código dos dois módulos e da interface | https://github.com/praticaemens/Projeto-Gestao-MDCA |
| Cloudflare Pages | Interface publicada | https://projeto-gestao-mdca.pages.dev |
| Render | API do módulo de administração | https://projeto-gestao-mdca.onrender.com/saude |
| Render | API do módulo financeiro | https://mdca-financeiro.onrender.com/saude |
| Supabase | Banco PostgreSQL único, usado pelos dois módulos | https://supabase.com/dashboard |

Os serviços do Render ficam em plano gratuito e hibernam sem uso: a primeira
chamada depois de um tempo parado pode levar de 40 a 70 segundos, e as
seguintes voltam ao normal.
