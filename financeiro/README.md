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

### O que já foi documentado por vocês (E1)

Anotado aqui a partir do documento de entrega **"E1 Prática em Engenharia de Software"** (Bryan Melo, Gabriel Vieira, Guilherme Sanches, Pedro Munhoz), para que o time de pessoas não precise reabrir o PDF a cada dúvida. **Se algo aqui estiver desatualizado, a versão de vocês vence — corrijam este trecho.**

| Camada | Escolha registrada no E1 |
|---|---|
| Frontend | React (SPA); React Native/PWA como possibilidade da 2ª sprint |
| Backend | Python — **Django ou FastAPI, ainda em aberto** |
| Banco | PostgreSQL, mesmo projeto Supabase do módulo de pessoas — região **`us-east-1` (N. Virginia)** |
| Storage | Cloudflare R2 (ou S3), guardando só a URL no banco |
| Auth | Django auth e/ou JWT, RBAC por papel (Diretoria, Tesouraria, Coordenador, Admin) |
| Hospedagem | **Render ou Railway** (free tier) — deploy na **região Virginia**, ao lado do banco (combinado com o time de pessoas em 2026-09-15) |
| Segurança | HTTPS obrigatório; **backups automáticos diários do banco** — ver nota abaixo: o plano Free do Supabase não faz |

Dois pontos que valem atenção dos dois lados:

- **A região importa mais que o provedor.** Cada consulta ao banco paga a distância entre o backend e o Supabase. Com o banco em Virginia, um backend em Oregon, Frankfurt ou Singapura fica lento em toda tela, especialmente relatório com muitas consultas. Render e Railway têm Virginia — escolher essa ao criar o serviço (motivo completo em `../pessoas/docs/PADROES_TECNICOS.md` §1).
- **Hospedagem diferente é esperado, não é problema.** O módulo de pessoas usa Cloudflare Pages + Cloud Run (herdado do guia do professor). O único recurso compartilhado é a instância do Postgres — cada módulo faz o próprio deploy.
- **Correção (2026-09-15): o plano Free do Supabase não faz backup nenhum** — backup diário só existe a partir do Pro (US$ 25/mês por organização, 7 dias de retenção). Os "backups automáticos diários" do E1 não existem hoje. O time de pessoas implantou um backup próprio **só do schema `pessoas`** (`../pessoas/docs/BACKUP.md`: dump diário cifrado, role somente leitura, bucket privado no R2). O schema `financeiro` precisa do de vocês — o mesmo script serve com outro schema e outra role, se quiserem reaproveitar. Outro limite do Free que afeta os dois lados: o projeto **pausa** depois de ~7 dias de pouca atividade.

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

## Estado em 2026-09-30

**Existe um esqueleto de backend em `backend/`**, escrito por quem mantém o módulo `pessoas` para este módulo não precisar reinventar infraestrutura. Ele sobe, responde `/saude`, devolve erro no mesmo envelope do outro módulo e tem o Alembic já escopado ao schema `financeiro`. São 6 testes passando e **nenhuma linha de domínio** — lançamento, rubrica e prestação de contas são deste time.

Duas coisas dependem de decisão deste time antes da primeira rota:

1. **Django ou FastAPI.** O esqueleto assumiu FastAPI para poder existir. Trocar custa ~150 linhas.
2. **Como este módulo autentica.** O login é um só, e mora no módulo pessoas. Há dois caminhos, com custos diferentes — estão descritos em `docs/PADROES_TECNICOS.md` §3. Enquanto não houver decisão, não há rota de domínio.

Leia `CLAUDE.md` antes de codificar aqui, e `docs/DEPLOY.md` para publicar.
