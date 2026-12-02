# 015 — Painel de Indicadores e Exportação Completa

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-11-10). Cobre o épico **EP-10**, histórias **US-33** (painel de indicadores) e **US-35** (exportação completa), as duas Must Have do MVP. A **US-34** (conjunto padronizado por projeto) e a **US-36** (histórico de anos anteriores) são da Fase 2 e ficam para depois.
>
> **Numeração:** pela PADROES §0 esta spec seria a 010, que já é *equipe no ciclo*. Ficou 015. Se o time renumerar, esta acompanha.
>
> **A US-35 não pode ser cortada** (`CONTEXTO_MDCA.md` §14, "Nunca cortar"): é ela que impede a MDCA de ficar dependente da equipe depois do semestre.

## Problema

Hoje, para saber quantas crianças estão ativas, quantas estão em cada projeto ou como está a frequência, a coordenação monta planilha à mão. E se a equipe de desenvolvimento sumir depois do semestre, a MDCA precisa conseguir levar **todos** os seus dados para outro lugar, sozinha, em formato que abra em qualquer planilha.

## Fora de escopo

- **US-34 e US-36** (Fase 2).
- Gráficos e relatórios por parceiro: a estratégia acordada é oferecer sempre os mesmos números (`CONTEXTO_MDCA.md` §5.5).
- Exportar o **conteúdo** psicossocial. A RN08 diz que só o `psicologo` vê o conteúdo; ver a pergunta em aberto #1.
- Documentos anexados: o upload ainda não existe. Quando a 008 entrar, os arquivos entram na exportação.
- Atendimentos: quando a spec 007 entrar, o CSV de atendimentos entra na exportação **só com o metadado** (id, criança, data, profissional), sem o conteúdo (RN08). O metadado não é conteúdo psicossocial, e sem ele a MDCA perderia o registro de que os atendimentos aconteceram (constituição §5, revisão do PR #24).

## Regras de negócio

- **Origem rastreável (US-33):** todo número do painel sai de uma consulta aos registros, nunca de valor guardado à mão. Cada indicador diz como é calculado.
- **Por perfil (US-33):** cada papel só vê os indicadores compatíveis com o que já pode ler.
- **Exportação pelo backend, sempre auditada** (US-35, `PADROES_TECNICOS.md`): gerar o arquivo é uma ação de auditoria com autor e momento. O arquivo **não fica guardado** no servidor; é gerado e entregue na hora.
- **Sem dado de criança em log** (constituição §1): a auditoria registra *que* houve exportação, quem fez e o que entrou, nunca o conteúdo.
- **RN08 vale para a exportação:** nem o `admin` recebe conteúdo psicossocial.

## Comportamento esperado

**Painel (US-33)**
- Dado a coordenação, quando abre o painel, então vê:
  - crianças ativas;
  - matrículas ativas por projeto (com vagas totais e ocupadas);
  - frequência média do período escolhido (padrão: últimos 30 dias);
  - pendências abertas: candidatos aguardando na fila, CRAS pendente, crianças sem consentimento (spec 014), chamadas não lançadas de sessões passadas e crianças com faltas seguidas acima do limite (spec 006).
- Dado um número do painel, então a resposta traz junto **como ele é calculado**, em texto curto (ex.: "matrículas com status `ativa` no ciclo em execução").
- Dado um **educador**, então o painel mostra só os indicadores dos ciclos dele: crianças matriculadas, frequência e chamadas pendentes desses ciclos.
- Dado um **psicólogo**, então o painel mostra só o total de crianças ativas.

**Exportação completa (US-35)**
- Dado a coordenação ou o admin, quando pede a exportação completa, então recebe **um arquivo `.zip` com um CSV por entidade**: famílias, responsáveis, crianças, fila de espera, projetos, ciclos, grade, matrículas, sessões, presenças, consentimentos, usuários (sem senha) e auditoria. Também vai um `LEIA-ME.txt` explicando cada arquivo e cada coluna, em português.
- Dado o arquivo, quando aberto numa planilha comum, então os dados aparecem certos: UTF-8 com BOM, separador `;` (padrão do Excel em português) e datas em `AAAA-MM-DD`.
- Dado a exportação, quando executada, então gera um registro de auditoria `exportar` com o autor, o momento e a contagem de linhas por arquivo.
- Dado qualquer outro papel, então recebe 403.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Painel de indicadores | completo | completo | seus ciclos | só o total |
| Exportação completa | sim | sim | — | — |

## Dados

Nenhuma tabela nova. O painel e a exportação **leem** das tabelas das specs 001 a 006 e 014, que desde a `0008_public` estão no schema `public`. A exportação lê **só as tabelas deste módulo** (`TABELAS_DO_MODULO`): as do financeiro são do outro time, que faz a própria exportação.

## Critérios de aceite

- [ ] `GET /indicadores?de=&ate=` devolve os números da coordenação, cada um com a explicação do cálculo, e bate com uma contagem feita direto no banco.
- [ ] Educador vê só os números dos seus ciclos; psicólogo vê só o total de crianças ativas.
- [ ] `GET /exportacao` devolve o `.zip` com um CSV por entidade e o `LEIA-ME.txt`; o arquivo abre no Excel e no LibreOffice com acentos certos.
- [ ] A exportação nunca contém `senha_hash` nem conteúdo psicossocial; um teste confere as colunas de cada CSV.
- [ ] Toda exportação gera auditoria `exportar` com a contagem por arquivo.
- [ ] Educador e psicólogo recebem 403 na exportação.
- [ ] Com o volume do seed, a exportação termina em poucos segundos; com 150 crianças × 20 anos, o tamanho é estimado e documentado.

## Perguntas em aberto

1. **O conteúdo psicossocial entra na exportação?** Pela RN08 ninguém além do psicólogo vê. Opção: uma exportação separada, feita só pelo `psicologo`. Depende da spec 007.
2. **CSV basta, ou a MDCA quer também um formato que outro sistema leia direto** (JSON, por exemplo)? O CSV atende o "sem conhecimento técnico".
3. **Quais pendências importam no painel?** Esta spec propõe cinco; a coordenação pode querer outras.
4. **Frequência média de qual período?** O padrão proposto é dos últimos 30 dias.
5. **Os números que a MDCA divulga publicamente** (US-33): quais são? Assim o painel mostra exatamente esses.
