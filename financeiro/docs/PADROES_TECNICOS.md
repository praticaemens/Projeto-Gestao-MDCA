# Padrões técnicos — módulo financeiro

> Escrito junto com o esqueleto, em 2026-09-30. **Cada linha aqui é revisável por este time** — o `CLAUDE.md` da raiz diz que cada módulo decide a própria stack. O que está fixado é o que o `CONTRATO-PROJETO-CICLO.md` prende, e mais nada.

## 1. Stack

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | Python 3.12 | Mesma do outro módulo; o `PYTHON_VERSION` do Render precisa bater com ela |
| Framework | **FastAPI** | **Decidido em 2026-10-02.** Era "Django ou FastAPI, em aberto" desde o documento E1; fechado em FastAPI, mesma escolha do módulo pessoas. Ganha-se: um padrão só de rota, erro e teste nos dois backends, e quem ajuda num ajuda no outro |
| ORM | SQLAlchemy 2.x + Alembic | Versões idênticas às de `pessoas` de propósito: os dois falam com o mesmo Postgres, e driver de versão diferente é bug que ninguém vai procurar ali |
| Config | `pydantic-settings` | Um `Settings` só, nunca `os.environ` espalhado |
| Hospedagem | Render, região **`virginia`** | Do lado do banco. `oregon`, que é o padrão do painel, soma ~70 ms **por consulta** — ver `../../pessoas/docs/PADROES_TECNICOS.md` §1 |
| Banco | Supabase compartilhado, schema `financeiro` | Um projeto, dois schemas |

## 2. Contrato de API — o mesmo do outro módulo

Os dois backends servem **o mesmo frontend**. Divergir aqui obriga a tela a tratar dois formatos:

- Prefixo `/api/v1`, recursos no plural e em português: `/api/v1/lancamentos`.
- Erro sempre no envelope `{"erro": {"codigo", "mensagem", "detalhes"}}` — já implementado em `app/main.py`. O cliente reage pelo `codigo`, nunca pela mensagem.
- Lista no envelope `{"itens", "total", "pagina", "tamanho"}`, com `?pagina=` e `?tamanho=`.
- Campos da resposta em `camelCase`; parâmetros de query em `snake_case`.
- Datas em UTC, ISO 8601.
- `GET`, `POST`, `PATCH`. `DELETE` é exceção que a spec justifica.

## 3. Como este módulo autentica — **decidido em 2026-10-06: opção B**

O login é **um só** para o sistema inteiro, e ele mora no módulo pessoas: as tabelas `usuario`, `papel` e `usuario_papel` estão no schema `pessoas`, e é o backend de lá que emite o JWT. Este módulo precisa então descobrir *quem* é o portador de um token que ele não emitiu. Há dois caminhos, e eles têm custos diferentes:

**Opção A — perguntar ao módulo pessoas.** A cada requisição autenticada, este backend chama `GET /api/v1/auth/eu` no backend de pessoas, repassando o mesmo `Authorization` que recebeu, e usa a resposta (`id`, `nome`, `email`, `papeis`).

- A favor: não precisa do `JWT_SECRET`, não precisa ler tabela nenhuma de `pessoas`, e a revogação de acesso continua imediata de graça. Não mexe no contrato.
- Contra: uma chamada HTTP extra por requisição, para um serviço que **dorme** no plano gratuito — a primeira chamada depois de 15 min ociosos leva de 30 a 60 s. Cachear a resposta reduz isso, mas enfraquece a revogação imediata na mesma medida.

**Opção B — validar o token aqui.** Este backend conhece o `JWT_SECRET` e valida a assinatura sozinho, e lê `pessoas.usuario`/`usuario_papel`/`papel` direto no banco para conferir `ativo` e papéis.

- A favor: sem chamada HTTP, sem depender do outro serviço estar acordado. Revogação continua imediata.
- Contra: **os dois pontos precisam de acordo formal.** Compartilhar o `JWT_SECRET` significa que um vazamento de um lado compromete o outro; e ler `pessoas.usuario` **amplia a superfície do contrato**, que hoje permite apenas `pessoas.projeto` e `pessoas.ciclo`. Mudança no `CONTRATO-PROJETO-CICLO.md` exige PR revisado por alguém de cada time.

**Decidido: opção B.** O fator foi o *cold start* do plano gratuito do Render: na opção A, a primeira requisição do dia empilharia dois despertares de 30 a 60 s, e o portal financeiro cairia junto sempre que o backend de pessoas caísse — por um motivo que não é dele.

O que já está feito do lado de pessoas (migration `0007`, aplicada no Supabase em 2026-10-06):

- role **`financeiro_app`** com `USAGE` em `pessoas` e `SELECT` em `projeto` e `ciclo`;
- `SELECT` **por coluna** em `pessoas.usuario` — só `id`, `nome`, `email`, `ativo`. **`senha_hash` está fora**, e há asserção de catálogo que falha se alguém conceder;
- `SELECT` em `usuario_papel` e `papel`;
- nenhuma escrita, e nada de `log_auditoria`, `organizacao`, `eixo_atuacao` ou `limite_login`.

**Implementado em 2026-10-06**, deste lado:

- [x] `app/auth/jwt.py` — valida com `algorithms=["HS256"]` fixo (sem a lista, a biblioteca aceita o algoritmo declarado dentro do próprio token) e lê só o `sub`. Nunca levanta por token ruim: expirado, assinado com outra chave ou lixo são todos 401.
- [x] `app/auth/dependencies.py` — com o `sub`, uma consulta a `pessoas.usuario` + `usuario_papel` + `papel`. 401 se `ativo = false` ou se o usuário não existe; `exige_papeis(...)` devolve 403. **Lê a cada requisição, sem cache** — é o que mantém a revogação de acesso imediata também aqui.
- [x] `GET /auth/eu` — diz quem o serviço acha que você é e as permissões calculadas (substituiu as rotas `projetos-disponiveis`/`ciclos-disponiveis` do esqueleto; projetos agora vêm em `GET /projetos`, com os totais financeiros).
- [x] 19 testes, verificados por mutação: tirar a checagem de `ativo`, desligar a verificação de assinatura ou liberar `exige_papeis` derruba um teste cada.
- [ ] **`JWT_SECRET` nas variáveis do serviço no Render** — o mesmo valor do serviço de pessoas. **Enquanto não estiver lá, a autenticação responde 503** com código `servico_sem_configuracao`, nomeando a variável; `/saude` continua de pé.
- [x] Papéis deste módulo em `financeiro.acesso_usuario` (`tesouraria`, `diretoria`, `admin`), somados aos de `pessoas.papel` em `app/auth/permissoes.py` — tabela em `docs/API.md`. O papel "Coordenador de projeto" do E1 ainda não existe: restringir alguém aos próprios projetos depende de `responsavel` em `pessoas.projeto` (pergunta em aberto #2 do contrato).

### Duas decisões de implementação que valem saber

**Nenhum model SQLAlchemy para `pessoas.usuario`.** A consulta é SQL cru. Um model declarado no `Base` deste módulo entraria no `target_metadata` do Alembic, e o autogenerate passaria a querer **criar** `pessoas.usuario` — uma migration do financeiro mexendo no schema do outro time. O filtro de `migrations/env.py` já barraria, mas depender de duas camadas para evitar acidente desse tamanho é pouco.

**`JWT_SECRET` é opcional na configuração**, ao contrário do módulo pessoas, onde é obrigatória. Se fosse obrigatória aqui, o serviço não subiria sem ela — `/saude` cairia, o health check do Render falharia e o deploy seria revertido, com erro que não menciona JWT. Assim o serviço sobe e quem tenta autenticar recebe um 503 que nomeia a variável. Falha fechada, e diagnosticável.

O código de pessoas serve de referência direta: `pessoas/backend/app/auth/`.

## 4. Convenções

- Python: `snake_case` para função e variável, `PascalCase` para classe.
- Nome de domínio em português (`lancamento`, `rubrica`); nome técnico em inglês.
- Branch: `feat/financeiro/NNN-nome`. Commit em português, `tipo(escopo): descrição`.
- Antes do PR: `ruff check app/ tests/` e `pytest` limpos.

## 5. O que ainda não existe

- CI.
- Orçamento por projeto e alerta de estouro (E1, US 3/US 4) e inventário/patrimônio (E1, US 7 a 12): não há tela para eles ainda.
- Comprovante em R2/S3: hoje fica no Postgres (`financeiro.comprovante`, até 10 MB). Trocar mexe só nessa tabela e em `app/services/comprovantes.py`.
- Painel público de transparência (E1, US 15).
