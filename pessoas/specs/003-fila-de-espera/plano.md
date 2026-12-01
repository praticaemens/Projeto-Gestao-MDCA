# 003 — Plano técnico: Fila de Espera

> Rascunho junto com a spec. As decisões gerais (BIGINT identity, `VARCHAR` + `CHECK`, `TIMESTAMPTZ` UTC, `atualizado_em` por trigger, privilégio por coluna, auditoria na mesma transação) vêm de `../001-cadastro-usuario-acesso/plano.md` §1.

## 1. Tabela

```sql
CREATE TABLE pessoas.fila_espera (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome                   VARCHAR(200) NOT NULL,
    contato_responsavel    VARCHAR(200),
    projeto_interesse_id   BIGINT REFERENCES pessoas.projeto(id),
    entrou_em              DATE NOT NULL,
    aprovacao_externa      VARCHAR(20) NOT NULL DEFAULT 'nao_depende',
    aprovacao_externa_em   DATE,
    aprovacao_externa_obs  VARCHAR(500),
    status                 VARCHAR(20) NOT NULL DEFAULT 'aguardando',
    crianca_id             BIGINT REFERENCES pessoas.crianca(id),
    admitido_em            DATE,
    encerrado_em           DATE,
    motivo_encerramento    VARCHAR(500),
    criado_em, atualizado_em  -- padrão
    CHECK nome nao vazio,
    CHECK aprovacao_externa IN ('nao_depende','aguardando','aprovada','dispensada'),
    CHECK status IN ('aguardando','admitido','encerrado'),
    CHECK situacao: aguardando -> sem crianca e sem encerramento;
                    admitido   -> com crianca, com admitido_em e sem encerramento;
                    encerrado  -> sem crianca, com data e motivo (IS NOT NULL explícito)
);
UNIQUE parcial (crianca_id) WHERE crianca_id IS NOT NULL  -- uma criança vem de no máximo um candidato
INDEX (status, entrou_em)
```

- `contato_responsavel` é texto livre (telefone ou e-mail): é dado de quem ainda não é atendido, e o cliente pediu o mínimo.
- `aprovacao_externa_em` e `_obs` ficam livres em qualquer situação: a observação pode registrar o "não depende porque…".

## 2. Privilégios

`INSERT`/`UPDATE` por coluna em tudo menos `id`, `criado_em`, `atualizado_em`. Sem `DELETE`. `status` e `aprovacao_externa` entram em `COLUNAS_COM_DEFAULT_QUE_A_APLICACAO_ESCREVE` de `scripts/testa_privilegios.py`.

## 3. Serviço (`app/services/fila.py`)

- `criar_candidato`, `atualizar_candidato` (só os dados e a aprovação externa; `status` muda só por promover/encerrar);
- `promover(candidato_id, familia_id, data_nascimento, nome?, confirmar_duplicidade)`: trava a linha, exige `status = aguardando`, chama `criancas.criar_crianca` (a mesma regra de duplicidade e a mesma auditoria), grava `admitido` + `crianca_id`, audita `promover` com o id da criança;
- `encerrar(candidato_id, data, motivo)`: exige `aguardando`;
- `pendencia_externa(db, crianca_id) -> bool`: usada pela spec 005 para o bloqueio da RN11.

## 4. Rotas (`app/routers/fila.py`)

| Rota | Faz |
|---|---|
| `GET /fila-espera?status=&projeto_id=&busca=&pagina=&tamanho=` | Lista por `entrou_em`, com `diasDeEspera` |
| `POST /fila-espera` | Registra |
| `GET /fila-espera/{id}` | Um candidato |
| `PATCH /fila-espera/{id}` | Edita dados e situação externa |
| `POST /fila-espera/{id}/promover` | Cria a criança e admite; responde `{candidato, crianca, pendenciaExterna}` |
| `POST /fila-espera/{id}/encerrar` | Encerra com data e motivo |

`diasDeEspera`: até hoje para quem aguarda; até `admitido_em` ou `encerrado_em` para os demais. **(implementação)** `admitido_em` virou coluna própria: calcular pela `atualizado_em` faria qualquer edição posterior (resolver o CRAS) mudar o tempo de espera.
