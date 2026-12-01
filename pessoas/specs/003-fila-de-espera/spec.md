# 003 — Fila de Espera e Admissão

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-11-04). Cobre o épico **EP-03** do backlog: US-09, US-10 e US-11 (com a redação corrigida em `MDCA_Pessoas_Requisitos_Correcoes.docx` §5). Implementado na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia` com as decisões provisórias abaixo; pela constituição §2, o PR espera a aprovação.

## Problema

Hoje a demanda por vaga vive em papel e na memória da coordenação. A elicitação (`CONTEXTO_MDCA.md` §5.2) trouxe três fatos que moldam esta spec:

- a criança **só é cadastrada quando a vaga está garantida** (RN02); antes disso ela é candidata;
- para a fila, **o nome já basta** — decisão do cliente, alinhada à minimização da LGPD;
- alguns candidatos **dependem de aprovação externa (CRAS)**, outros não; a pendência não impede de entrar na fila nem de ser cadastrado, mas **impede a matrícula** (RN11).

## Fora de escopo

- **Critérios de priorização da fila** — SPIKE-04 em aberto. A fila é ordenada por data de entrada, e só.
- **Matrícula** — spec 005. Aqui só se garante que a pendência externa fique registrada para a 005 bloquear.
- **Alertas por prazo** (US do EP-11).

## Regras de negócio

- **RN02**: fila e cadastro são separados. O candidato não vira `crianca` até a promoção explícita.
- **RN07**: `entrou_em`, a data da situação externa e a data do encerramento são datas do **fato**, informadas por quem registra; podem ser retroativas, nunca futuras.
- **RN09**: criar, editar, promover e encerrar geram `log_auditoria`.
- **RN11**: situação externa `aguardando` não bloqueia o registro nem a promoção; **bloqueia a matrícula** (spec 005) até virar `aprovada` ou `dispensada`. Dispensar é ato de `admin` ou `coordenacao`, auditado.
- **Constituição §4**: candidato nunca é excluído. Quem desiste ou não pode ser admitido é **encerrado** com data e motivo e sai da fila ativa.

## Comportamento esperado

**Registro (US-09)**
- Dado um novo candidato, quando a coordenação o registra, então informa o nome (obrigatório), e opcionalmente o contato do responsável e o projeto de interesse; a data de entrada é informada (padrão: hoje).
- Dado a fila, quando consultada, então os candidatos aparecem **por data de entrada**, mais antigo primeiro, com os **dias de espera** calculados.
- Dado um candidato sem vaga, então ele permanece na fila, sem gerar cadastro de criança.

**Aprovação externa (US-10)**
- Dado um candidato que depende do CRAS, quando a coordenação marca `aguardando`, então informa a data e uma observação.
- Dado um candidato que não depende, então o campo fica `nao_depende` e nada bloqueia.
- Dado um candidato com pendência, quando a vaga é oferecida (promoção), então a resposta **avisa** que a pendência externa não foi resolvida.

**Promoção e encerramento (US-11, redação corrigida)**
- Dado um candidato com vaga garantida, quando a coordenação o promove informando a família e a data de nascimento, então o cadastro de criança é criado **já com o nome da fila** (passando pela checagem de duplicidade da spec 004), e o candidato fica `admitido`, vinculado ao cadastro.
- Dado um candidato com pendência externa, então a promoção acontece, mas a **matrícula fica bloqueada** até a pendência ser resolvida ou dispensada.
- Dado um candidato que desistiu, quando a coordenação o encerra, então informa data e motivo, e ele sai da fila ativa sem ser apagado.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Fila de espera | CRUD* | CRUD* | — | — |

Reproduz `CONTEXTO_MDCA.md` §10. `CRUD*` = sem excluir.

## Dados

```
fila_espera (id, nome, contato_responsavel, projeto_interesse_id,
             entrou_em, aprovacao_externa, aprovacao_externa_em,
             aprovacao_externa_obs, status, crianca_id,
             encerrado_em, motivo_encerramento,
             criado_em, atualizado_em)
```

- `aprovacao_externa`: `nao_depende` | `aguardando` | `aprovada` | `dispensada`.
- `status`: `aguardando` | `admitido` | `encerrado`.
- Nada desta tabela vai para o módulo financeiro.

## Critérios de aceite

- [x] `admin` e `coordenacao` registram, editam, promovem e encerram; `educador` e `psicologo` recebem 403.
- [x] Só o nome é obrigatório; data de entrada no futuro é recusada.
- [x] A fila sai ordenada por `entrou_em` e mostra os dias de espera; `?status=aguardando` é a fila ativa.
- [x] Promover cria a criança com o nome da fila, na família informada, marca `admitido` com o `criancaId`, e respeita a duplicidade da spec 004 (409 sem confirmação).
- [x] Promover com pendência externa responde com `pendenciaExterna: true`.
- [x] Encerrar exige data e motivo; candidato encerrado ou admitido não pode ser promovido de novo.
- [x] Não existe rota de exclusão e `pessoas_app` não tem `DELETE` em `fila_espera`.
- [x] Toda escrita gera auditoria.

## Perguntas em aberto

1. **Critérios de priorização** (SPIKE-04): só a ordem de chegada, ou há prioridade (irmão já atendido, vulnerabilidade)?
2. **O nome do órgão externo** é sempre o CRAS? Esta spec guarda só a situação e uma observação livre.
3. **Quanto tempo um candidato encerrado deve ser guardado?** Ele não é criança atendida; os 20 anos do §7.2 talvez não se apliquem.
4. **Contato do responsável** é obrigatório? O cliente disse que o nome basta; fica opcional.
