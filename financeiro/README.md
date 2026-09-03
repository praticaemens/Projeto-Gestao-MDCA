# Módulo Financeiro — Projeto-Gestao-MDCA

Espaço reservado para o módulo financeiro do sistema de gestão da MDCA, desenvolvido por outra equipe. Este repositório é compartilhado com o módulo de gestão de pessoas (`../pessoas/`).

## Antes de começar

1. Leia **[`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md)** — é a fronteira de dados com o módulo de pessoas (a entidade Projeto/Ciclo, de quem é dona, o que este módulo pode e não pode fazer com ela). Várias perguntas nesse documento precisam de resposta de vocês antes de implementar qualquer leitura de Projeto/Ciclo.
2. Leia **[`../README.md`](../README.md)** — como os dois módulos coexistem no mesmo repositório e no mesmo Postgres (schemas separados: `financeiro` é o de vocês).
3. Leia **[`../CLAUDE.md`](../CLAUDE.md)** — regras que valem para o repositório inteiro (nunca escrever fora do próprio schema, nunca commitar dado real, convenção de branch por módulo).

## Escopo deste módulo (fora do módulo de pessoas)

Prestação de contas e relatórios a financiadores; orçamento, rubricas e remanejo de verba; despesas, notas fiscais e comprovantes; fontes de recurso e conciliação bancária; gestão de editais e propostas. (Ver `../pessoas/CONTEXTO_MDCA.md` §3.2 para a fronteira do lado de pessoas.)

## Stack e convenções

Este módulo é livre para escolher sua própria stack técnica, seu próprio processo de spec e suas próprias convenções de código — não precisa herdar as decisões de `pessoas/` além do que está fixado no contrato (schema Postgres próprio, nunca tocar `pessoas.*` exceto leitura de `pessoas.projeto`/`pessoas.ciclo`, nunca commitar segredo/dado real). Ao decidir a stack, vale seguir o mesmo espírito de `pessoas/docs/PADROES_TECNICOS.md`: documentar as escolhas por escrito antes de codificar, para quem entrar depois no time.

## Estrutura sugerida (a definir pelo time)

```
financeiro/
├── CONTEXTO_FINANCEIRO.md   # domínio, regras de negócio, stack — equivalente ao CONTEXTO_MDCA.md de pessoas
├── CLAUDE.md
├── specs/
├── docs/
├── backend/
└── frontend/
```
