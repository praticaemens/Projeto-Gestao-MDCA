# 005 — Plano técnico: matrículas e equipe no projeto

> Herda o padrão da 001. **⏳ = depende de pergunta em aberto.** Depende de 004 (`crianca`) e 002 (`ciclo`).

## 1. Modelo

```sql
CREATE TABLE pessoas.matricula (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    crianca_id BIGINT NOT NULL REFERENCES pessoas.crianca(id),
    ciclo_id   BIGINT NOT NULL REFERENCES pessoas.ciclo(id),
    data_entrada DATE NOT NULL,
    data_saida   DATE,
    motivo_saida VARCHAR(200),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_matricula_saida CHECK (data_saida IS NULL OR data_saida >= data_entrada)
);
-- Uma matrícula ATIVA por (criança, ciclo); várias ativas em ciclos distintos são permitidas.
CREATE UNIQUE INDEX uq_matricula_ativa ON pessoas.matricula (crianca_id, ciclo_id) WHERE data_saida IS NULL;
```

Sem `UNIQUE (crianca_id)`: é exatamente o que permite a criança estar em vários projetos. Sem `DELETE` para `pessoas_app`.

`vinculo_equipe` ⏳ só para `usuario_id` por enquanto; `funcionario_id` entra na spec do EP-13. Mesmo padrão (`data_inicio`/`data_fim`, índice parcial para vínculo ativo).

## 2. Regras no serviço

- Bloqueio RN11 (aguardando aprovação externa) e criança inativa → erro `crianca_nao_matriculavel`.
- Vagas: contar matrículas ativas do ciclo na mesma transação com `SELECT ... FOR UPDATE` no ciclo, para duas matrículas simultâneas não passarem da última vaga. ⏳ Teto rígido ou aviso (pergunta 2).
- "Ciclo vigente" do projeto ⏳ (pergunta 3): enquanto não responder, a rota recebe `ciclo_id` explícito; o frontend não adivinha.

## 3. API

`GET/POST /ciclos/{id}/matriculas`, `POST /matriculas/{id}/encerrar`, `GET /criancas/{id}/matriculas`, `GET/POST /ciclos/{id}/equipe`, `POST /equipe/{id}/encerrar`. Emenda à 002 ⏳ (pergunta 1): `PATCH /ciclos/{id}` para a data de fim, com auditoria.

## 4. Frontend

Na página do projeto: abas Crianças e Equipe, ação "Adicionar" (modal com busca no servidor, não lista carregada inteira), "Encerrar vínculo" (nunca "Remover"). No perfil da criança: lista de projetos/ciclos. Componente do protótipo: `AdicionarAoProjetoModal`, `ProjetoDetalhe`.

## 5. Seed

Uma criança fictícia em dois ciclos de projetos diferentes; um ciclo lotado para exercitar `ciclo_sem_vaga`.
