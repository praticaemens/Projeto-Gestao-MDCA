# 005 — Plano técnico: Matrículas

> Rascunho junto com a spec. Padrões gerais em `../001-cadastro-usuario-acesso/plano.md` §1.

## 1. Tabela

```sql
CREATE TABLE pessoas.matricula (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    crianca_id           BIGINT NOT NULL REFERENCES pessoas.crianca(id),
    ciclo_id             BIGINT NOT NULL REFERENCES pessoas.ciclo(id),
    data_entrada         DATE NOT NULL,
    data_saida           DATE,
    status               VARCHAR(20) NOT NULL DEFAULT 'ativa',
    motivo_saida         VARCHAR(500),
    origem_matricula_id  BIGINT REFERENCES pessoas.matricula(id),
    criado_em, atualizado_em,
    CHECK status IN ('ativa','encerrada'),
    CHECK situacao: ativa -> sem saida e sem motivo; encerrada -> data e motivo (IS NOT NULL explícito),
    CHECK data_saida >= data_entrada,
    CHECK origem_matricula_id <> id
);
UNIQUE parcial (crianca_id, ciclo_id) WHERE status = 'ativa'
INDEX (ciclo_id, status), INDEX (crianca_id)
```

O `UNIQUE` parcial é a garantia de "uma ativa por ciclo" que sobrevive a duas requisições simultâneas; o serviço confere antes para devolver 409 legível.

## 2. Concorrência das vagas

Matricular, transferir e rematricular **travam o ciclo de destino** (`SELECT ... FOR UPDATE`) antes de contar as ativas. Sem isso, duas matrículas simultâneas no último lugar contam "1 vaga" cada e o ciclo estoura sem aviso.

## 3. Serviço (`app/services/matriculas.py`)

- `matricular(crianca_id, ciclo_id, data_entrada, confirmar_sem_vaga, origem_id=None)`;
- `desligar(matricula_id, data_saida, motivo)`;
- `transferir(matricula_id, ciclo_destino_id, data, motivo, confirmar_sem_vaga)`: desligar + matricular na mesma `Session`, auditados como `transferir` (origem) e `criar` (destino);
- `candidatos_a_rematricula(ciclo_id)` e `rematricular(ciclo_id, crianca_ids, data_entrada, confirmar_sem_vaga)`;
- `vagas(ciclo_id) -> (vagas, ocupadas)`;
- `encerrar_ativas_da_crianca(crianca_id, data, motivo)`: chamado por `criancas.atualizar_crianca` quando a ação é `desativar`.

## 4. Rotas (`app/routers/matriculas.py`)

| Rota | Faz |
|---|---|
| `POST /matriculas` | Matricula (`criancaId`, `cicloId`, `dataEntrada`, `confirmarSemVaga`) |
| `GET /matriculas/{id}` | Uma matrícula |
| `POST /matriculas/{id}/desligar` | Encerra com data e motivo |
| `POST /matriculas/{id}/transferir` | Encerra e matricula no destino |
| `GET /ciclos/{id}/matriculas?status=` | Matrículas do ciclo, com o nome da criança |
| `GET /ciclos/{id}/vagas` | `{vagas, ocupadas, disponiveis}` |
| `GET /ciclos/{id}/rematricula` | Candidatos vindos do ciclo anterior |
| `POST /ciclos/{id}/rematricula` | Rematrícula em bloco |
| `GET /criancas/{id}` (spec 004) | Passa a trazer `matriculas` |

Leitura: `admin`, `coordenacao`, `psicologo`. Escrita: `admin`, `coordenacao`.
