# Tarefas — 2026-10-01

Cinco tarefas que **não colidem** com a configuração de ambiente, que está sendo feita em paralelo (Render do financeiro, Cloudflare Pages, CORS). Nenhuma depende de painel de serviço nem de credencial de conta.

## Onde o projeto está hoje

A API do módulo pessoas **está publicada e funcionando**: `https://projeto-gestao-mdca.onrender.com`, em staging, lendo o Supabase com os dados fictícios do seed. Login, `/auth/eu`, `/usuarios`, `/projetos`, `/ciclos` e `/eixos-de-atuacao` respondem. O `/docs` está aberto (é staging) e é a melhor forma de explorar.

242 testes no backend, 16 no frontend, lint limpo nos dois.

Dos oito itens da lista ordenada do `RETOMADA.md`, **sobraram dois**: o backup (1) e a CI (8). Eles são as tarefas 1 e 2 abaixo.

---

## 1 · Backend — CI no GitHub Actions

**Uma pessoa · ~1 aula**

### Objetivo

Um workflow que roda a cada push e a cada PR: `ruff`, `alembic upgrade head`, `alembic check`, `pytest`, `scripts/testa_privilegios.py` e o grep que proíbe escrita direta em `log_auditoria`.

### Por que importa

Hoje **nada roda sozinho**. Tudo isso depende de alguém lembrar — e o momento em que ninguém lembra é exatamente o da semana apertada. É o item 8, o último da lista ordenada.

### Passos

1. `.github/workflows/pessoas-ci.yml`, disparado em `push` e `pull_request`, com `paths: ["pessoas/backend/**"]`.
2. Um Postgres efêmero como *service container*: `postgres:17` (a mesma versão do Supabase).
3. **Antes de tudo**, rodar `infra/postgres-init/01-schemas.sql` nesse banco. Sem ele não existem as roles `pessoas_app` e `pessoas_backup`, as migrations 0001 e 0005 falham nos `GRANT`, e a suíte se recusa a rodar por falta da marca `descartavel:`.
4. Exportar `DATABASE_URL` **e** `DATABASE_URL_MIGRATIONS` apontando para o **mesmo** banco efêmero, com usuários diferentes.
5. Os passos, nesta ordem: `ruff check` → `alembic upgrade head` → `alembic check` → `pytest` → `python -m scripts.testa_privilegios` → o grep.
6. O grep: falha se aparecer `INSERT INTO ... log_auditoria` ou `insert(LogAuditoria` fora de `app/services/auditoria.py`.
7. **Fixe as actions por SHA**, não por tag — `.github/workflows/pessoas-backup.yml` já faz isso e serve de exemplo. Tag é mutável; SHA não.

### Pronto quando

Um PR de teste mostra os seis passos verdes, e um PR que quebra de propósito uma regra (ex.: `ruff` com erro) mostra vermelho.

### Não faça

Não aponte o CI para o Supabase. Nunca. A suíte dá `TRUNCATE` em usuário e auditoria — por isso o `conftest.py` exige banco local marcado como descartável.

### Referência

`docs/PADROES_TECNICOS.md` §5 (que já lista os passos por ordem de valor), `backend/tests/conftest.py`, `.github/workflows/pessoas-backup.yml`.

---

## 2 · Backend/Infra — ensaiar a restauração do backup

**Uma pessoa · ~1 aula**

### Objetivo

Provar que o procedimento de restauração funciona, rodando ele inteiro **num Postgres local**. Sem tocar em conta de serviço nenhuma.

### Por que importa

O plano Free do Supabase **não faz backup**, e prometemos guarda de 20 anos. O script existe e nunca foi exercitado de ponta a ponta por outra pessoa — e backup que nunca foi restaurado não é backup, é esperança.

### Passos

1. Suba o Postgres local (`infra/postgres-local-sem-docker.sh`, ou `docker compose up -d` se tiver Docker) e popule com `python -m seeds.dados_ficticios`.
2. Gere um par de chaves `age` **de teste** (não é a chave de produção) e rode `infra/backup/backup_pessoas.sh` contra esse banco local.
3. Rode `infra/backup/testa_restauracao_pessoas.sh` e **anote tudo que travar**.
4. Confirme que o banco restaurado tem os 24 projetos, os 8 usuários do seed e a auditoria.
5. Escreva o que você encontrou em `docs/BACKUP.md`, na seção de restauração — inclusive os passos que o documento esquecia de mencionar.

### Pronto quando

Alguém que nunca viu o projeto consegue restaurar seguindo só o `BACKUP.md`, sem adivinhar nada.

### Não faça

Não gere nem use a chave `age` de produção. Não aponte nada disso para o Supabase.

### Referência

`docs/BACKUP.md`, `infra/backup/`. Atenção à nota sobre `pg_restore -l | grep -v ' SCHEMA - pessoas '` — o dump contém `CREATE SCHEMA` e, com `--exit-on-error`, a restauração para com zero tabelas.

---

## 3 · Backend — rotas de criação e edição de projeto e ciclo

**Uma ou duas pessoas · ~1 aula**

### Objetivo

Completar a spec 002: hoje só existe listar e desativar. Falta criar projeto, editar projeto, criar ciclo, editar ciclo e escrever a grade de dias.

### Por que importa

Sem isso o sistema é só leitura, e a coordenação não consegue cadastrar o ciclo de 2027 quando chegar a hora.

### Passos

1. Leia `specs/002-projetos-e-ciclos/spec.md` e `plano.md` **antes** de escrever qualquer coisa. Não invente campo.
2. `POST /api/v1/projetos`, `PATCH /api/v1/projetos/{id}` (nome, tipo, eixo, descrição), `POST /api/v1/ciclos`, `PATCH /api/v1/ciclos/{id}`.
3. Grade de dias: a tabela é **reescrita** (`DELETE` + `INSERT`), não editada linha a linha — é a única tabela da spec com `DELETE` para a aplicação, e o motivo está no model.
4. Permissões: `admin` e `coordenacao` escrevem; `educador` e `psicologo` só leem. Use `Depends(exige_papeis(...))`, igual ao que já existe.
5. **Toda escrita gera auditoria** pelo `services/auditoria.py::registrar`, na mesma transação.
6. Teste obrigatório para cada regra do banco: `data_fim >= data_inicio`, `vagas > 0`, `dia_semana` entre 1 e 7, e a unicidade de `(ciclo, dia, hora)`.

### Pronto quando

Dá para cadastrar um projeto novo, abrir um ciclo nele e montar a grade, tudo pelo `/docs`, e o `educador` leva 403 em todas as escritas.

### Não faça

Nenhuma rota de exclusão. RN01/RN03: projeto e ciclo não são excluídos — a role do banco nem tem `DELETE` neles.

### Referência

`app/routers/projetos.py` e `app/services/projetos.py` (o padrão já está lá), `specs/002-projetos-e-ciclos/`.

---

## 4 · Frontend — tela de detalhe do projeto

**Uma pessoa · ~1 aula**

### Objetivo

Clicar numa linha da lista de Projetos e ver o projeto com os ciclos dele.

### Por que importa

É a primeira tela que mostra uma relação entre duas entidades, e ela já tem API pronta: `GET /api/v1/ciclos?projeto_id=`. Não depende de nada que esteja sendo feito em paralelo.

### Passos

1. Leia `docs/GUIA_FRONTEND.md` §4 — os seis passos, com o código inteiro de exemplo. Siga literalmente na primeira vez.
2. Rota `/projetos/:id`, registrada em `src/rotas.tsx`, dentro do `Layout`.
3. Use o hook `useCiclos(projetoId)` que já existe em `src/api/projetos.ts`.
4. Mostre, por ciclo: ano, período, vagas e situação (use `STATUS_DE_CICLO` de `@/components/ui`, que já traduz `em_execucao` para "Em execução").
5. **Mostre a renovação**: quando `renovacaoDeCicloId` não é nulo, o ciclo é continuação de outro (RN04). Isso é informação de domínio, não enfeite.
6. Teste: lista carrega, 403 vira mensagem, projeto sem ciclo mostra estado vazio.

### Pronto quando

`npm run lint && npm test && npm run build` limpos, e a tela mostra os três ciclos de "Reforço escolar — Mathias Velho" encadeados.

### Não faça

Não crie botão de "novo ciclo" ainda — a rota é a tarefa 3. Não invente dado para a tela ficar bonita: o teste `semDadoMockado.test.ts` falha.

---

## 5 · Frontend — acessibilidade e os primitivos que faltam

**Uma pessoa · ~1 aula**

### Objetivo

Fechar a biblioteca de componentes e passar um pente de acessibilidade nas quatro telas que já existem.

### Por que importa

A ONG opera em teclado e em celular, durante a chamada. Acessibilidade conferida depois de vinte telas é refação; conferida com quatro, é ajuste.

### Passos

1. Porte o `SidePanel` do protótipo (clone de `github.com/GabrielVieira005/MDCA`, arquivo `mdca-telas/src/design-system/SidePanel.jsx` — o protótipo fica **fora** deste repositório, por isso o `MDCA/` está no `.gitignore`) para `src/components/ui/`, seguindo o checklist de `GUIA_FRONTEND.md` §6.
2. Troque o letreiro de texto da barra lateral pelo logo real (`mdca-telas/src/design-system/Logo.jsx` no mesmo clone; os arquivos de marca estao em `mdca-telas/public/` — hoje `favicon.svg`).
3. Navegue o sistema inteiro **só de teclado**, sem mouse. Todo controle precisa ser alcançável e ter foco visível.
4. Teste em 360 px de largura: nada de rolagem horizontal, nenhum texto cortado.
5. Rode o Lighthouse (aba Acessibilidade) nas quatro telas e corrija o que aparecer.
6. Confira que toda tabela tem `<th scope="col">` e que todo ícone sozinho tem `aria-label`.

### Pronto quando

Dá para logar, navegar e desativar um projeto sem tocar no mouse, e o Lighthouse não acusa erro de acessibilidade.

### Não faça

Não mexa em `src/estilos/tokens.css`, `componentes.css` nem `shell.css` — são cópia do design system do time do financeiro. O que for nosso vai em `nosso.css`.

---

## Se sobrar tempo, ou se alguém travar

**Escrever a spec 003 — cadastro de criança e família.** É o gargalo real da Fase 2: sem spec aprovada, ninguém pode começar, e é a maior parte do sistema. É trabalho de leitura e escrita, não de código.

Fonte: os dois `.docx` de requisitos e o `CONTEXTO_MDCA.md` §5.2 e §9.2. Modelo da spec em `CONTEXTO_MDCA.md` §11.4. Use os papéis de `docs/PERSONAS.md`, sem inventar ator novo.

Preste atenção em três coisas: **RN01** (criança nunca é excluída), **LGPD art. 14** (criança é sujeito de proteção reforçada) e o fato de o consentimento entrar como **metadado**, sem upload de arquivo no MVP (`CONTEXTO_MDCA.md` §14).

O que não for respondível pelos documentos vira **"Pergunta em aberto"** na spec — não vira suposição.
