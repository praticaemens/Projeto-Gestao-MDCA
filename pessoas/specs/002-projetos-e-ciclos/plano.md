# 002 — Plano técnico: Projetos, Ciclos e Dias de Atividade

> Como `spec.md` vira schema. As decisões gerais (chave primária, tipos de status, timestamps, nomenclatura, "nunca excluir") já estão fixadas em `../001-cadastro-usuario-acesso/plano.md` §1 e valem aqui sem repetição — este documento só registra o que é próprio desta spec.

## 1. O que herda da spec 001, sem discussão

- `BIGINT GENERATED ALWAYS AS IDENTITY` como chave primária.
- `VARCHAR` + `CHECK` para status e tipo, nunca `ENUM` nativo (`projeto.tipo` precisa aceitar um valor novo sem `ALTER TYPE`).
- `TIMESTAMPTZ` em UTC; `criado_em DEFAULT now()`; `atualizado_em` mantido por **trigger** (`pessoas.definir_atualizado_em()`, criada na migration 0004), nunca por `onupdate` do ORM.
- **Privilégio por coluna** para `pessoas_app`: id e carimbos de tempo ficam fora do `GRANT`. O teste de catálogo (`scripts/testa_privilegios.py`) falha sozinho se isso for esquecido — foi escrito exatamente para as tabelas destas specs futuras.
- Auditoria por `services/auditoria.py::registrar`, na mesma transação da escrita.

## 2. Modelo de dados

### 2.1 `projeto`

```sql
CREATE TABLE pessoas.projeto (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome            VARCHAR(200) NOT NULL,
    tipo            VARCHAR(30)  NOT NULL,
    eixo_atuacao_id BIGINT       NOT NULL REFERENCES pessoas.eixo_atuacao(id),
    descricao       TEXT,
    ativo           BOOLEAN      NOT NULL DEFAULT TRUE,
    criado_em       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_projeto_tipo CHECK (tipo IN ('edital_externo', 'projeto_da_casa', 'a_definir'))
);
```

**`eixo_atuacao_id` em vez de `eixo` texto** — é a única divergência em relação ao contrato, e ele mesmo prevê essa saída. Motivo: `eixo_atuacao` já existe (spec 001) e é o vocabulário compartilhado; repetir o valor como texto aqui cria duas listas que divergem no dia em que alguém acrescentar um eixo. FK **escalar**, um eixo por projeto — nunca tabela de junção, que quebraria a promessa feita ao financeiro (ele tem `GRANT` nas colunas de `projeto`, não numa `projeto_eixo`).

**`responsavel_id` (US-05, migration 0008)** — `BIGINT REFERENCES pessoas.usuario(id)`, **nullable no banco** só porque já existiam projetos antes dela; a API exige o campo na criação e não deixa removê-lo (`null` explícito dá `422`; provisório, P-5b da spec). O serviço confere que a conta existe e está ativa, lendo-a com `FOR SHARE` — uma desativação concorrente da conta espera o projeto commitar, ou o projeto vê a conta já desativada (revisão do PR #12, D-12-4). Entra no `GRANT INSERT/UPDATE` por coluna de `pessoas_app`. O financeiro passa a ver a coluna (tem `SELECT` na tabela inteira) — registrado no contrato.

**Sem `UNIQUE (nome)` e sem `desativado_em`/`motivo`** — são perguntas em aberto da spec, e inventar aqui seria decidir regra de negócio por conta própria. Acrescentar depois é migration barata; tirar, não.

### 2.2 `ciclo`

```sql
CREATE TABLE pessoas.ciclo (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    projeto_id            BIGINT      NOT NULL REFERENCES pessoas.projeto(id),
    ano                   SMALLINT    NOT NULL,
    data_inicio           DATE        NOT NULL,
    data_fim              DATE        NOT NULL,
    vagas                 INTEGER     NOT NULL,
    status                VARCHAR(20) NOT NULL DEFAULT 'planejado',
    renovacao_de_ciclo_id BIGINT      REFERENCES pessoas.ciclo(id),
    criado_em             TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_ciclo_status    CHECK (status IN ('planejado', 'em_execucao', 'encerrado')),
    CONSTRAINT ck_ciclo_vigencia  CHECK (data_fim >= data_inicio),
    CONSTRAINT ck_ciclo_vagas     CHECK (vagas > 0),
    CONSTRAINT ck_ciclo_ano       CHECK (ano BETWEEN 2000 AND 2100),
    CONSTRAINT ck_ciclo_renovacao CHECK (renovacao_de_ciclo_id <> id)
);
```

- **`renovacao_de_ciclo_id` é auto-referência** (RN04): o ciclo aponta para o que ele continua. O `CHECK` impede o caso bobo de um ciclo renovar a si mesmo; ciclo de renovação em círculo (A → B → A) o banco não pega, e não vale uma tabela de fechamento transitivo — fica como checagem de serviço quando a rota existir.
- **Sem `UNIQUE (projeto_id, ano)`**: pergunta em aberto #1 da spec. Pode ser que a MDCA rode duas turmas do mesmo projeto no mesmo ano.
- **`ano BETWEEN 2000 AND 2100`** é sanidade de digitação, não regra de negócio (impede `ano = 20255`).

### 2.3 `dia_atividade`

```sql
CREATE TABLE pessoas.dia_atividade (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ciclo_id    BIGINT      NOT NULL REFERENCES pessoas.ciclo(id),
    dia_semana  SMALLINT    NOT NULL,
    hora_inicio TIME        NOT NULL,
    hora_fim    TIME        NOT NULL,
    criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_dia_atividade_dia_semana CHECK (dia_semana BETWEEN 1 AND 7),
    CONSTRAINT ck_dia_atividade_horario    CHECK (hora_fim > hora_inicio),
    CONSTRAINT uq_dia_atividade_ciclo_dia_hora UNIQUE (ciclo_id, dia_semana, hora_inicio)
);
```

- **`dia_semana` de 1 a 7, ISO 8601** (1 = segunda, 7 = domingo) — é o que `EXTRACT(ISODOW FROM data)` do Postgres devolve, então a geração de sessões da spec 004 compara sem conversão. Escrito aqui porque "0 ou 1 para segunda?" é exatamente o tipo de detalhe que vira bug silencioso.
- **Sem `atualizado_em`**: a linha é criada e apagada, não editada — mudar o horário é apagar e criar. Por isso esta é a única tabela desta spec **com** `DELETE` para a aplicação, e a única **sem** trigger.

### 2.4 Índices

```sql
CREATE INDEX ix_ciclo_projeto_id           ON pessoas.ciclo (projeto_id);
CREATE INDEX ix_ciclo_status               ON pessoas.ciclo (status);
CREATE INDEX ix_dia_atividade_ciclo_id     ON pessoas.dia_atividade (ciclo_id);
CREATE INDEX ix_projeto_eixo_atuacao_id    ON pessoas.projeto (eixo_atuacao_id);
```

Chave estrangeira sem índice é varredura sequencial toda vez que se lista "os ciclos deste projeto" — e é também o que faz um `DELETE` no pai travar a tabela filha.

## 3. Privilégios (o que a aplicação pode escrever)

| Tabela | `pessoas_app` | Por quê |
|---|---|---|
| `projeto` | `INSERT`/`UPDATE` em `nome, tipo, eixo_atuacao_id, descricao, ativo` | Sem `DELETE`: projeto nunca é excluído. Sem `id`, `criado_em`, `atualizado_em`: o "quando" é do banco. |
| `ciclo` | `INSERT`/`UPDATE` em `projeto_id, ano, data_inicio, data_fim, vagas, status, renovacao_de_ciclo_id` | Idem. |
| `dia_atividade` | `INSERT` em `ciclo_id, dia_semana, hora_inicio, hora_fim` + `DELETE` | `DELETE` explícito e justificado: a grade semanal é reescrita, não editada. |

O `DELETE` não é default desde a migration 0002 — aqui ele é concedido de propósito, como já acontece em `usuario_papel` e `limite_login`.

## 4. Superfície para o módulo financeiro

O contrato promete leitura de `projeto` e `ciclo`. Com a FK de eixo, entra também `eixo_atuacao`:

```sql
GRANT USAGE ON SCHEMA pessoas TO <role_do_financeiro>;
GRANT SELECT ON pessoas.projeto, pessoas.ciclo, pessoas.eixo_atuacao TO <role_do_financeiro>;
```

**Isto NÃO entra na migration desta spec**, por dois motivos: a role do financeiro ainda não existe, e conceder acesso ao dado de outro time é mudança de contrato, que exige o aceite registrado deles (`CONTRATO-PROJETO-CICLO.md`, "Histórico de mudanças"). Vira uma migration própria quando os dois lados assinarem — e o `GRANT` é por tabela, nunca `ON ALL TABLES IN SCHEMA pessoas`, que varreria `crianca` e `atendimento_conteudo` junto.

## 5. Serviços e auditoria

Mesmo desenho da spec 001, em `app/services/projetos.py`:

- `criar_projeto`, `atualizar_dados` (nome/tipo/eixo/descrição), `definir_ativo`, `criar_ciclo`, `atualizar_ciclo` (vigência, vagas e status, pela `TRANSICOES_DE_STATUS`), `definir_dias_atividade`, `listar_dias_atividade`; e, da US-05/06/07, `renovar_ciclo`, `listar_ciclos_do_projeto`, `encerrar_ciclos_vencidos`, `hoje_na_operacao`;
- toda escrita chama `registrar()` na **mesma transação** (`plano.md` da 001, §5), com `entidade` = `projeto` | `ciclo` (a grade de dias é auditada no `ciclo`, ver abaixo);
- nenhum serviço commita: quem chama faz um commit só;
- `definir_dias_atividade` substitui a grade inteira (`DELETE` + `INSERT` na mesma transação) e audita uma vez, como `acao = 'definir_dias_atividade'` sobre `entidade = 'ciclo'` (`entidade_id` = id do ciclo), com `{"antes": [...], "depois": [...]}` em `detalhes_json`; grade idêntica à atual não é regravada nem auditada (revisão do PR #1, D-1-3) — é o único lugar desta spec em que "substituir tudo" é o desenho certo, porque a grade é um conjunto, não linhas com vida própria.

## 6. Migration

`0008_responsavel_e_renovacao_unica` (US-05, US-07): `projeto.responsavel_id` + índice + `GRANT` por coluna. **Aplicar em produção antes do deploy do código** (ver `docs/DEPLOY.md`). A versão anterior também criava o índice `UNIQUE` parcial `uq_ciclo_renovacao_de_ciclo_id`; ele saiu na revisão do PR #12 (D-12-1): "renovado no máximo uma vez" é provisório (P-6) e fica só no serviço até a MDCA responder. O nome do arquivo ficou como estava.

`0006_projetos_e_ciclos`, nesta ordem (respeita FK): `projeto` → `ciclo` → `dia_atividade` → índices → `GRANT`/`REVOKE` por coluna → triggers de `atualizado_em` em `projeto` e `ciclo`. Sem seeds: projeto é dado do cliente, não vocabulário.

## 7. O que fica para depois

- `matricula` (spec 003/005), `sessao` e `presenca` (spec 004) — dependem de `crianca`.
- ~~Regra de transição de status do ciclo~~ — **entrou junto com a rota** (`PATCH /ciclos/{id}`): só para frente e um passo por vez, `planejado` → `em_execucao` → `encerrado`; voltar ou pular dá `409 transicao_de_status_invalida`. Ver `TRANSICOES_DE_STATUS` em `app/services/projetos.py`. **Comportamento provisório** até a resposta da pergunta P-1 da `spec.md`. Se a MDCA precisar reabrir um ciclo encerrado por engano, isso vira uma ação própria (com motivo auditado e aviso ao financeiro), não um PATCH de status.
- ~~Ciclo `encerrado` virar somente-leitura~~ — **entrou** (US-06): `PATCH /ciclos/{id}` e `PUT /ciclos/{id}/dias-de-atividade` dão `409 ciclo_encerrado`. A notificação ativa ao financeiro (pergunta #5 do contrato) continua em aberto.
- ~~Encerramento por data~~ — **entrou** (US-06): `services/projetos.py::encerrar_ciclos_vencidos`, rodado todo dia por `scripts/encerra_ciclos_vencidos.py` (workflow `pessoas-encerra-ciclos.yml`, desligado até alguém configurar o segredo). Ação de sistema (`usuario_id` NULL, acao `encerrar`). Encerra **só** ciclos `em_execucao` (provisório, P-9 da spec), no dia seguinte à `data_fim`, no fuso de Brasília (provisório, P-16). O script confere `SELECT current_user` e aborta se não for `pessoas_app`.
- ~~Renovação~~ — **entrou** (US-07): `POST /ciclos/{id}/renovar` (projeto vem do ciclo anterior) e a mesma regra em `POST /ciclos` com `renovacaoDeCicloId`: só ciclo `encerrado` (provisório, P-7), uma vez só (provisório, P-6). `FOR UPDATE` no anterior e, **depois do lock**, um `SELECT EXISTS` separado conferindo se alguém já o renova — statement novo, snapshot novo, enxerga o commit de quem segurava o lock. Sem índice único no banco: a regra é provisória e fica só no serviço (revisão do PR #12, D-12-1). Histórico em `GET /projetos/{id}/ciclos`, por `data_inicio, id`. Ciclo em círculo (A → B → A) fica impossível por construção: só se renova ciclo já encerrado, e o ciclo novo nasce `planejado`.
