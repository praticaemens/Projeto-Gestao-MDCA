# 010 — Plano técnico: equipe no ciclo

> Alinhado com a spec 013: o vínculo é `usuario_id` e **não** migra para `funcionario_id`. Herda o padrão da 001 (PK identity, `VARCHAR`+`CHECK`, `TIMESTAMPTZ`, trigger de `atualizado_em`, privilégio por coluna, auditoria na mesma transação). Depende da spec 002 (`ciclo`) e da 001 (`usuario`).

```sql
CREATE TABLE pessoas.vinculo_equipe (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ciclo_id      BIGINT       NOT NULL REFERENCES pessoas.ciclo(id),
    usuario_id    BIGINT       NOT NULL REFERENCES pessoas.usuario(id),
    funcao        VARCHAR(60)  NOT NULL,          -- ⏳ pergunta 2: lista fechada ou livre
    data_inicio   DATE         NOT NULL,
    data_fim      DATE,
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_vinculo_equipe_periodo CHECK (data_fim IS NULL OR data_fim >= data_inicio)
);

-- Um vínculo ATIVO por (ciclo, usuário). Vários ciclos ao mesmo tempo são permitidos.
CREATE UNIQUE INDEX uq_vinculo_equipe_ativo
    ON pessoas.vinculo_equipe (ciclo_id, usuario_id) WHERE data_fim IS NULL;

-- Consulta do educador ("meus ciclos") e da equipe de um ciclo.
CREATE INDEX ix_vinculo_equipe_usuario_ativo
    ON pessoas.vinculo_equipe (usuario_id) WHERE data_fim IS NULL;
```

- `GRANT` por coluna a `pessoas_app`; `id` e carimbos fora; **sem `DELETE`**. Trigger de `atualizado_em` como na 0004.
- Serviço `services/equipe.py`: vincular (recusa ciclo `encerrado`), encerrar, e `encerrar_todos_do_usuario(usuario_id, data)` chamado pela revogação de acesso **na mesma transação**.
- Rotas: `GET/POST /ciclos/{id}/equipe`, `POST /equipe/{id}/encerrar`, `GET /usuarios/eu/ciclos`.
- Frontend: aba Equipe na página do projeto; botão "Encerrar vínculo" (nunca "Remover").
- Seed: um educador fictício vinculado a dois ciclos, um vínculo encerrado.
