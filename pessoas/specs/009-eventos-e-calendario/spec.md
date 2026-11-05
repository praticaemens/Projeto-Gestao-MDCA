# 009 — Eventos e calendário

> **RASCUNHO para aprovação.** Origem: "Notas do que fazer" (calendário dentro do projeto, tela de evento, "Eventos futuros" na tela inicial, filtros e aniversários) e telas do protótipo.

## Problema

Os eventos da MDCA (reuniões, passeios, atividades, prazos) vivem em agendas pessoais. O protótipo mostra calendário e uma tela por evento. Falta definir o que é um evento, a quem se vincula, quem vê e se aniversários de crianças podem aparecer.

## Fora de escopo

- **Sessões** geradas por `dia_atividade` (RN12, spec 006). Sessão não é evento; o calendário pode exibi-las, mas a fonte é outra.
- Notificações por e-mail/push.
- Integração com Google Calendar.

## Regras de negócio

- Evento tem data (e opcionalmente horário), título, descrição e **zero, um ou vários projetos**.
- **RN09**: criar/alterar/cancelar evento gera auditoria.
- Evento não é excluído: é **cancelado** (com motivo), por consistência com o restante do sistema (a confirmar, pergunta 4).
- **Aniversário de criança é dado pessoal de menor.** Só aparece para quem já pode ver a criança (spec 004) e o calendário **não** o mostra por padrão (pergunta 2).
- Aniversário de funcionário só entra se a própria pessoa não o ocultou.
- Preferências de visualização (quais camadas ver) são do usuário.

## Comportamento esperado

- Dado um evento ligado a dois projetos, quando alguém abre o calendário de qualquer um dos dois, então o evento aparece.
- Dado um evento sem projeto, então aparece só no calendário geral.
- Dado o calendário, quando o usuário desliga uma camada (eventos, aniversários de crianças, de funcionários), então ela some só para ele.
- Dada a tela inicial, então mostra **"Eventos futuros"**: lista dos próximos N eventos (N a definir), não um calendário.
- Dado o calendário do projeto, quando a coordenação cria um evento, então ele já nasce vinculado àquele projeto.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Criar/editar/cancelar evento | sim | sim | não (pergunta 3) | não |
| Ver evento | todos | todos | os dos seus projetos + sem projeto | idem |
| Aniversário de criança | se vê a criança | se vê a criança | só dos seus ciclos | só quem vê a criança |

## Dados

```
evento          (id, titulo, descricao, data, hora_inicio, hora_fim, cancelado, motivo_cancelamento,
                 criado_por, criado_em, atualizado_em)
evento_projeto  (evento_id, projeto_id)            -- 0..N
preferencia_calendario (usuario_id, camada, visivel)
```

Aniversários são **derivados** de `crianca.data_nascimento` e do cadastro de pessoal, não gravados como evento.

## Critérios de aceite

- [ ] Evento aceita 0, 1 ou N projetos.
- [ ] `educador` não vê eventos de projetos que não são dele.
- [ ] Aniversário de criança não é exposto a quem não pode ver a criança, **também na API** (não só escondido na tela), e a resposta traz só primeiro nome e dia/mês — **sem `crianca_id` e sem idade**.
- [ ] "Eventos futuros" vem de endpoint paginado e ordenado; não calcula no cliente.
- [ ] ⏳ (pergunta 4) Cancelar evento exige motivo e gera auditoria. Se evento puder ser excluído, este critério muda (e a ausência de `DELETE` também).
- [ ] ⏳ (pergunta 6) Preferência de camadas fica no backend (o frontend não usa `localStorage` para isso — regra do projeto). Se a equipe aceitar `usePreferencia`, este critério muda.

## Perguntas em aberto

1. Os eventos são do tipo (reunião, passeio, prazo)? Há categorias fixas?
2. ~~A MDCA quer aniversário de criança no calendário?~~ **Respondida (2026-11-05, pelo responsável do protótipo):** sim, com um controle de **mostrar / não mostrar** por camada (crianças e funcionários, separadas). Fica **desligado por padrão**, só dia/mês e nome, sem idade. Pendente apenas a confirmação formal da MDCA, por ser dado de menor.
3. Educador pode criar evento do próprio projeto?
4. Evento pode ser excluído (não envolve pessoa) ou segue "só cancelar"?
5. Evento recorrente existe, ou cada ocorrência é criada à mão?
6. Prefs do calendário no backend é exagero? Alternativa: `usePreferencia` (única exceção de `localStorage`, hoje só tema/densidade) — precisa da equipe aceitar.
