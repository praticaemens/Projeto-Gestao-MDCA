# 006 — Frequência: sessões, chamada e relatório

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-11-04). Cobre o épico **EP-06**: US-20, US-21, US-22 e US-24. A US-23 (chamada offline) fica de fora — depende do SPIKE-03. Traz também o **vínculo educador ↔ ciclo**, sem o qual o educador não teria como fazer a chamada só dos seus ciclos. Implementado na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`; o PR espera a aprovação (constituição §2).

## Problema

A frequência é contada **por projeto**, cada projeto acontece em dias diferentes, e os educadores **anotam no papel e lançam depois** (`CONTEXTO_MDCA.md` §5.3). O sistema precisa de datas concretas para a chamada (RN06, RN12), aceitar lançamento retroativo sem distorcer o dado (RN07) e mostrar à coordenação quem está faltando antes que vire evasão.

## Fora de escopo

- Chamada sem internet (US-23, Fase 3, SPIKE-03).
- Feriados automáticos: a coordenação cancela a sessão à mão.
- Alertas por prazo e notificação (EP-11).

## Regras de negócio

- **RN06**: presença é sempre de uma **sessão** (data concreta de um ciclo).
- **RN12**: sessões são geradas a partir dos dias de atividade do ciclo.
- **RN07**: a data da sessão (quando aconteceu) e o momento do lançamento são campos distintos. O momento é gravado **pelo banco**, não pela aplicação.
- **US-06**: ciclo encerrado é só leitura — sem gerar sessão, cancelar ou lançar chamada.
- **US-08**: mudar a grade no meio do ciclo não afeta sessões já realizadas — gerar de novo só **acrescenta**.
- **RN09**: toda escrita é auditada.

## Comportamento esperado

**Vínculo educador ↔ ciclo**
- Dado um ciclo, quando a coordenação define seus educadores, então só contas **ativas com papel `educador`** entram, e a lista é substituída inteira (como a grade de dias).

**Sessões (US-20)**
- Dado um ciclo com grade, quando a coordenação gera as sessões, então nasce uma sessão para cada dia da grade ao longo da vigência; rodar de novo não duplica.
- Dado um feriado, quando a coordenação cancela a sessão com motivo, então ela deixa de exigir chamada. Sessão com chamada lançada não pode ser cancelada.
- Dado uma atividade fora da grade (reposição), a coordenação cria a sessão avulsa.

**Chamada (US-21, US-22)**
- Dado uma sessão, quando a chamada é aberta, então aparecem **só** as crianças com matrícula ativa **na data da sessão** (desligada antes não aparece; matriculada depois também não).
- Dado a chamada preenchida (`presente`, `falta`, `falta_justificada`), quando salva, então grava quem registrou; o banco grava quando.
- Dado uma sessão passada, quando a chamada é lançada depois, então a frequência conta na **data da sessão**, e a resposta **sinaliza o atraso** quando passa de 7 dias, sem impedir.
- Dado uma sessão futura ou cancelada, então a chamada é recusada.

**Relatório (US-24)**
- Dado um ciclo, quando a coordenação consulta a frequência num período, então vê, por criança, presenças, faltas, faltas justificadas e o **percentual de presença**.
- Dado uma criança com **faltas consecutivas** (sem justificativa) acima do limite (padrão 3, configurável na consulta), então ela vem destacada.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Educadores do ciclo | CRUD | CRUD | — | — |
| Sessões (gerar, criar, cancelar) | CRUD | CRUD | leitura (seus ciclos) | — |
| Chamada | CRUD | CRUD | criar/editar (seus ciclos) | — |
| Relatório de frequência | leitura | leitura | — | — |

Reproduz `CONTEXTO_MDCA.md` §10 ("Presenças: educador cria/edita nos seus ciclos; psicólogo —"). Educador fora do ciclo recebe 403.

## Dados

```
ciclo_educador (ciclo_id, usuario_id, criado_em)
sessao         (id, ciclo_id, data, hora_inicio, hora_fim, status,
                motivo_cancelamento, criado_em, atualizado_em)
presenca       (id, sessao_id, matricula_id, status,
                registrado_por_usuario_id, criado_em, atualizado_em)
```

`sessao.status`: `prevista` | `cancelada`. `presenca.status`: `presente` | `falta` | `falta_justificada`. `presenca.criado_em` é o primeiro lançamento; `atualizado_em`, o último — os dois pelo banco.

## Critérios de aceite

- [x] Só educador ativo entra no ciclo; educador fora do ciclo recebe 403 na chamada e nas sessões.
- [x] Gerar sessões cria uma por dia da grade na vigência e é idempotente; ciclo encerrado recusa.
- [x] Cancelar exige motivo; sessão com chamada não é cancelada; reativar limpa o motivo.
- [x] A chamada lista só as matrículas ativas na data da sessão.
- [x] Salvar a chamada grava quem registrou; lançar de novo atualiza sem duplicar.
- [x] Lançamento com mais de 7 dias de atraso volta sinalizado e é auditado com o atraso.
- [x] Sessão futura, cancelada ou de ciclo encerrado recusa chamada; matrícula de outro ciclo ou fora da data é recusada.
- [x] Relatório traz contagens e percentual por criança e destaca faltas consecutivas acima do limite.
- [x] `presenca` e `sessao` sem `DELETE`; `ciclo_educador` com `DELETE` só por ser um conjunto reescrito (allowlist).
- [x] Toda escrita gera auditoria.

## Perguntas em aberto

1. **Qual limite de faltas seguidas** a coordenação quer ver destacado? Padrão 3, ajustável na consulta; pode virar parâmetro da organização.
2. **Atraso de quantos dias** deve ser sinalizado? Padrão 7.
3. **Falta justificada conta como presença** no percentual? Esta spec conta como ausência, mas não entra na sequência de faltas.
4. **O educador vê o cadastro das crianças do seu ciclo?** Com este vínculo, a pergunta #1 da spec 004 pode ser respondida; por ora ele só vê nome e status na chamada.
5. **Gerar sessões quando o ciclo passa a `em_execucao`**, automaticamente? Hoje é um botão da coordenação.
