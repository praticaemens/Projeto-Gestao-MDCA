# 010 — Equipe no ciclo

> **RASCUNHO para aprovação.** Nasceu da emenda à spec 005 (PR #15) e do protótipo ("add pessoas em um projeto"). É o vínculo que a spec 004 cita para decidir **o que o `educador` vê**. Numeração provisória.

## Problema

Hoje nenhuma spec diz **quem trabalha em qual ciclo**. Sem isso: o `educador` não tem como ver "só as crianças dos seus ciclos" (US-02), a chamada (spec 006) não sabe quem registra presença onde, e a tela do projeto não lista a equipe.

## Fora de escopo

- Cadastro de funcionário/voluntário (EP-13): é a **spec 013**. O papel que opera o RH é a P-1 da 013. Aqui o vínculo é só de `usuario` (quem tem login).
- Matrícula de criança (spec 005).

## Relação com a spec 013 (conferido em 2026-11-10)

A 013 (PR #20) decide que **funcionário e voluntário não são usuários**: a mesma pessoa pode ter os dois registros, ou só um. Ela responde a pergunta 3 desta spec: **o vínculo continua em `usuario_id`; não migra para `funcionario_id`**. O histórico de cargo e projeto do funcionário (`funcionario_historico`) é registro de RH e **não concede nem delimita acesso**. Se a P-2 da 013 criar uma ligação `funcionario ↔ usuario`, ela é feita uma vez, na 013, e esta spec não muda. Consequências:
- Quem **não tem login** (ex.: voluntário de redes sociais) **não aparece** na equipe do ciclo desta spec. A "equipe do projeto" que a tela mostra, por ora, é a de quem acessa o sistema. Se a MDCA quiser listar também quem não tem login, é uma segunda lista, vinda da 013.
- A 013 tem `projeto_id` no cadastro de funcionário (projeto vinculado, para RH). Isso **não** substitui o vínculo ao **ciclo** desta spec: o primeiro é dado funcional; o segundo delimita o que o `educador` enxerga.

## Regras de negócio

- Vínculo é **usuário ↔ ciclo**, com função e período. Um usuário pode estar em vários ciclos ao mesmo tempo.
- **RN13**: vínculo nunca é excluído; encerra-se com `data_fim`.
- **RN07**: datas são do fato; retroativo é normal.
- **RN09**: criar/encerrar vínculo gera auditoria.
- Ciclo `encerrado` é só leitura (US-06): não recebe vínculo novo.
- O vínculo **não concede papel**: o papel de acesso continua sendo o da spec 001. O vínculo só delimita *onde* o `educador` atua.

## Comportamento esperado

- Dada a coordenação, quando adiciona um usuário a um ciclo com função e data de início, então o vínculo nasce ativo e o usuário aparece na equipe do ciclo.
- Dado um usuário já ativo no mesmo ciclo, quando se tenta vincular de novo, então 409.
- Dado um vínculo ativo, quando a coordenação o encerra com data, então sai da equipe ativa e permanece no histórico.
- Dado um `educador`, quando consulta suas turmas, então vê só os ciclos em que tem vínculo ativo.
- Dado um usuário desativado (revogação de acesso, US-04), então seus vínculos ativos são encerrados na mesma operação, na data da revogação.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Vincular/encerrar | sim | sim | não | não |
| Ver equipe do ciclo | todos | todos | seus ciclos | ⏳ (pergunta 1) |

## Dados

DDL em `plano.md`.

## Critérios de aceite

- [ ] Vínculo ativo duplicado (mesmo usuário e ciclo) é recusado, na API e no banco.
- [ ] `data_fim` anterior a `data_inicio` é rejeitada.
- [ ] Não existe `DELETE` em `vinculo_equipe`; a role da aplicação não o tem.
- [ ] Ciclo encerrado não aceita vínculo novo.
- [ ] `educador` lista só os ciclos em que tem vínculo ativo; sem vínculo, 403 nas rotas de criança do ciclo.
- [ ] Revogar o acesso de um usuário encerra seus vínculos ativos.
- [ ] Criar e encerrar vínculo geram `log_auditoria`.

## Perguntas em aberto

1. **O psicólogo é transversal a todos os ciclos ou vinculado como o educador?** Se transversal, vê todas as crianças (afeta a spec 004). É decisão do cliente.
2. `funcao` é lista fechada (educador, apoio, estagiário…) ou texto livre?
3. ~~Quando o EP-13 existir, o vínculo migra para `funcionario_id`?~~ **Respondida pela 013:** não; continua em `usuario_id`.
4. Duas listas de equipe (quem tem login, e quem só tem cadastro de RH) ou uma só? Depende da P-2 da 013.
