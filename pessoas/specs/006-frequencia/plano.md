# 006 — Plano técnico: Frequência

> Rascunho junto com a spec. Padrões gerais em `../001-cadastro-usuario-acesso/plano.md` §1.

## 1. Tabelas

```sql
CREATE TABLE pessoas.ciclo_educador (
    ciclo_id    BIGINT NOT NULL REFERENCES pessoas.ciclo(id),
    usuario_id  BIGINT NOT NULL REFERENCES pessoas.usuario(id),
    criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (ciclo_id, usuario_id)
);

CREATE TABLE pessoas.sessao (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ciclo_id             BIGINT NOT NULL REFERENCES pessoas.ciclo(id),
    data                 DATE NOT NULL,
    hora_inicio          TIME NOT NULL,
    hora_fim             TIME NOT NULL,
    status               VARCHAR(20) NOT NULL DEFAULT 'prevista',
    motivo_cancelamento  VARCHAR(500),
    criado_em, atualizado_em,
    CHECK status IN ('prevista','cancelada'),
    CHECK hora_fim > hora_inicio,
    CHECK situacao: prevista -> sem motivo; cancelada -> motivo (IS NOT NULL explícito),
    UNIQUE (ciclo_id, data, hora_inicio)
);

CREATE TABLE pessoas.presenca (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sessao_id                   BIGINT NOT NULL REFERENCES pessoas.sessao(id),
    matricula_id                BIGINT NOT NULL REFERENCES pessoas.matricula(id),
    status                      VARCHAR(20) NOT NULL,
    registrado_por_usuario_id   BIGINT NOT NULL REFERENCES pessoas.usuario(id),
    criado_em, atualizado_em,
    CHECK status IN ('presente','falta','falta_justificada'),
    UNIQUE (sessao_id, matricula_id)
);
```

- **Momento do lançamento pelo banco (RN07).** `criado_em`/`atualizado_em` não estão no `GRANT` e o trigger preenche `atualizado_em`: a aplicação não consegue forjar "lancei no dia". O atraso é `criado_em::date - sessao.data`.
- **`ciclo_educador` com `DELETE`:** a lista de educadores é um conjunto reescrito, como `dia_atividade` — entra na allowlist `TABELAS_COM_DELETE`.
- **`sessao` e `presenca` sem `DELETE`:** sessão indevida é cancelada; presença errada é corrigida.

## 2. Serviço (`app/services/frequencia.py`)

- `definir_educadores(ciclo_id, usuario_ids)`: confere conta ativa com papel `educador`; audita antes/depois.
- `gerar_sessoes(ciclo_id)`: percorre `data_inicio..data_fim`, cria `(data, hora_inicio, hora_fim)` para cada dia cujo `isoweekday` está na grade, com `ON CONFLICT DO NOTHING`; audita a quantidade criada.
- `criar_sessao`, `cancelar_sessao`, `reativar_sessao`.
- `chamada(sessao_id)`: matrículas do ciclo com `data_entrada <= data` e (`data_saida` nula ou `> data`), com o status atual.
- `registrar_chamada(sessao_id, registros, autor)`: `INSERT ... ON CONFLICT (sessao_id, matricula_id) DO UPDATE`; recusa sessão futura, cancelada, ciclo encerrado e matrícula fora da lista; audita `registrar_chamada` na sessão com o diff por matrícula e o atraso.
- `relatorio(ciclo_id, de, ate, limite)`: contagens por matrícula e a sequência atual de `falta` (justificada interrompe? não: só não conta), ordenada pela data das sessões.

## 3. Rotas (`app/routers/frequencia.py`)

| Rota | Quem |
|---|---|
| `GET`/`PUT /ciclos/{id}/educadores` | admin, coordenacao |
| `GET /ciclos/{id}/sessoes?de=&ate=&status=` | admin, coordenacao, educador do ciclo |
| `POST /ciclos/{id}/sessoes/gerar` | admin, coordenacao |
| `POST /ciclos/{id}/sessoes` | admin, coordenacao |
| `PATCH /sessoes/{id}` | admin, coordenacao (`status`, `motivoCancelamento`) |
| `GET`/`PUT /sessoes/{id}/chamada` | admin, coordenacao, educador do ciclo |
| `GET /ciclos/{id}/frequencia?de=&ate=&limite_faltas=` | admin, coordenacao |

A checagem "educador do ciclo" é uma dependência própria: papel `educador` **e** linha em `ciclo_educador`; `admin`/`coordenacao` passam direto.
