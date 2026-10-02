# Projeto-Gestao-MDCA

Monorepo com os dois módulos do sistema de gestão para a MDCA — Movimento pelos Direitos da Criança e do Adolescente (OSC de Porto Alegre/RS), desenvolvidos por equipes distintas na mesma disciplina (Prática em Engenharia de Software).

| Módulo | Pasta | Time | Status |
|---|---|---|---|
| Gestão de pessoas | [`pessoas/`](./pessoas/README.md) | Equipe de 6 pessoas | Em andamento — ver `pessoas/CONTEXTO_MDCA.md` |
| Financeiro | [`financeiro/`](./financeiro/README.md) | Outra equipe | Esqueleto de backend no ar; domínio ainda não começou — ver `financeiro/README.md` |

## Como os dois módulos se relacionam

- **Mesmo repositório Git, mesma instância de Postgres, schemas separados** (`pessoas` e `financeiro`) — cada módulo é dono exclusivo do seu schema, das suas migrations, do seu backend, das suas specs e do seu deploy. **CI ainda não existe em nenhum dos dois** (é a tarefa 1 de `pessoas/docs/TAREFAS_AULA_2026-10-01.md`).
- O único ponto de costura é a entidade **Projeto/Ciclo**, de propriedade do módulo de pessoas. O financeiro referencia essas tabelas por chave estrangeira entre schemas — nunca escreve nelas, nunca duplica o conceito de projeto/ano fiscal por conta própria.
- O contrato completo dessa fronteira — campos garantidos, o que pode e o que não pode mudar, autenticação de serviço a serviço, perguntas ainda em aberto entre os dois times — está em **[`CONTRATO-PROJETO-CICLO.md`](./CONTRATO-PROJETO-CICLO.md)**. Mudança nesses dados passa por lá antes de virar migration, dos dois lados.

## Ambiente local

`docker-compose.yml` (aqui na raiz) sobe **um único Postgres**, compartilhado pelos dois módulos, com os schemas `pessoas` e `financeiro` já criados (`infra/postgres-init/`). Cada módulo aponta sua própria `DATABASE_URL` para essa mesma instância, mudando só o schema/`search_path` usado pelas suas migrations.

```
docker compose up -d
```

Sem Docker na máquina — caso comum na WSL da faculdade — use `infra/postgres-local-sem-docker.sh`, que sobe um cluster equivalente sem `sudo`.

**O que já está publicado:** frontend em `https://projeto-gestao-mdca.pages.dev`, backend de pessoas em `https://projeto-gestao-mdca.onrender.com` e esqueleto do financeiro em `https://mdca-financeiro.onrender.com`, todos em `staging` contra o Supabase com dados fictícios. Runbook em `pessoas/docs/DEPLOY.md`.

## Convenções que valem para os dois módulos

- Branch com prefixo do módulo: `feat/pessoas/NNN-nome`, `feat/financeiro/NNN-nome`.
- PR mexe em um módulo só, salvo mudança no `CONTRATO-PROJETO-CICLO.md` (que exige revisão dos dois times).
- Nunca commitar `.env`, credencial ou dado real de criança/família — dados fictícios sempre em dev, nos dois módulos.
- Cada módulo é livre para escolher sua própria stack técnica (o de pessoas já decidiu a sua — ver `pessoas/docs/PADROES_TECNICOS.md`); a única coisa obrigatoriamente compartilhada é o Postgres e o contrato de Projeto/Ciclo.
