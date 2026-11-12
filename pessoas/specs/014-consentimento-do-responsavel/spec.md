# 014 — Consentimento do Responsável Legal

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-11-10). Cobre o épico **EP-09**, histórias **US-30** e **US-31**. A **US-32** (política de retenção e eliminação) fica de fora: depende do **SPIKE-07** (base legal e prazos por categoria de dado), que ainda não foi respondido.
>
> **Numeração:** pela PADROES §0 esta spec seria a 009, mas a 009 já é *eventos e calendário* e a 010 é *equipe no ciclo*. Ficou 014, o primeiro número livre. Se o time preferir renumerar as outras, esta acompanha.

## Problema

A MDCA trata dados de crianças e adolescentes, o que a LGPD (art. 14) só permite com consentimento específico de pelo menos um dos pais ou do responsável legal. Hoje esse termo é assinado em papel (`CONTEXTO_MDCA.md` §5.2: "os responsáveis legais assinam o consentimento") e não há como saber, olhando o sistema, quais crianças têm o termo e quais não. A RN10 já fixa que o consentimento é vinculado ao cadastro e **pode ser revogado**.

## Fora de escopo

- **US-32 — retenção e eliminação.** Prazos por categoria de dado dependem do SPIKE-07.
- **Upload do termo digitalizado.** Decisão de escopo do `CONTEXTO_MDCA.md` §14: o MVP registra o **metadado** (quem assinou, quando, que tipo de termo) e deixa `arquivo_ref` nulo. O upload real (bucket privado + URL assinada) é um esforço de infraestrutura só, reaproveitado pela 008 (fichas e documentos) e pela 013 (documentos de RH).
- Consentimento coletado pelo próprio responsável no sistema. O sistema é só da equipe da MDCA (`CONTEXTO_MDCA.md` §5.4).

## Regras de negócio

- **RN10:** consentimento é vinculado ao cadastro da criança e pode ser revogado.
- **Signatário:** é um **responsável ativo da família da criança** (spec 004). Quem não responde pela criança não assina por ela.
- **Nunca excluído (constituição §4):** termo revogado continua no histórico, com data e motivo da revogação.
- **RN07:** a data da assinatura e a da revogação são datas do **fato**, informadas por quem registra; podem ser retroativas, nunca futuras.
- **RN09:** registrar e revogar geram auditoria.

## Comportamento esperado

**Registro (US-30)**
- Dado um cadastro de criança, quando a coordenação registra o termo assinado, então informa o **responsável signatário**, a **data da assinatura** e o **tipo** do termo; o termo nasce **vigente**.
- Dado um signatário que não é responsável ativo da família daquela criança, então o registro é recusado.
- Dado uma criança sem termo vigente, quando a matrícula é feita (spec 005), então a resposta **sinaliza a pendência**, sem impedir a matrícula. É sinal, e não bloqueio, porque o backlog pede assim; a pergunta em aberto #1 decide se deveria bloquear.
- Dado a consulta da criança (spec 004), então ela mostra a situação do consentimento: vigente, revogado ou sem termo.

**Revogação (US-31)**
- Dado um termo vigente, quando o responsável pede a revogação (presencialmente), então a coordenação a registra com **data e motivo**, e o termo passa a **revogado**.
- Dado um termo revogado, quando o cadastro é consultado, então a situação aparece como revogada, com orientação de que os dados não devem ser usados para novas finalidades até novo termo.
- Dado um termo revogado, então um termo novo pode ser registrado depois. O antigo continua no histórico.

**Pendências**
- Dado a coordenação, quando consulta as pendências, então vê as crianças **ativas** sem termo vigente. É o mesmo número que o painel de indicadores (spec 015) mostra.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Consentimento | CRUD* | CRUD* | — | leitura |

`CRUD*` = sem excluir. O psicólogo lê para saber se pode atender; o educador não vê, pela mesma decisão provisória da spec 004.

## Dados

```
consentimento (id, crianca_id, responsavel_id, tipo, assinado_em,
               arquivo_ref, revogado_em, motivo_revogacao,
               criado_em, atualizado_em)
```

- `tipo`: começa com `tratamento_de_dados`, que é o exigido pela LGPD. Outros tipos, como uso de imagem e saída acompanhada, dependem da pergunta em aberto #2.
- `arquivo_ref`: sempre nulo no MVP; existe para não precisar de migration quando o upload entrar.
- Situação derivada: `vigente` quando `revogado_em` é nulo; `revogado` caso contrário. **No máximo um termo vigente por (criança, tipo)**, garantido por índice único parcial.
- Nada desta tabela vai para o módulo financeiro.
- **Schema `public` (desde a `0008_public`, 2026-11-10):** a tabela nasce com RLS ligado, política para `pessoas_app` e `pessoas_backup`, GRANT explícito por coluna, nenhum GRANT para `anon`, `authenticated` e `service_role` e nenhum para `financeiro_app`. Entra em `TABELAS_DO_MODULO`.

## Critérios de aceite

- [ ] `admin` e `coordenacao` registram e revogam; `psicologo` só lê; `educador` recebe 403.
- [ ] Registrar exige signatário responsável ativo da família da criança, data não futura e tipo conhecido.
- [ ] Um segundo termo vigente do mesmo tipo para a mesma criança é recusado (409), na API e no banco.
- [ ] Revogar exige data (não futura, não anterior à assinatura) e motivo; o termo fica no histórico.
- [ ] A consulta da criança mostra a situação do consentimento.
- [ ] Matricular criança sem termo vigente, **conforme a pergunta em aberto #1** (revisão do PR #24): se a resposta for **sinal**, responde com o aviso de pendência sem impedir; se for **bloqueio**, recusa com 422 `consentimento_pendente` e a razão. Até a resposta, o teste fica marcado como provisório.
- [ ] `GET /consentimentos/pendencias` lista as crianças ativas sem termo vigente.
- [ ] Sem rota de exclusão; `pessoas_app` sem `DELETE` em `consentimento`; toda escrita auditada.

## Perguntas em aberto

1. **Sem termo, pode matricular?** O backlog pede só um sinal. Uma leitura mais rígida da LGPD diria que sem consentimento não se trata o dado. Isso depende do SPIKE-07.
2. **Quais tipos de termo a MDCA usa hoje?** (tratamento de dados, uso de imagem, saída acompanhada...) Pedir o modelo atual.
3. **Basta um responsável assinar**, ou alguns casos exigem os dois? A LGPD fala em "pelo menos um".
4. **O que muda no uso dos dados depois da revogação?** Esta spec só sinaliza; restringir o acesso automaticamente é decisão do SPIKE-07.
5. **O termo tem validade** (renovação anual, por exemplo)?
