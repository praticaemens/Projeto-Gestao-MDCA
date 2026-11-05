# 005 — Matrículas e Movimentação

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-11-04). Cobre o épico **EP-05**: US-16, US-17, US-18 e US-19. Fecha também o critério da US-13 "a consulta da criança mostra as matrículas atuais e passadas". Implementado na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`; o PR espera a aprovação (constituição §2).

## Problema

A MDCA precisa dos dados **separados por projeto e por período** (`CONTEXTO_MDCA.md` §5.5). A matrícula é o que liga uma criança a um ciclo (RN05) — e é dela que dependem a chamada (spec 006), os relatórios por projeto e, do lado do financeiro, qualquer conta "por criança atendida". Também é a matrícula que consome **vaga**: a decisão de admitir alguém da fila depende de saber quantas sobram.

## Fora de escopo

- Chamada e frequência — spec 006.
- Campos variáveis por projeto (US-14, Fase 2).
- Notificar o financeiro de mudança de vagas (pergunta #4 do contrato).

## Regras de negócio

- **RN05**: matrícula = criança ↔ ciclo, com data de entrada e, quando sai, data de saída.
- **RN01 / constituição §4**: matrícula **não se exclui**. Sai com data e motivo e continua no histórico.
- **RN07**: datas de entrada e saída são do fato; retroativas são normais.
- **RN11**: criança com aprovação externa `aguardando` (spec 003) **não pode ser matriculada** até resolver ou dispensar.
- **US-06**: ciclo `encerrado` é só leitura — não recebe matrícula nem movimentação.
- **RN09**: toda escrita é auditada.

## Comportamento esperado

**Matrícula (US-16)**
- Dado uma criança **ativa** e um ciclo **planejado ou em execução**, quando a coordenação a matricula com a data de entrada (dentro da vigência do ciclo), então a matrícula nasce `ativa`.
- Dado uma criança já ativa naquele ciclo, então a segunda matrícula é impedida (409). Depois de sair, ela pode voltar ao mesmo ciclo com outra matrícula.
- Dado uma criança em vários projetos, quando a coordenação consulta o cadastro, então vê **todas** as matrículas, atuais e passadas.

**Vagas (US-17)**
- Dado um ciclo, quando consultado, então mostra vagas totais, ocupadas (matrículas ativas) e disponíveis.
- Dado um ciclo cheio, quando a coordenação tenta matricular, então o sistema **avisa (409 `ciclo_sem_vagas`)** e permite confirmar com `confirmarSemVaga: true` — é alerta, não bloqueio.
- Dado um desligamento, então a vaga é liberada na hora (a contagem é das ativas).

**Desligamento e transferência (US-18)**
- Dado uma matrícula ativa, quando a coordenação registra a saída com data e motivo, então ela passa a `encerrada` e continua visível no histórico com o período.
- Dado uma transferência, então a matrícula de origem é encerrada e a de destino criada **numa única operação**, com a de destino apontando para a de origem.

**Rematrícula (US-19)**
- Dado um ciclo que renova outro, quando a coordenação pede a rematrícula, então vê as crianças do ciclo anterior (ativas, ainda não matriculadas no novo) para selecionar.
- Dado a confirmação, então cada criança selecionada ganha uma matrícula nova no ciclo novo, apontando para a anterior, que é preservada.

**Desativação da criança (efeito na spec 004)**
- Dado uma criança com matrículas ativas, quando a coordenação a desativa, então as matrículas ativas são encerradas na mesma operação, com a data da desativação e o motivo "Cadastro desativado: …". Sem isso, a criança desativada continuaria aparecendo na chamada.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Matrículas | CRUD* | CRUD* | — (ver nota) | leitura |

O `educador` segue a mesma decisão provisória da spec 004: sem leitura do cadastro até a spec do vínculo resolver o que ele vê. Na chamada (spec 006) ele vê as matrículas **do seu ciclo**, que é o que a função dele exige.

## Dados

```
matricula (id, crianca_id, ciclo_id, data_entrada, data_saida,
           status, motivo_saida, origem_matricula_id,
           criado_em, atualizado_em)
```

`status`: `ativa` | `encerrada`. `origem_matricula_id` liga transferência e rematrícula à matrícula anterior.

## Critérios de aceite

- [x] Matricular exige criança ativa, ciclo não encerrado e data de entrada dentro da vigência.
- [x] Segunda matrícula ativa no mesmo ciclo é recusada (409), na API e no banco.
- [x] Criança com aprovação externa pendente não é matriculada (422 `aprovacao_externa_pendente`); dispensada ou aprovada, sim.
- [x] Ciclo cheio responde 409 `ciclo_sem_vagas` com vagas e ocupadas; `confirmarSemVaga` grava.
- [x] `GET /ciclos/{id}/vagas` mostra totais, ocupadas e disponíveis, e o desligamento libera a vaga.
- [x] Desligar exige data (não futura, não anterior à entrada) e motivo.
- [x] Transferir encerra a origem e cria o destino na mesma transação; falha no destino desfaz tudo.
- [x] Rematrícula lista as crianças do ciclo anterior e cria as matrículas novas em bloco.
- [x] A consulta da criança mostra as matrículas, com o nome do projeto e o ano do ciclo.
- [x] Desativar criança encerra as matrículas ativas.
- [x] Sem rota de exclusão; `pessoas_app` sem `DELETE` em `matricula`; toda escrita auditada; educador 403.

## Perguntas em aberto

1. Matricular em ciclo **planejado** (antes de começar) é permitido? Esta spec permite — é quando a turma se forma.
2. Data de saída depois do fim do ciclo faz sentido? Esta spec só exige que não seja futura nem anterior à entrada.
3. Na rematrícula, a matrícula do ciclo anterior deve ser encerrada automaticamente na data de fim dele? Hoje fica como está.
4. `vagas` importa para o financeiro (pergunta #4 do contrato)?

## Emenda proposta (2026-11-05) — equipe no ciclo e tela do projeto

> Proposta para revisão do time. Não altera a matrícula já implementada.

**Uma criança em vários projetos ao mesmo tempo** já é atendido por esta spec (uma matrícula ativa por ciclo, sem limite entre ciclos). A emenda só pede que o critério fique explícito: *criança com matrícula ativa em dois ciclos de projetos diferentes aparece nos dois*.

**Vínculo de equipe ao ciclo** (adicionar funcionário/educador ao projeto, como no protótipo) **não existe** em nenhuma spec e é o vínculo que a spec 004 cita para liberar leitura ao `educador`. Proposta: `vinculo_equipe (id, ciclo_id, usuario_id, funcao, data_inicio, data_fim)`, índice parcial para vínculo ativo, **encerra-se com `data_fim`, nunca se exclui** (RN13), auditado. Só `usuario` por enquanto; `funcionario`/voluntário esperam o EP-13 e a definição do papel Administrativo/RH. Exige spec própria se o time preferir; fica registrado aqui para não se perder.

**Data de fim do projeto.** O protótipo tem a pendência "configuração do projeto deve poder alterar a data de fim". Projeto é permanente (RN03); a data é `ciclo.data_fim`, editada pela rota de ciclo da spec 002, com auditoria. Rematrícula (US-19) e vagas continuam valendo com a data nova.

**Pergunta nova:** educador e psicólogo entram como "equipe do projeto", ou o psicólogo é transversal a todos os ciclos?
