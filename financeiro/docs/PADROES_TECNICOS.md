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

## 3. Como este módulo autentica — **decisão em aberto, bloqueia a primeira rota**

O login é **um só** para o sistema inteiro, e ele mora no módulo pessoas: as tabelas `usuario`, `papel` e `usuario_papel` estão no schema `pessoas`, e é o backend de lá que emite o JWT. Este módulo precisa então descobrir *quem* é o portador de um token que ele não emitiu. Há dois caminhos, e eles têm custos diferentes:

**Opção A — perguntar ao módulo pessoas.** A cada requisição autenticada, este backend chama `GET /api/v1/auth/eu` no backend de pessoas, repassando o mesmo `Authorization` que recebeu, e usa a resposta (`id`, `nome`, `email`, `papeis`).

- A favor: não precisa do `JWT_SECRET`, não precisa ler tabela nenhuma de `pessoas`, e a revogação de acesso continua imediata de graça. Não mexe no contrato.
- Contra: uma chamada HTTP extra por requisição, para um serviço que **dorme** no plano gratuito — a primeira chamada depois de 15 min ociosos leva de 30 a 60 s. Cachear a resposta reduz isso, mas enfraquece a revogação imediata na mesma medida.

**Opção B — validar o token aqui.** Este backend conhece o `JWT_SECRET` e valida a assinatura sozinho, e lê `pessoas.usuario`/`usuario_papel`/`papel` direto no banco para conferir `ativo` e papéis.

- A favor: sem chamada HTTP, sem depender do outro serviço estar acordado. Revogação continua imediata.
- Contra: **os dois pontos precisam de acordo formal.** Compartilhar o `JWT_SECRET` significa que um vazamento de um lado compromete o outro; e ler `pessoas.usuario` **amplia a superfície do contrato**, que hoje permite apenas `pessoas.projeto` e `pessoas.ciclo`. Mudança no `CONTRATO-PROJETO-CICLO.md` exige PR revisado por alguém de cada time.

**Nada foi decidido.** Enquanto não for, este módulo não expõe rota de domínio — só o `/saude`, que não precisa de autenticação.

## 4. Convenções

- Python: `snake_case` para função e variável, `PascalCase` para classe.
- Nome de domínio em português (`lancamento`, `rubrica`); nome técnico em inglês.
- Branch: `feat/financeiro/NNN-nome`. Commit em português, `tipo(escopo): descrição`.
- Antes do PR: `ruff check app/ tests/` e `pytest` limpos.

## 5. O que ainda não existe

- Modelo de dados e migrations — nada foi modelado; é o primeiro trabalho deste time.
- Autenticação (seção 3).
- Papéis próprios: o README cita Diretoria, Tesouraria, Coordenador e Admin, que **não** são os papéis do schema `pessoas` (`admin`, `coordenacao`, `educador`, `psicologo`). Como os dois convivem é parte da decisão da seção 3.
- CI.
