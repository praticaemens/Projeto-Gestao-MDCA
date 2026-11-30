# 004 — Plano técnico: Cadastro de Crianças, Famílias e Responsáveis

> Como `spec.md` vira schema e rota. **Rascunho junto com a spec** — só vale depois que ela for aprovada. Implementado na branch `feat/pessoas/004-criancas-familias` em 2026-10-29; os ajustes que a implementação trouxe estão marcados com **(implementação)**. As decisões gerais (chave `BIGINT` identity, `VARCHAR` + `CHECK` no lugar de `ENUM`, `TIMESTAMPTZ` em UTC, `atualizado_em` por trigger, privilégio por coluna, auditoria na mesma transação) estão em `../001-cadastro-usuario-acesso/plano.md` §1 e `../002-projetos-e-ciclos/plano.md` §1 e valem aqui sem repetição.

## 1. O que é próprio desta spec

É a **primeira tabela com dado pessoal de criança**. Três consequências práticas, todas já previstas na `docs/PADROES_TECNICOS.md` §1 e §8:

- `DELETE` não concedido em nenhuma das três tabelas — o default de privilégio da migration 0002 já garante, e o teste de catálogo com allowlist (§3) confere.
- Conferir, como item de Done, que `pessoas` continua fora da Data API do Supabase e que `anon`/`authenticated` seguem sem `USAGE` no schema.
- Nenhum `GRANT` para a role do financeiro. O contrato só cobre `projeto` e `ciclo`.

## 2. Modelo de dados

### 2.1 `familia`

```sql
CREATE TABLE pessoas.familia (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome_referencia  VARCHAR(200) NOT NULL,
    endereco         VARCHAR(300),
    criado_em        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_familia_nome_referencia CHECK (length(btrim(nome_referencia)) > 0)
);
```

- `nome_referencia` é como a coordenação chama a família ("Família Souza", "Família da Dona Maria"). Não é dado de documento.
- `endereco` texto livre e opcional — pergunta em aberto #2 da spec. Virar estruturado depois é migration aditiva.
- Sem `ativo`: pergunta em aberto #5. Família nunca é excluída (sem `DELETE`), mas também não tem estado.

### 2.2 `responsavel`

```sql
CREATE TABLE pessoas.responsavel (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    familia_id          BIGINT       NOT NULL REFERENCES pessoas.familia(id),
    nome                VARCHAR(200) NOT NULL,
    parentesco          VARCHAR(50)  NOT NULL,
    telefone            VARCHAR(30),
    email               VARCHAR(320),
    ativo               BOOLEAN      NOT NULL DEFAULT TRUE,
    desativado_em       DATE,
    motivo_desativacao  VARCHAR(500),
    criado_em           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_responsavel_nome     CHECK (length(btrim(nome)) > 0),
    CONSTRAINT ck_responsavel_contato  CHECK (telefone IS NOT NULL OR email IS NOT NULL),
    CONSTRAINT ck_responsavel_situacao CHECK (
        (ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL)
        OR (NOT ativo AND desativado_em IS NOT NULL
            AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)
    )
);
```

- `ck_responsavel_contato` é o "forma de contato" da US-12 no banco, não só na API.
- `ck_responsavel_situacao` impede os estados sem sentido (inativo sem motivo, ativo com data de desativação). É o mesmo desenho da `crianca` abaixo.
- **(implementação)** O `motivo_desativacao IS NOT NULL` explícito não é redundante: `length(btrim(NULL)) > 0` dá `NULL`, e `CHECK` que dá `NULL` **passa**. Sem ele, inativo sem motivo entrava — o teste de constraint pegou.
- **(implementação)** `ck_responsavel_nome` acrescentado, igual ao de `crianca`.
- **(implementação)** Telefone validado na API: só dígitos, espaço e `+ ( ) . -`, com 8 a 15 dígitos. Texto como "ligar depois" não conta como forma de contato.
- `parentesco` texto livre — pergunta em aberto #3.
- `email` validado no serviço com `app.core.security.normalizar_email` (a mesma regra de `usuario.email`): uma regra de e-mail no sistema, não duas. Sem `UNIQUE`: dois irmãos adultos responsáveis podem dividir um e-mail.

### 2.3 `crianca`

```sql
CREATE TABLE pessoas.crianca (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    familia_id          BIGINT       NOT NULL REFERENCES pessoas.familia(id),
    nome                VARCHAR(200) NOT NULL,
    data_nascimento     DATE         NOT NULL,
    ativo               BOOLEAN      NOT NULL DEFAULT TRUE,
    desativado_em       DATE,
    motivo_desativacao  VARCHAR(500),
    criado_em           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_crianca_nome     CHECK (length(btrim(nome)) > 0),
    CONSTRAINT ck_crianca_situacao CHECK (
        (ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL)
        OR (NOT ativo AND desativado_em IS NOT NULL
            AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)
    )
);
```

- **Reativar limpa `desativado_em` e `motivo_desativacao`** (o `CHECK` exige). O histórico de cada desativação não se perde: está em `log_auditoria`, com antes/depois — que é exatamente o "quem fez o quê, quando" da RN09. Se a MDCA quiser ver "todas as vezes que esta criança saiu e voltou" como tela, a consulta é na auditoria filtrada por `entidade='crianca'`.
- **"Data no futuro" fica no serviço**, não num `CHECK` com `CURRENT_DATE` — o Postgres trata `CHECK` como imutável, e uma linha válida hoje não pode virar inválida amanhã. **(implementação)** A mesma checagem vale para `data_nascimento`, como sanidade de digitação. O servidor roda em UTC, que está à frente do horário de Brasília: o "hoje" do servidor nunca é anterior ao da coordenação, então nada legítimo é recusado.
- `familia_id` `NOT NULL`: a US-13 exige a família no cadastro. Sem ela, o "contato único e confiável" da US-12 não existe.

### 2.4 Índices

```sql
CREATE INDEX ix_responsavel_familia_id   ON pessoas.responsavel (familia_id);
CREATE INDEX ix_crianca_familia_id       ON pessoas.crianca (familia_id);
CREATE INDEX ix_crianca_data_nascimento  ON pessoas.crianca (data_nascimento);
```

O índice em `data_nascimento` serve à detecção de duplicidade (§4).

## 3. Privilégios

| Tabela | `pessoas_app` | Por quê |
|---|---|---|
| `familia` | `INSERT`/`UPDATE` em `nome_referencia, endereco` | Sem `DELETE` (RN01/constituição §4). `id` e carimbos de tempo são do banco. |
| `responsavel` | `INSERT`/`UPDATE` em `familia_id, nome, parentesco, telefone, email, ativo, desativado_em, motivo_desativacao` | Idem. |
| `crianca` | `INSERT`/`UPDATE` em `familia_id, nome, data_nascimento, ativo, desativado_em, motivo_desativacao` | Idem. |

Mesmo padrão da migration 0006: `REVOKE INSERT, UPDATE` da tabela e depois `GRANT` por coluna. `scripts/testa_privilegios.py` já cobre por catálogo coluna identity/`DEFAULT` não escrevível e trigger de `atualizado_em` presente — nada a acrescentar nele.

**Teste de catálogo (já existe, 2026-10-29):** `scripts/testa_privilegios.py` falha se a `pessoas_app` tiver `DELETE` em qualquer tabela do schema fora da allowlist `TABELAS_COM_DELETE` (`usuario_papel`, `limite_login`, `organizacao_eixo`, `dia_atividade`). As três tabelas desta spec ficam cobertas sem mudança nenhuma — e não podem entrar na allowlist.

## 4. Duplicidade (US-13)

- **Normalização do nome, no Python**: NFKD sem marcas de acento, `casefold()`, espaços colapsados. "José  da Silva" e "jose da silva" colidem.
- **Busca**: `SELECT ... WHERE data_nascimento = :data` (índice), e a comparação do nome normalizado é feita no serviço. O volume justifica: a capacidade é 150 crianças, e o número de crianças nascidas no mesmo dia é minúsculo. Sem extensão `unaccent` (exigiria `CREATE EXTENSION` no Supabase) e sem coluna derivada para manter em sincronia.
- **Contrato**: `POST /criancas` com possível duplicata responde **409** `possivel_duplicidade`, com `detalhes: [{"criancaId": <id>}]`. Reenviar com `confirmarDuplicidade: true` grava. Não é `UNIQUE`: homônimo nascido no mesmo dia existe.
- A mesma checagem vale para `PATCH` que mude nome ou data de nascimento.

## 5. Serviços e auditoria

`app/services/criancas.py`, mesmo desenho de `services/projetos.py`:

- `criar_familia`, `atualizar_familia`;
- `criar_responsavel`, `atualizar_responsavel`, `definir_situacao_responsavel(ativo, data, motivo)`;
- `criar_crianca(confirmar_duplicidade)`, `atualizar_crianca`, `desativar_crianca(data, motivo)`, `reativar_crianca`;
- toda alteração trava a linha (`FOR UPDATE`) antes de ler o "antes" da auditoria;
- toda escrita chama `registrar()` na mesma `Session`; nenhum serviço commita;
- `entidade` = `familia` | `responsavel` | `crianca`; `acao` = `criar` | `atualizar` | `desativar` | `reativar`;
- `detalhes` no formato `{campo: {antes, depois}}` só com o que mudou.

Nenhuma das três entidades é confidencial no sentido da RN08 — o conteúdo psicossocial vem na spec 007. `ENTIDADES_CONFIDENCIAIS` não muda.

## 6. Rotas

`app/routers/criancas.py`, sob `/api/v1`. Escrita: `exige_papeis("admin", "coordenacao")`. Leitura: `exige_papeis("admin", "coordenacao", "psicologo")` — **educador fora**, pergunta em aberto #1.

| Rota | Faz |
|---|---|
| `GET /familias?busca=&pagina=&tamanho=` | Lista paginada; `busca` no nome de referência |
| `POST /familias` | Cria |
| `GET /familias/{id}` | Família + responsáveis (ativos e inativos, ativos primeiro — **(implementação)**: a tela precisa achar o inativo para reativá-lo) + crianças (ativas e inativas) |
| `PATCH /familias/{id}` | Edita nome de referência e endereço |
| `POST /familias/{id}/responsaveis` | Cria responsável na família |
| `PATCH /responsaveis/{id}` | Edita; `ativo: false` exige `desativadoEm` e `motivoDesativacao` |
| `GET /criancas?ativo=&busca=&familia_id=&pagina=&tamanho=` | Lista paginada |
| `POST /criancas` | Cria; 409 `possivel_duplicidade` sem `confirmarDuplicidade` |
| `GET /criancas/{id}` | Criança + família + responsáveis ativos |
| `PATCH /criancas/{id}` | Edita dados; `ativo: false` exige `desativadoEm` e `motivoDesativacao`; `ativo: true` reativa |

Nenhum `DELETE`. Corpo de entrada com `extra="forbid"` (`EntradaDaApi`), como as rotas da spec 002.

**(implementação)** Detalhes do contrato que o plano não fixava:
- `POST /criancas` e `PATCH /criancas/{id}` respondem com o detalhe da criança (família + responsáveis ativos), igual ao `GET`.
- `busca` é substring sem diferença de caixa (`ILIKE`), com `%` e `_` tratados como texto. Acento ainda conta na busca (sem `unaccent`); na duplicidade, não.
- Códigos de erro: `familia_nao_encontrada`, `responsavel_nao_encontrado`, `crianca_nao_encontrada` (404); `possivel_duplicidade` (409, `detalhes: [{"criancaId"}]`); `familia_inexistente` (`familiaId` do corpo), `contato_obrigatorio`, `situacao_invalida`, `data_invalida`, `email_invalido` (422).
- Desativar e reativar são o mesmo `PATCH`. `desativadoEm`/`motivoDesativacao` sem `ativo: false` num cadastro ativo é 422; num cadastro já inativo, corrige data ou motivo (auditado como `atualizar`).
- A auditoria de criação confirmada como duplicata guarda `duplicidade_confirmada: [ids]` — quais cadastros a coordenação viu e mesmo assim gravou.

## 7. Migration

`0008_criancas_familias`, nesta ordem: `familia` → `responsavel` → `crianca` → índices → `REVOKE`/`GRANT` por coluna → triggers `tg_<tabela>_atualizado_em` nas três. Sem seeds na migration: criança é dado do cliente, não vocabulário. Os dados fictícios vão em `seeds/dados.py`.

## 8. O que fica para depois

- Matrículas e a seção "matrículas atuais e passadas" da criança (spec 005).
- Vínculo educador ↔ ciclo, e com ele a leitura restrita do educador (pergunta em aberto #1).
- Campos variáveis por projeto (US-14, Fase 2) e consentimento (EP-09).
