# 000 — Constituição do Projeto

> Princípios que **nunca mudam**, independentemente da spec, do time ou do prazo. Em caso de conflito entre uma spec e este documento, este documento vence — corrija a spec. Origem: `CONTEXTO_MDCA.md`, seções 7.1, 8.2, 11 e 13.

## 1. Proteção de dados é o requisito que mais restringe o projeto

O sistema trata dados de crianças e adolescentes em vulnerabilidade — categoria com proteção reforçada pela LGPD (art. 14) e pelo ECA.

**Proibido, sem exceção:**

- Usar dado real da MDCA em ambiente de desenvolvimento ou teste. Sempre dados fictícios gerados.
- Expor endpoint sem autenticação.
- Tornar bucket de arquivos público.
- Commitar `.env`, `env-vars.yaml`, credenciais ou dump de banco.
- Logar dado pessoal (nome, endereço, documento) em **log de aplicação** — stdout, exceções, log de request/response, Cloud Logging. Isso vale sem exceção.
- Ler conteúdo de atendimento psicossocial (`atendimento_conteudo`) por qualquer via que não seja o papel `psicologo` — **incluindo pela trilha de auditoria**. Auditar uma alteração nesse conteúdo registra só metadado (quem, quando); nunca o texto (RN08).

**Obrigatório:**

- Minimização: coletar só o que tem uso declarado pela ONG.
- Acesso restrito por papel, **verificado no backend** — nunca só no frontend.
- Trilha de auditoria em toda operação sensível (RN09).
- Revogação de acesso (RN04 do backlog/US-04) é efetiva **imediatamente**: toda rota autenticada confere `usuario.ativo` a cada requisição, não só na emissão do token.

> **Exceção deliberada, não contradição:** `log_auditoria.detalhes_json` (RN09) pode conter valor anterior/novo de campos pessoais de entidades não confidenciais (ex.: nome de uma criança) — é tabela de negócio, com RBAC e retenção equivalentes ao dado de origem, e existe exatamente para responder "quem alterou o quê". Isso é diferente de log de aplicação, que nunca contém PII. As duas regras acima não se contradizem — cada uma se aplica a um lugar diferente.

## 2. A especificação é a fonte da verdade

Não se abre PR de funcionalidade sem spec aprovada em `specs/`. Mudou o comportamento? Muda a spec primeiro. Fluxo: `spec.md` → `plano.md` → `tarefas.md` → código.

## 3. Ninguém é dono do próprio pedaço do banco

> Desde 2026-11-10 os dois módulos dividem o schema `public` (`../../CONTRATO-PROJETO-CICLO.md`, "Schema único"). O "pedaço" deixou de ser um schema e passou a ser a lista de tabelas em `backend/app/core/db.py::TABELAS_DO_MODULO`; o princípio abaixo continua o mesmo.

Toda mudança de schema é uma **migration Alembic nova**, revisada por PR. Migration já aplicada **nunca** é editada. Não usar `CREATE TABLE IF NOT EXISTS` no startup — sem migration versionada, dev/staging/produção divergem silenciosamente entre si, mesmo com um time pequeno.

O banco Postgres é compartilhado com o módulo financeiro (mesma instância, schemas separados: `pessoas` e `financeiro`). Este módulo só cria/altera tabela no schema `pessoas` — nunca no `financeiro`, mesmo que tecnicamente seja possível pela mesma conexão. `Projeto`/`Ciclo` são a exceção documentada: o financeiro referencia essas duas tabelas por chave estrangeira entre schemas, dentro do contrato descrito em `../../CONTRATO-PROJETO-CICLO.md`.

## 4. Registro nunca é excluído

Criança, família, funcionário ou voluntário **nunca são excluídos** do sistema — apenas desativados/desligados, com data e motivo registrados, podendo ser reativados (RN01, RN13). Isto vale para qualquer entidade futura com o mesmo padrão de ciclo de vida.

## 5. O sistema precisa sobreviver sem seus autores

O semestre acaba. Isso torna de primeira classe (não boas intenções):

- Exportação completa dos dados, em formato aberto, executável pela própria coordenação sem depender de ninguém do time técnico.
- Documentação de operação e transferência de contas de serviço para a MDCA (nunca em nome pessoal de aluno).
- Preferência pela solução óbvia — o código será lido pela equipe de 6 pessoas e depois, provavelmente, por ninguém do time original.

## 6. Segurança não se relaxa para destravar tarefa

Se um endpoint não funciona por causa de autenticação/autorização, corrige-se a autenticação — nunca se remove ou se contorna.

## 7. O que herdar do guia de referência vs. o que não herdar

A topologia (Cloudflare Pages + **Render** + Supabase + R2), deploy sem Dockerfile, configuração exclusivamente por variável de ambiente e `.gitignore` cobrindo segredos **são herdados** do guia do Prof. Filipo Novo Mór. O guia usava Google Cloud Run; o backend passou para o Render em 2026-09-29, porque ativar o faturamento do Google exigiu um depósito de R$ 150 e isso derrubou a premissa de camada gratuita permanente. O princípio herdado é a topologia e a disciplina de configuração, não o provedor — ver `docs/DEPLOY.md`.

Isso vale para **este módulo**. O módulo `financeiro` documentou hospedagem própria (Render ou Railway) e ainda não fechou entre Django e FastAPI — e não precisa fechar igual à nossa: o único recurso compartilhado entre os dois é a instância do Postgres. Ver `CONTEXTO_MDCA.md` §8.

**Não são herdados** três padrões do guia, por serem incompatíveis com dado sensível de criança:

| Padrão do guia | Substituído por |
|---|---|
| `--allow-unauthenticated` + CORS `["*"]` | Autenticação obrigatória; CORS restrito à origem do Pages |
| Bucket R2 público | Bucket privado + URL assinada de curta duração |
| `CREATE TABLE IF NOT EXISTS` no startup | Migrations Alembic versionadas, revisadas por PR |

## 8. Convenções de nomenclatura e código

- Domínio nomeado em **português** (vocabulário do cliente); termos técnicos em inglês. Comentários e commits em português.
- Banco: tabelas no singular, snake_case; chave primária `id`; timestamps `criado_em`/`atualizado_em`.
- API: REST, recursos no plural e versionados (`/api/v1/criancas`), verbos HTTP padrão, erro em formato consistente.
- Branch por spec (`feat/NNN-nome-da-spec`); PR pequeno, com referência à spec, revisão obrigatória.
- Formatação é assunto de linter/formatter no CI — nunca de code review.
- Segredos só em variável de ambiente. Nenhuma credencial no repositório, nem em exemplo.

> Estas são as regras que não mudam. Bibliotecas específicas, contrato de API detalhado, CI e Definition of Ready/Done estão em `docs/PADROES_TECNICOS.md` — esse documento pode evoluir por PR normal.

## 9. Não inventar regra de negócio

Toda regra de negócio vem da elicitação com o cliente (registrada em `CONTEXTO_MDCA.md`) ou de uma spec aprovada. Caso não coberto é registrado como "Pergunta em aberto" — nunca é decidido por suposição do agente ou do desenvolvedor.

## 10. Personas são uma lista fechada

Toda spec referencia os papéis definidos em `docs/PERSONAS.md`. Não crie um papel de acesso novo (nem redefina um existente) dentro de uma spec de funcionalidade — isso é uma mudança de controle de acesso, e passa por `docs/PERSONAS.md` primeiro.
