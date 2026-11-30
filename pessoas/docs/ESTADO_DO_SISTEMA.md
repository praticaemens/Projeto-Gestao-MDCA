# Estado do sistema — módulo pessoas

> Retrato de **2026-10-29**: o que já foi construído no módulo de gestão de pessoas da MDCA, o que cada parte faz e o que falta. Escrito para quem chega agora no time, para quem revisa o trabalho e para quem vai manter o sistema depois do semestre. Para o *porquê* de cada regra, as fontes continuam sendo `../CONTEXTO_MDCA.md`, `../specs/` e `PADROES_TECNICOS.md`; este documento é o mapa do que existe.

## Atualização de 2026-11-30 — leia isto primeiro

As seções abaixo são o retrato de 29/10 e continuam valendo para o que descrevem. Desde então:

- **Schema único `public` (PR #25, 10/11):** as tabelas dos dois módulos saíram dos schemas `pessoas` e `financeiro` e dividem o `public`. A proteção que era o schema virou **RLS + GRANT por coluna** em toda tabela (migrations `0008_public` e `0009_telas_mdca`). O que é deste módulo está em `backend/app/core/db.py::TABELAS_DO_MODULO`.
- **Telas ligadas ao backend (spec 016, PRs #25, #26, #27, #29–#31):** crianças, calendário, pedidos de acesso, fichas, atendimentos, equipe do projeto e o portal financeiro dentro do app de pessoas. Permissões por nome em `app/auth/permissoes.py`; educador e psicólogo veem só os projetos de que são membros (`projeto_membro`).
- **Specs 003 a 006 integradas ao `public` (este PR):**
  - **Crianças e famílias (004):** a `crianca` é a das telas (0009), que ganhou `familia_id`. Novas `familia` e `responsavel` (0011). `POST`/`PATCH /criancas` passam a aceitar `familiaId` e a avisar **possível duplicidade** (409, confirma com `confirmarDuplicidade`). `GET /criancas/{id}` é a ficha completa: família, responsáveis ativos e matrículas — o educador vê a ficha das crianças dos seus projetos, **sem** família e responsáveis.
  - **Fila de espera (003, migration 0012):** candidato com dado mínimo, situação do CRAS, promoção a cadastro (cria a criança na família) e encerramento.
  - **Matrículas (005, migration 0013):** uma ativa por criança e ciclo, vagas com aviso, desligamento, transferência, rematrícula; CRAS pendente bloqueia (RN11); **desativar a criança nas telas encerra as matrículas ativas**.
  - **Frequência (006, migration 0014):** educadores do ciclo, sessões pela grade, chamada só de quem estava matriculado na data, momento do lançamento pelo banco, aviso de atraso, relatório.
  - Todas as tabelas novas com **RLS, GRANT por coluna, sem `DELETE`** (exceto `ciclo_educador`, conjunto reescrito) e **nada para a Data API nem para o financeiro** — conferido por teste.
- **Migrations:** `0009_telas_mdca → 0011 → 0012 → 0013 → 0014`. A `0010` fica livre de propósito: o financeiro tem uma `0010_leitura_equipe_financeiro` pendente; se ela entrar antes, a `0011` passa a apontar para ela.
- **Testes:** **397 passando** nesta branch (os da `main` e os das specs 003 a 006 juntos), com `ruff`, `alembic check` e `testa_privilegios` limpos.

## 1. Em poucas linhas

- O **backend** (FastAPI + Postgres) tem autenticação, perfis de acesso, trilha de auditoria imutável, cadastro de usuários, parâmetros da organização e o cadastro de **projetos, ciclos anuais e grade semanal**. São 14 rotas de API e **271 testes automatizados passando**. A escrita de projetos, ciclos e grade vem com o PR #1/#12 (Henrique), como combinado no PR #17.
- O **frontend** (React + TypeScript) está publicado e tem 5 telas: login, painel, projetos, pessoas e acessos, e perfil.
- O **banco** está na migration `0007`, com 11 tabelas no schema `pessoas` e proteções no próprio banco: ninguém apaga pessoa, ninguém edita a auditoria e a aplicação não forja datas.
- As specs **001** (usuários, acesso e auditoria) e **002** (projetos e ciclos) estão implementadas no backend: a 001 neste PR, e a escrita da 002 no #1/#12. As specs **003 a 006** (fila, crianças, matrículas e frequência) estão nos PRs #18 e #19.
- **Onde está cada coisa:** a `main` (e o que está publicado) tem a parte de leitura e desativação. As rotas de **escrita** (criar e editar) estão na branch `feat/pessoas/001-002-rotas-de-escrita`, aguardando PR.

## 2. Como o sistema está montado

```
Navegador ──► Frontend (Cloudflare Pages)
                 │  HTTPS + token JWT no cabeçalho
                 ▼
             Backend pessoas (Render, virginia) ──► Postgres (Supabase, us-east-1)
                                                     ├─ schema pessoas     (deste módulo)
             Backend financeiro (outro time) ───────►└─ schema financeiro  (do outro time)
```

| Peça | Tecnologia | Onde roda |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, TanStack Query | `https://projeto-gestao-mdca.pages.dev` |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic | `https://projeto-gestao-mdca.onrender.com` (staging) |
| Banco | PostgreSQL 17 | Supabase, um projeto só, compartilhado com o financeiro |

- **Dois módulos, um banco, dois schemas.** O módulo pessoas é dono do schema `pessoas`; o financeiro, do `financeiro`. O único ponto de contato é a leitura de `projeto` e `ciclo` pelo financeiro, descrita em `../../CONTRATO-PROJETO-CICLO.md`.
- **Login único.** O financeiro não tem tela de login própria: ele aceita o token emitido por este módulo.

## 3. O que o backend faz

### 3.1 Login e sessão (spec 001)

- `POST /auth/login` recebe e-mail e senha e devolve um **token JWT** válido por 10 horas (um turno de trabalho), junto com nome e papéis da pessoa.
- **A mensagem de erro é sempre a mesma** — senha errada, e-mail inexistente e conta desativada respondem igual. Assim o login não vira um jeito de descobrir quem trabalha na ONG.
- **Tempo de resposta também é igual:** quando o e-mail não existe, o sistema compara a senha com um hash descartável, gastando o mesmo tempo de um login real.
- **Limite de tentativas:** 6 por e-mail e 30 por IP a cada 10 minutos. Depois disso, `429`. O contador fica no banco (não some quando o servidor reinicia), e o IP é lido de forma que um atacante não consegue falsificar.
- **Revogação imediata:** o token só carrega o id da pessoa. A cada requisição o backend confere no banco se ela continua ativa e quais papéis tem. Desativou alguém, a pessoa cai no próximo clique, mesmo com o token ainda dentro da validade.
- `GET /auth/eu` responde quem está logado; o frontend usa para saber se a sessão continua valendo.

### 3.2 Perfis de acesso (RBAC)

Quatro papéis, lista fechada (`PERSONAS.md`): `admin`, `coordenacao`, `educador`, `psicologo`. Uma pessoa pode ter mais de um. **Quem autoriza é sempre o backend**; o frontend só esconde o que daria erro de qualquer jeito.

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Organização | edita | lê | lê | lê |
| Usuários e papéis | cria, edita, revoga | lê | — | — |
| Trilha de auditoria | lê | lê | — | — |
| Projetos, ciclos e grade | cria, edita, desativa | cria, edita, desativa | lê | lê |

### 3.3 Usuários e papéis (US-02, US-04)

- **Criar usuário** com nome, e-mail, senha inicial e papéis, numa transação só: se um papel não existir, nem o usuário fica criado.
- **E-mail normalizado:** guardado numa forma única (minúsculas, domínio em ASCII), para que `Ana@MDCA.org` e `ana@mdca.org` não virem duas contas. O banco recusa qualquer outra forma.
- **Senha:** mínimo de 12 caracteres, guardada só como hash bcrypt.
- **Conceder e revogar papel**, um de cada vez. O efeito vale na próxima requisição da pessoa.
- **Revogar acesso** é desativar (`ativo: false`), nunca excluir: o histórico e a autoria da pessoa na auditoria continuam.
- **Trava do último admin:** o sistema recusa desativar ou tirar o papel do último administrador ativo, mesmo com duas pessoas tentando ao mesmo tempo.
- **Primeiro admin:** criado por linha de comando (`python -m scripts.criar_admin`), porque pela API seria preciso já ser admin.

### 3.4 Organização (US-01)

- Uma linha só, a MDCA: nome, capacidade máxima de atendimento (150) e horário de funcionamento.
- Os **eixos de atuação** (educação, nutrição, apoio psicossocial) são uma tabela de vocabulário; a organização marca em quais atua.
- Todos leem; só `admin` edita. Toda edição vai para a auditoria.

### 3.5 Trilha de auditoria (US-03)

É a resposta para "quem alterou este cadastro, e quando?".

- **Toda escrita relevante grava um registro** com quem fez, a ação, o registro afetado, o momento e os campos alterados no formato **antes → depois**. A gravação acontece **na mesma transação** da alteração: não existe alteração sem auditoria, nem auditoria de algo que não aconteceu.
- **Imutável (RN14):** ninguém edita nem apaga um registro, nem o `admin`. Não existe rota para isso, e o banco também não deixa.
- **Data à prova de falsificação:** quem preenche o momento é o banco, não a aplicação.
- **Sigilo psicossocial (RN08):** quando a tabela de atendimento psicossocial existir, a auditoria dela guardará só o metadado, nunca o texto — o sistema descarta os detalhes dessa entidade automaticamente.
- **Senha nunca vai para a auditoria:** campos com nome parecido com `senha`, `token` ou `secret` são removidos antes de gravar.
- `GET /auditoria` lista do mais recente para o mais antigo, com filtros por tipo de registro, registro, autor e período.

### 3.6 Projetos, ciclos e grade semanal (spec 002, US-05 a US-08)

> Na `main` está a leitura e a desativação. A **escrita** (criar e editar projeto e ciclo, renovar, grade) é do PR #1/#12, do Henrique; as regras abaixo valem para as duas partes.

- **Projeto** é permanente (RN03): nome, tipo (`edital_externo`, `projeto_da_casa` ou `a_definir`), eixo e descrição. **Nunca é excluído** — é desativado e continua referenciável, inclusive pelo financeiro, anos depois.
- **Ciclo** é a edição anual de um projeto: ano, vigência, vagas e situação (`planejado`, `em_execucao`, `encerrado`). Nasce `planejado`. O banco recusa vigência invertida e vagas zero.
- **Renovação (RN04):** renovar é criar um ciclo novo **no mesmo projeto**, apontando para o ciclo anterior. A continuidade é essa referência, nunca o ano. O sistema recusa um ciclo que "renove" outro de outro projeto.
- **Grade semanal (RN12):** os dias e horários em que o ciclo acontece (segunda a domingo, numerados de 1 a 7 no padrão ISO). É gravada inteira de uma vez, auditada uma vez só. É a base para gerar as sessões de chamada na spec de frequência.
- Toda alteração trava a linha antes de ler o valor antigo, para que duas edições simultâneas não gerem uma auditoria errada.

### 3.7 Fronteira com o módulo financeiro

- A migration `0007` dá à role do financeiro leitura **somente** de `projeto` e `ciclo` (a superfície do contrato), das colunas `id, nome, email, ativo` de `usuario` — sem a senha — e dos papéis, que ele usa para autorizar com o mesmo login. Ela não lê nada de criança, família ou atendimento, e um teste confere isso.
- Pendente do contrato: a spec 002 trocou `projeto.eixo` (texto) por `eixo_atuacao_id`, e o financeiro ainda não tem leitura de `eixo_atuacao` nem registrou o aceite dessa mudança no contrato.
- O financeiro valida o mesmo token de login deste módulo.

### 3.8 Regras comuns a todas as rotas (contrato de API)

- Prefixo `/api/v1`, recursos em português no plural.
- **Erro sempre no mesmo formato:** `{"erro": {"codigo", "mensagem", "detalhes"}}`. O frontend reage pelo `codigo`.
- **Listas paginadas:** `?pagina=&tamanho=` (máximo 200), resposta `{"itens", "total", "pagina", "tamanho"}`.
- **Campos em camelCase** na resposta (`criadoEm`), em português.
- **Datas sempre em UTC** — garantido por conexão com o banco desde 2026-10-29.
- **Sem `DELETE` de pessoa ou projeto.** O único `DELETE` da API é o de papel de usuário.
- A documentação interativa (`/docs`) fica disponível em staging e desligada em produção.

### 3.9 Todas as rotas

| Rota | Quem usa | Na `main`? |
|---|---|---|
| `GET /saude` | qualquer um (verificação do servidor) | sim |
| `POST /auth/login`, `GET /auth/eu` | qualquer um / logado | sim |
| `GET /usuarios` | admin, coordenacao | sim |
| `PATCH /usuarios/{id}` (revogar/devolver acesso) | admin | sim |
| `POST /usuarios` | admin | branch |
| `POST /usuarios/{id}/papeis`, `DELETE /usuarios/{id}/papeis/{codigo}` | admin | branch |
| `GET /organizacao` | todos os papéis | branch |
| `PATCH /organizacao` | admin | branch |
| `GET /auditoria` | admin, coordenacao | branch |
| `GET /projetos`, `GET /ciclos`, `GET /eixos-de-atuacao` | todos os papéis | sim |
| `PATCH /projetos/{id}` (desativar/reativar) | admin, coordenacao | sim |
| Escrita de projetos, ciclos e grade | admin, coordenacao | PR #1/#12 (Henrique) |

"Branch" = `feat/pessoas/001-002-rotas-de-escrita`, ainda não mesclada na `main` nem publicada.

## 4. Banco de dados

| Migration | O que criou |
|---|---|
| 0001 | organização, eixos de atuação, usuário, papel, usuário↔papel, log de auditoria, limite de login (com os 4 papéis e os 3 eixos) |
| 0002 | privilégio restritivo por padrão: toda tabela nova nasce **sem `DELETE`** para a aplicação |
| 0003 | correção de nomes de restrições da organização |
| 0004 | e-mail normalizado garantido no banco; datas de criação e atualização só preenchidas pelo banco |
| 0005 | role de backup, somente leitura |
| 0006 | projeto, ciclo e grade semanal |
| 0007 | leitura do financeiro sobre projeto, ciclo, usuário (sem senha) e papéis |

**Proteções que estão no banco, e não só no código:**

- A aplicação conecta com uma role (`pessoas_app`) diferente da que cria as tabelas, e essa role **não consegue apagar** pessoa, projeto, ciclo nem auditoria. Só apaga em quatro tabelas de vínculo ou contador, e um teste falha se aparecer uma quinta.
- A aplicação **não consegue escrever** nas colunas de id e de data de criação e atualização, nem editar a auditoria.
- Toda tabela com `atualizado_em` tem um gatilho no banco que preenche a data.
- O schema `pessoas` fica fora da API pública automática do Supabase.

## 5. Frontend (na `main`, publicado)

| Tela | O que faz | Quem vê |
|---|---|---|
| Login | entra com e-mail e senha; mensagens diferentes para senha errada, excesso de tentativas e servidor fora do ar | todos |
| Painel | número de projetos, de projetos ativos e de pessoas com acesso | todos |
| Projetos | lista com busca, filtro por tipo, ordenação e desativar/reativar | todos; ação só admin e coordenação |
| Pessoas e acessos | lista de usuários com papéis, revogar e devolver acesso | admin e coordenação; ação só admin |
| Meu perfil | dados da própria conta | todos |

Regras do frontend: o token fica **só em memória** (recarregar a página pede login de novo, de propósito); é proibido `localStorage` e `console.log`; nenhum dado é inventado na tela — tudo vem da API; o visual usa o design system compartilhado com o financeiro.

As telas para as rotas novas (criar projeto e ciclo, grade, criar usuário, organização, consulta da auditoria) ainda não existem.

## 6. Ferramentas de operação

| Ferramenta | Para que serve |
|---|---|
| `seeds/dados_ficticios.py` | Popula o banco com dados **inventados**: 8 usuários (um de cada papel, um desativado), 24 projetos, 19 ciclos com renovação encadeada, 25 dias de grade. Recusa produção sempre. |
| `scripts/criar_admin.py` | Cria o primeiro administrador. |
| `scripts/valida_ambiente.py` | Confere o `.env` sem mostrar nenhum valor. |
| `scripts/testa_privilegios.py` | Confere, pelo catálogo do banco, que as proteções da seção 4 estão de pé. |
| `scripts/inventario_seguranca.py` | Inventário de segurança do ambiente. |
| `infra/backup/` | Backup diário cifrado do schema `pessoas` e teste de restauração. **Pronto, mas desligado** até alguém configurar o armazenamento (`BACKUP.md`). |
| `.githooks/pre-commit` | Recusa commit que contenha credencial. Ative com `git config core.hooksPath .githooks`. |

## 7. Qualidade

- **271 testes** no backend, rodados contra um Postgres 17 real e descartável. Cobrem cada permissão negada, cada escrita gerando auditoria, a ausência de exclusão, a revogação imediata, o limite de tentativas e casos de concorrência real entre sessões.
- **20 testes** no frontend.
- Lint limpo (`ruff` e `eslint`), `alembic check` sem diferença entre o código e o banco, e a checagem de privilégios do banco toda OK.
- O projeto passou por várias rodadas de **revisão adversarial**; cada correção tem um teste, conferido por mutação (desfazer a correção faz o teste falhar).

Como rodar localmente: `RETOMADA.md`, seção "Montando o ambiente".

## 8. Linha do tempo

| Data | Entrega |
|---|---|
| 03/09 a 16/09 | Constituição, spec 001, esqueleto do backend, migrations 0001 a 0005, segurança fundacional, backup |
| 22/09 | Spec 002 e migration 0006 (projetos e ciclos); superfície enviada ao financeiro |
| 27/09 a 29/09 | Esqueleto do frontend, design system, telas lendo do banco, dados fictícios; backend passa do Cloud Run para o Render |
| 30/09 | API publicada: login, rate limit, RBAC, rotas de leitura e desativação |
| 05/10 a 06/10 | Remoção dos arquivos com credencial e trava contra repetir; migration 0007 e autenticação do financeiro |
| 06/10 a 08/10 | Rotas de escrita das specs 001 e 002 (branch `feat/pessoas/001-002-rotas-de-escrita`) |
| 20/10 | Suíte completa rodada: 298 testes passando, com a 0007 |
| 29/10 | Datas em UTC, trava de `DELETE` por catálogo, spec 004 em rascunho, este documento |

## 9. Situação por história (Jira, projeto SCRUM)

| História | Situação |
|---|---|
| US-01 Organização (SCRUM-24) | backend pronto na branch; falta tela |
| US-02 Usuários e perfis (SCRUM-25) | backend pronto na branch; falta tela de criação |
| US-03 Auditoria (SCRUM-26) | backend pronto na branch; falta tela |
| US-04 Entrada e saída de usuários (SCRUM-34) | revogação pronta na `main`; falta só a sinalização de inatividade, que depende do cliente definir o prazo |
| US-05 a US-08 Projetos, ciclos, renovação e grade (SCRUM-28, 37, 38, 39) | leitura na `main`; escrita no PR #1/#12 (Henrique) |
| US-40 Dados fictícios (SCRUM-55) | pronto para as tabelas atuais; cresce a cada spec |
| US-12, US-13, US-15 Família, criança, desativação (SCRUM-32, 33, 35) | backend no PR #18; spec aguardando aprovação |

## 10. O que falta

**Para fechar o que já foi feito**
- Ordem de merge combinada no PR #17: #17 → #1 → #18 → #19 → #12 (a migration do #12 é renumerada para depois da 0011).
- CI no GitHub Actions (há uma branch em andamento, `feat/CI`).
- Ligar o backup (bucket no R2 e segredos no GitHub) e fazer o primeiro teste de restauração.
- Trocar as credenciais que ficaram no histórico do Git em 22/09.

**Decisões que dependem da MDCA** (sem resposta, o sistema segue o caminho mais restritivo)
- Terceiro tipo de projeto; dois ciclos no mesmo ano; nome de projeto único; desativação de projeto com data e motivo.
- Transições permitidas de situação do ciclo.
- Prazo de inatividade que sinaliza uma conta para revisão.
- As perguntas em aberto da spec 004 (o que o educador vê, endereço, parentesco, campos da ficha).

**Próximas specs do backend**, na ordem de dependência: 003 a 006 implementadas nos PRs #18 e #19 → 007 psicossocial → benefícios, consentimento, RH e exportação completa.
