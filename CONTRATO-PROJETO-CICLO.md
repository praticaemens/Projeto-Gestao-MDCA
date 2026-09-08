# Contrato: Projeto e Ciclo

> Fronteira de dados entre o módulo `pessoas/` e o módulo `financeiro/`. **Status: rascunho do lado de pessoas, pendente de validação com o time de financeiro.** Qualquer mudança neste documento depois de validado exige acordo registrado dos dois times — não é um arquivo que um lado edita sozinho.

## Por que este documento existe

Os dois módulos são independentes (schema próprio, backend próprio, time próprio), mas compartilham a mesma instância de Postgres e um conceito de domínio comum: **Projeto** (permanente) e **Ciclo** (sua edição anual — RN03/RN04 do módulo pessoas). O financeiro precisa amarrar orçamento, prestação de contas e editais a um projeto/ciclo real; pessoas precisa que ninguém altere ou duplique esse conceito por fora. Este documento é o contrato que resolve essa tensão sem forçar os dois módulos a virar um só.

## Regra de propriedade

- **`pessoas` é dono de `Projeto` e `Ciclo`** — schema, migrations, regras de ciclo de vida (nunca excluído, renovação cria Ciclo novo no mesmo Projeto, etc.).
- **`financeiro` nunca escreve em `pessoas.projeto` nem `pessoas.ciclo`.** Leitura é permitida via referência entre schemas (mesma instância Postgres — ver `../docker-compose.yml` na raiz), nunca escrita.
- Mudar um campo desta superfície (remover, renomear, mudar tipo) é mudança de contrato: atualizar este documento **e** registrar o acordo na seção "Histórico de mudanças" antes de a migration entrar em produção.

## Superfície pública (o que `financeiro` pode referenciar)

### Tabela `pessoas.projeto`

| Campo | Tipo | Estável? | Observação |
|---|---|---|---|
| `id` | inteiro/UUID | **Sim, para sempre** | Nunca muda, nunca é reciclado, mesmo com projeto inativo. É a chave que o financeiro guarda para "este projeto" ao longo dos anos. |
| `nome` | texto | Sim | |
| `tipo` | enum: `edital_externo` \| `projeto_da_casa` \| `a_definir` | **Não fechado** | O terceiro tipo real ainda não foi confirmado pelo cliente (ver pergunta em aberto #1 abaixo) — o enum pode ganhar um valor novo. Não codificar lógica financeira que assuma só esses três. |
| `eixo` | texto/enum | Sim | educação / nutrição / apoio psicossocial. **Nota para quem escrever a spec 002 (achado em revisão adversarial da spec 001):** a spec 001 criou uma tabela `eixo_atuacao`/`organizacao_eixo` (M:N) só para as necessidades de `organizacao` — **não copie esse padrão por precedente**. `projeto.eixo` já é campo escalar, estável e prometido ao financeiro nesta linha; virar M:N quebraria esse contrato (o financeiro só tem `GRANT` nas colunas de `projeto`/`ciclo`, não em `eixo_atuacao`). Se a spec 002 quiser vocabulário único entre `organizacao` e `projeto` (evitar `projeto.eixo` divergir do que `eixo_atuacao` lista), a opção que preserva a promessa acima é uma FK escalar (`projeto.eixo_atuacao_id → eixo_atuacao.id`, um valor só por projeto) — nunca uma tabela de junção. |
| `ativo` | booleano | Sim | Nunca vira `false` por exclusão — só por desativação explícita (RN01-análogo). Projeto inativo continua existindo e sendo referenciável. |

### Tabela `pessoas.ciclo`

| Campo | Tipo | Estável? | Observação |
|---|---|---|---|
| `id` | inteiro/UUID | **Sim, para sempre** | |
| `projeto_id` | FK → `pessoas.projeto.id` | Sim | |
| `ano` | inteiro | Sim | |
| `data_inicio`, `data_fim` | data | Sim | Vigência do ciclo — pergunta em aberto #3 sobre alinhamento com ano fiscal. |
| `status` | enum: `planejado` \| `em_execucao` \| `encerrado` | Sim | Um ciclo `encerrado` vira somente-leitura do lado de pessoas — ver pergunta em aberto #5. |
| `vagas` | inteiro | Sim, mas relevância pro financeiro é pergunta em aberto | Ver #4. |
| `renovacao_de_ciclo_id` | FK → `pessoas.ciclo.id`, nullable | Sim | Cadeia de continuidade entre ciclos do mesmo projeto — usar isso, não `ano`, para rastrear "o mesmo projeto ao longo do tempo" dentro de um ano específico. |

## Mecanismo técnico

Mesma instância Postgres (`docker-compose.yml` na raiz local; um projeto Supabase só em staging/produção), schemas `pessoas` e `financeiro` separados. `financeiro` lê `pessoas.projeto`/`pessoas.ciclo` via FK entre schemas ou consulta direta, com uma **role de banco somente leitura**, concedida (`GRANT SELECT`) apenas nessas duas tabelas — nunca acesso amplo ao schema `pessoas` inteiro (lá moram `crianca`, `familia`, `atendimento_conteudo`, dados protegidos por LGPD/ECA que o financeiro não tem motivo para ver). Esse GRANT é gerenciado por uma migration do módulo pessoas, revisada com atenção redobrada por afetar outro módulo.

Autenticação de aplicação (login humano, RBAC de `admin`/`coordenacao`/etc.) **não é compartilhada** — cada módulo mantém seu próprio `usuario`. Se o backend do financeiro precisar chamar alguma rota HTTP do backend de pessoas no futuro (além do acesso direto ao banco), isso exige um mecanismo de serviço-a-serviço próprio (API key ou client credential), ainda não definido — não inventar um agora sem necessidade concreta.

## O que **não** está nesta superfície, nunca

Orçamento, rubrica, despesa, nota fiscal, fonte de recurso, conciliação bancária, edital/proposta — tudo isso mora inteiramente no schema `financeiro`, referenciando `projeto_id`/`ciclo_id`. Pessoas nunca ganha campo financeiro no seu schema.

## Perguntas em aberto — resolver com o time de financeiro antes de implementar o acesso

1. O `tipo` do projeto (edital externo / projeto da casa / terceiro tipo ainda desconhecido pelo cliente) determina qual fluxo financeiro se aplica? Se sim, o valor do terceiro tipo pode depender de uma necessidade financeira, não só operacional — avisar o time de pessoas assim que souberem.
2. O campo `responsavel` do projeto — que existe no backlog de pessoas (US-05) mas ainda não foi formalizado no schema — precisa ser a mesma pessoa que aprova/assina do lado financeiro? Se sim, isso é outro ponto de costura (provavelmente via um cadastro de funcionário, ainda não modelado em nenhum dos dois módulos).
3. O ano fiscal do financeiro corresponde exatamente a `ciclo.data_inicio`/`data_fim`, ou pode divergir (ex.: verba aprovada num ano cobre atividade que só começa no ciclo seguinte)?
4. `ciclo.vagas` importa para algum cálculo financeiro (ex.: financiamento per capita)?
5. Quando um `ciclo` muda para `encerrado`, o financeiro precisa ser notificado ativamente (ex.: para disparar prestação de contas) ou basta consultar sob demanda?

## Histórico de mudanças

_(preencher conforme o contrato evoluir: data, o que mudou, quem validou de cada lado)_

| Data | Mudança | Validado por (pessoas) | Validado por (financeiro) |
|---|---|---|---|
| — | Rascunho inicial, unilateral (lado pessoas) | — | — |
| 2026-09-08 | Trocado Neon por Supabase como provedor do Postgres compartilhado. Mecanismo técnico não muda (mesma instância, mesmos schemas, mesmo GRANT SELECT) — só onde a instância mora | pessoas (a validar) | — |
