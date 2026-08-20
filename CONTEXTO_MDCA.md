# Projeto MDCA — Módulo de Gestão de Pessoas

> **Como usar este documento:** ele é o contexto-raiz do projeto. Se você é um agente de codificação (Claude Code) iniciando uma sessão neste repositório, leia-o inteiro antes de escrever qualquer linha. Ele contém o domínio, as restrições legais, as decisões de arquitetura já tomadas e a metodologia de trabalho acordada (SDD). Onde houver conflito entre este documento e uma instrução pontual do usuário, **pergunte** em vez de assumir.

---

## 1. Resumo executivo

Estamos construindo uma plataforma web para a **MDCA — Movimento pelos Direitos da Criança e do Adolescente**, uma OSC sem fins lucrativos de Porto Alegre/RS, como projeto da disciplina de Prática em Engenharia de Software (PUCRS).

A necessidade original relatada pela ONG foi *"controlar e monitorar projetos e iniciativas executados internamente e junto a parceiros"*. Depois da elicitação, o escopo foi dividido em dois módulos. **Este repositório trata exclusivamente do módulo de gestão de pessoas.**

**O sistema precisa responder, na prática, a perguntas como:**

- Quais crianças estão matriculadas em qual projeto, neste ciclo?
- Quem faltou, em qual dia, em qual projeto?
- Quem está na fila de espera e desde quando?
- Quantas crianças atendemos este ano? E em 2019?
- Quem alterou este cadastro, e quando?

---

## 2. O cliente

**MDCA — Movimento pelos Direitos da Criança e do Adolescente**
Av. Antônio Carvalho, 535 — Jardim Carvalho, Porto Alegre/RS
Atendimento: segunda a sexta, 8h–17h30

Atende crianças, adolescentes em vulnerabilidade social e suas famílias. Três eixos declarados: **educação** (reforço escolar, leitura), **nutrição** (refeições diárias) e **apoio psicossocial** (escuta, fortalecimento de vínculos familiares).

Trabalha com equipe fixa pequena e **voluntariado rotativo**, inclusive remoto (design, gestão de projetos, redes sociais, captação). O site divulga contadores públicos de crianças atendidas, refeições servidas e voluntários ativos.

**Capacidade atual: até 150 crianças.**

> Ponto em aberto: o site institucional diz "desde 1996", mas há referências a atuação desde o fim dos anos 1980. Não é relevante para o software, mas aparece em material institucional.

---

## 3. Escopo

### 3.1. Dentro do escopo (este repositório)

- Cadastro de **crianças e adolescentes**
- Cadastro de **famílias e responsáveis legais**
- **Fila de espera** (candidatos antes de terem vaga garantida)
- **Projetos** e seus **ciclos** anuais
- **Matrículas** (vínculo criança ↔ ciclo de projeto)
- **Presenças e faltas**, por projeto
- **Registro de atendimento psicossocial** com confidencialidade reforçada
- **Registro de entrega de benefícios** (ex.: cestas básicas) — quando o projeto prevê
- **Usuários, papéis e permissões**
- **Trilha de auditoria** (log de quem fez o quê)
- **Alertas por data** e visualização de tarefas por prazo
- **Exportação completa** dos dados

### 3.2. Fora do escopo (outro módulo / outra equipe)

- Prestação de contas e relatórios a financiadores
- Orçamento, rubricas, remanejo de verba
- Despesas, notas fiscais, comprovantes
- Fontes de recurso e conciliação bancária
- Gestão de editais e propostas

> **Importante:** o módulo financeiro existe e é feito por outra equipe. O ponto de costura entre os dois é a entidade **Projeto/Ciclo**, que é compartilhada conceitualmente. Não implemente nada financeiro aqui, mas **não modele Projeto de um jeito que impeça o financeiro de pendurar dados nele depois**.

---

## 4. Contexto organizacional (afeta decisões técnicas)

- **Duas turmas grandes trabalhando juntas (~40 pessoas).** Isso significa: convenções explícitas valem mais que elegância; qualquer coisa que exija coordenação fina entre muitas pessoas vai falhar.
- **A divisão é por fatia vertical de domínio**, não por camada. Cada time entrega da tela ao banco. Não existe "time de frontend" e "time de backend".
- **O semestre acaba.** O sistema precisa sobreviver sem seus autores. Isso torna documentação, exportação de dados e transferência de contas requisitos de primeira classe, não boas intenções.
- **Contas de serviço devem ficar em nome da MDCA**, com e-mail institucional — nunca no e-mail pessoal de um aluno.

---

## 5. Descobertas da elicitação

Tudo abaixo veio de conversa direta com a representante da MDCA. É informação de cliente, não suposição.

### 5.1. Projetos

- Existem pelo menos dois tipos: **(a)** edital lançado por governo ou empresa, ao qual a ONG submete proposta; **(b)** projeto da casa, idealizado internamente, para o qual buscam patrocinadores. Um terceiro tipo foi mencionado mas não registrado — **pergunta em aberto**.
- Projetos **duram cerca de um ano** e **podem ser renovados**.
- Quando renovam, **pode ser o mesmo projeto** — não um projeto novo.
- **Existe pelo menos um projeto que se mantém anualmente.**
- Cada projeto pode ocorrer em **dias da semana diferentes**.
- Os benefícios variam por projeto: às vezes há cesta básica, às vezes o benefício é apenas frequentar o espaço.

### 5.2. Cadastro de crianças e famílias

- O cadastro **varia conforme o projeto**.
- A criança **só é cadastrada quando a vaga está garantida**.
- Antes disso, fica em **fila de espera** — motivos: falta de vagas, família não estar em dia com o CRAS, entre outros.
- Para a fila, **o nome já basta** como dado mínimo (decisão do cliente, alinhada com minimização de dados da LGPD).
- Alguns cadastros **aguardam aprovação externa (CRAS)**; outros não.
- **Os responsáveis legais assinam** o consentimento.
- Crianças **podem parar de frequentar e voltar depois de muito tempo**. Por isso: **desativar, nunca excluir**.
- Querem **manter os dados por 20 anos**.

### 5.3. Presenças

- Contadas **por projeto**.
- Cada projeto pode ocorrer em dias diferentes.
- Hoje, os professores **geralmente têm um celular** para fazer a chamada, mas **anotam no papel e registram depois**.

### 5.4. Confidencialidade

- Existem **dados confidenciais preenchidos apenas pelos psicólogos**, que ninguém além deles vê.
- A coordenação deve saber **apenas** que o registro foi preenchido e que o psicólogo conversou com aquele candidato. **Nada do conteúdo.**
- **Apenas pessoas de dentro do time da MDCA terão acesso ao sistema.** Não há acesso externo (parceiros, famílias, financiadores).

### 5.5. Outras necessidades

- Unificar os dados em um lugar de fácil acesso, **separados por projeto**.
- **Alertas com data** e visualização de **tarefas divididas por prazo**.
- **Log/auditoria**: poder sinalizar quem fez o quê.
- **Dados históricos** são desejados (hoje o teto é 150 crianças, mas o histórico importa).
- Relatórios variam por projeto — a estratégia acordada é **oferecer sempre os mesmos insights e dados amostrados**, para que a ONG monte cada relatório específico a partir deles.

### 5.6. Perguntas ainda em aberto

Registre aqui as respostas quando chegarem. Não invente valores para nenhuma delas.

1. Qual é o **terceiro tipo de projeto**?
2. Cesta básica vai para a **família** ou para a **criança**? (Caso de irmãos em projetos diferentes.)
3. De onde veio o número **20 anos**? Suspeita: norma de conselho profissional sobre guarda de prontuário psicológico. Se for isso, o prazo pode se aplicar **só ao registro psicossocial**, e não a todo o cadastro.
4. Presença no papel é por **falta de sinal/dispositivo** na sala, ou por **hábito**? Define se precisamos de registro offline.
5. Com que frequência a coordenação senta no computador? (Define se alerta no portal funciona.)
6. Quando um psicólogo sai da ONG, **quem herda o acesso** ao histórico dele?
7. Existe **prazo após o qual um cadastro pode ser eliminado** a pedido do responsável?
8. Quantas pessoas há na coordenação, e alguém já usou algum sistema antes?

---

## 6. Regras de negócio derivadas

Estas regras já estão decididas e devem ser respeitadas na implementação.

| # | Regra |
|---|---|
| RN01 | Criança **nunca é excluída**. É desativada, com data e motivo. Pode ser reativada. |
| RN02 | A **fila de espera é separada do cadastro**. Só vira cadastro completo quando a vaga é garantida. |
| RN03 | Um **Projeto** é permanente; um **Ciclo** é a edição anual dele. Tudo que tem data pendura no Ciclo. |
| RN04 | Renovar um projeto **cria um novo Ciclo** vinculado ao mesmo Projeto — não um Projeto novo. |
| RN05 | Matrícula vincula **criança ↔ ciclo**, com data de entrada e possível data de saída. |
| RN06 | Presença é sempre relativa a uma **sessão** (data concreta de um ciclo), não a um projeto genérico. |
| RN07 | **Data da atividade** e **data do registro** são campos distintos. Registro retroativo é normal e esperado. |
| RN08 | O **conteúdo** do atendimento psicossocial é visível apenas ao papel `psicologo`. O **metadado** (que houve atendimento, com quem, quando) é visível à coordenação. |
| RN09 | Toda escrita relevante gera **registro de auditoria** com usuário, ação, entidade, identificador e momento. |
| RN10 | Consentimento do responsável legal é vinculado ao cadastro e pode ser **revogado**. |
| RN11 | Cadastro pode ter estado **"aguardando aprovação externa"** (ex.: CRAS) — que não bloqueia o registro, mas bloqueia a matrícula. |
| RN12 | Um ciclo tem **dias de ocorrência** próprios; sessões são geradas a partir deles. |

---

## 7. Requisitos não-funcionais

### 7.1. Proteção de dados (crítico)

Este é o requisito que mais restringe o projeto. Estamos lidando com **dados pessoais de crianças e adolescentes em vulnerabilidade** — categoria com proteção reforçada na LGPD (art. 14) e no ECA.

**Regras inegociáveis:**

- ❌ **Nunca** usar dado real da MDCA em ambiente de desenvolvimento ou teste. Sempre dados fictícios gerados.
- ❌ **Nunca** expor endpoint sem autenticação.
- ❌ **Nunca** tornar bucket de arquivos público.
- ❌ **Nunca** commitar `.env`, `env-vars.yaml`, credenciais ou dump de banco.
- ❌ **Nunca** logar dado pessoal em log de aplicação (nome, endereço, documento).
- ✅ Minimização: só coletar o que tem uso declarado pela ONG.
- ✅ Acesso restrito por papel, verificado no backend (nunca só no frontend).
- ✅ Trilha de auditoria em toda operação sensível.

### 7.2. Retenção de 20 anos

Volume não é problema: 150 crianças/ano × 20 anos são poucos milhares de registros de pessoa e algumas centenas de milhares de linhas de presença. Cabe em qualquer Postgres gratuito.

Os problemas reais são dois:

1. **Base legal.** Confirmar com o cliente de onde vem o prazo (ver pergunta em aberto #3). É provável que 20 anos se apliquem só ao prontuário psicossocial.
2. **Sobrevivência do sistema.** Prometer guarda de 20 anos num sistema mantido por estudantes é irresponsável **a menos que** exista exportação completa em formato aberto, executável pela própria coordenação, sem depender de ninguém do time. Isso é `Must`.

### 7.3. Outros

- **Uso em celular** é provável (chamada em sala) — interface responsiva.
- **Rotatividade de voluntários** significa que a ferramenta precisa ser autoexplicativa. Se exigir treinamento, degrada sozinha em poucos meses.
- **Onboarding/offboarding de usuário** precisa ser trivial para a coordenação.

---

## 8. Arquitetura e stack

A stack foi **definida pela turma** seguindo o guia do Prof. Filipo Novo Mór ("Como Publicar uma Aplicação Web Gratuita na Nuvem"). **Não é ponto de discussão.**

| Camada | Tecnologia | Hospedagem |
|---|---|---|
| Frontend | Aplicação web (build estático) | Cloudflare Pages |
| Backend | Python + FastAPI | Google Cloud Run |
| Banco | PostgreSQL | Neon |
| Arquivos | Object storage S3-compatible | Cloudflare R2 |
| Código | Git | GitHub |

Todos os serviços têm camada gratuita permanente.

### 8.1. O que herdar do guia

- A topologia inteira (Pages + Cloud Run + Neon + R2)
- Deploy do backend via `gcloud run deploy --source .` (buildpacks, sem Dockerfile)
- Frontend publicado automaticamente a cada push na `main`
- Configuração exclusivamente por variável de ambiente
- `.gitignore` cobrindo `.env` e `env-vars.yaml`

### 8.2. O que **NÃO** herdar do guia

O guia foi escrito para um cadastro de produtos didático. Três padrões dele são inaceitáveis aqui:

| Padrão do guia | Por que não serve | O que fazer |
|---|---|---|
| `--allow-unauthenticated` + `allow_origins=["*"]` sem login | Deixa qualquer pessoa da internet ler e escrever dados de criança | Autenticação obrigatória; CORS restrito à origem do Pages |
| Bucket R2 público (`r2.dev subdomain`) | O próprio guia avisa para nunca usar com dado sigiloso | Bucket privado + URL assinada de curta duração. Melhor ainda: adiar upload de arquivo na v1 |
| `CREATE TABLE IF NOT EXISTS` no startup | Não aplica alterações de schema; com ~40 devs cada banco vira um diferente | **Migrations versionadas (Alembic)**, revisadas por PR |

### 8.3. Ajuste compatível

O Cloudflare Pages suporta build. Basta preencher *Build command* e *Build output directory* em vez de deixar em branco. Ou seja: dá para usar um framework de frontend moderno **sem sair da plataforma do guia**. Com uma aplicação deste tamanho, HTML/JS puro seria doloroso.

### 8.4. Ambientes

| Ambiente | Onde | Dados |
|---|---|---|
| Local | Docker Compose com Postgres | Fictícios (seed) |
| Staging | Cloud Run + Neon (branch/projeto separado) | Fictícios |
| Produção | Cloud Run + Neon | Reais, só após entrega |

**Ninguém desenvolve apontando para o banco compartilhado.**

---

## 9. Modelo de dados proposto

Ponto de partida, não verdade final. Domínio nomeado em **português** (é o vocabulário do cliente e da turma); termos técnicos em inglês.

### 9.1. Identidade e acesso

```
usuario           (id, nome, email, ativo, criado_em)
papel             (id, codigo, descricao)
usuario_papel     (usuario_id, papel_id)
log_auditoria     (id, usuario_id, acao, entidade, entidade_id,
                   ocorrido_em, detalhes_json)
```

Papéis previstos: `admin`, `coordenacao`, `educador`, `psicologo`.

### 9.2. Pessoas

```
familia           (id, nome_referencia, endereco, observacoes,
                   criado_em)

responsavel       (id, familia_id, nome, parentesco, telefone,
                   email, documento)

crianca           (id, familia_id, nome, data_nascimento,
                   ativo, desativado_em, motivo_desativacao,
                   criado_em)

consentimento     (id, crianca_id, responsavel_id, tipo,
                   assinado_em, revogado_em, arquivo_ref)

fila_espera       (id, nome, contato_responsavel,
                   projeto_interesse_id, situacao_cras,
                   status, entrou_em, observacao)
```

`fila_espera` é deliberadamente **enxuta e desacoplada** de `crianca`. A promoção fila → cadastro é uma operação explícita.

### 9.3. Projetos

```
projeto           (id, nome, tipo, eixo, descricao, ativo)

ciclo             (id, projeto_id, ano, data_inicio, data_fim,
                   vagas, status, renovacao_de_ciclo_id)

dia_atividade     (id, ciclo_id, dia_semana, hora_inicio, hora_fim)

matricula         (id, crianca_id, ciclo_id, data_entrada,
                   data_saida, status)
```

`projeto.tipo`: `edital_externo`, `projeto_da_casa`, `a_definir` (o terceiro tipo ainda desconhecido).

### 9.4. Presença

```
sessao            (id, ciclo_id, data, observacao)

presenca          (id, sessao_id, matricula_id, status,
                   registrado_por_usuario_id, registrado_em)
```

`presenca.status`: `presente`, `falta`, `falta_justificada`.
Note a separação entre `sessao.data` (quando aconteceu) e `presenca.registrado_em` (quando foi lançado) — RN07.

### 9.5. Psicossocial

```
atendimento_psicossocial
                  (id, crianca_id, profissional_usuario_id,
                   data_atendimento, criado_em)

atendimento_conteudo
                  (atendimento_id, conteudo)
```

Tabela separada de propósito: o metadado é consultável pela coordenação; o conteúdo só pelo papel `psicologo`. A separação física torna o controle de acesso mais difícil de furar por acidente.

### 9.6. Benefícios

```
entrega_beneficio (id, ciclo_id, familia_id, crianca_id,
                   tipo, quantidade, entregue_em,
                   registrado_por_usuario_id)
```

`familia_id` e `crianca_id` mutuamente exclusivos até a pergunta em aberto #2 ser respondida.

---

## 10. Modelo de permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Cadastro de criança | CRUD | CRUD | leitura | leitura |
| Família / responsáveis | CRUD | CRUD | leitura | leitura |
| Fila de espera | CRUD | CRUD | — | — |
| Projetos e ciclos | CRUD | CRUD | leitura | leitura |
| Matrículas | CRUD | CRUD | leitura | leitura |
| Presenças | CRUD | CRUD | criar/editar (seus ciclos) | — |
| Atendimento (metadado) | leitura | leitura | — | CRUD |
| Atendimento (conteúdo) | — | — | — | CRUD |
| Benefícios | CRUD | CRUD | leitura | — |
| Usuários e papéis | CRUD | leitura | — | — |
| Auditoria | leitura | leitura | — | — |

Observe que **nem `admin` vê o conteúdo psicossocial**. Isso é intencional e reflete o que o cliente pediu. A tentativa de acesso deve ser auditada.

**Autorização é verificada no backend, sempre.** Esconder botão no frontend não é controle de acesso.

---

## 11. Metodologia: SDD (Spec-Driven Development)

Adotamos desenvolvimento guiado por especificação. Com ~40 pessoas, a especificação escrita é o único mecanismo de coordenação que escala — e é também o que torna o trabalho com agentes de codificação previsível.

### 11.1. O princípio

**A especificação é a fonte da verdade; o código é uma consequência dela.** Não se abre um PR de funcionalidade sem que exista uma spec aprovada. Mudou o comportamento? Muda a spec primeiro.

### 11.2. O fluxo

```
1. SPEC      → o quê e por quê (sem solução técnica)
2. PLANO     → como, tecnicamente (contratos, schema, decisões)
3. TAREFAS   → decomposição executável e verificável
4. CÓDIGO    → implementação, com a spec como critério de aceite
```

Cada etapa é revisada antes da seguinte. O ganho maior está entre 1 e 2: é onde as ambiguidades aparecem barato.

### 11.3. Onde as specs vivem

```
specs/
  000-constituicao.md          # princípios inegociáveis do projeto
  001-cadastro-crianca/
    spec.md
    plano.md
    tarefas.md
  002-fila-espera/
  003-projetos-e-ciclos/
  004-matriculas/
  005-presencas/
  006-psicossocial/
  007-auditoria/
```

A **constituição** contém o que nunca muda: as regras de proteção de dados da seção 7.1, a exigência de autorização no backend, a proibição de dado real em desenvolvimento, a obrigatoriedade de migrations versionadas.

### 11.4. Modelo de spec

```markdown
# [NNN] Título da funcionalidade

## Problema
Que necessidade da MDCA isto resolve? Cite a descoberta de elicitação
correspondente.

## Fora de escopo
O que explicitamente NÃO faz parte.

## Regras de negócio
Referencie as RNs da seção 6 ou defina novas.

## Comportamento esperado
Cenários em linguagem natural, incluindo os casos de erro.

## Permissões
Quem pode fazer o quê.

## Dados
Entidades e campos envolvidos.

## Critérios de aceite
Lista verificável. Se não dá para testar, não é critério.

## Perguntas em aberto
O que ainda depende do cliente.
```

### 11.5. Como o agente deve se comportar

- **Não escreva código sem spec aprovada.** Se pedirem implementação sem spec, ofereça escrever a spec primeiro.
- **Não invente regra de negócio.** Se a spec não cobre um caso, registre em "Perguntas em aberto" e pergunte.
- **Não altere schema fora de migration.** Toda mudança de banco é uma migration nova; migration já aplicada nunca é editada.
- **Não relaxe segurança para destravar tarefa.** Se um endpoint não funciona por causa de autenticação, corrija a autenticação — não a remova.
- **Prefira a solução óbvia.** O código será lido e mantido por dezenas de estudantes e depois por ninguém.

> Existem ferramentas que automatizam este fluxo (o *spec-kit* do GitHub é uma delas). Vale avaliar, mas o fluxo acima funciona só com pastas e markdown. Verifique a documentação atual antes de adotar qualquer ferramenta.

---

## 12. Estrutura do repositório

```
.
├── CONTEXTO_MDCA.md          # este documento
├── CLAUDE.md                 # instruções curtas para o agente
├── docker-compose.yml        # Postgres local
├── specs/                    # ver seção 11.3
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── Procfile
│   ├── alembic.ini
│   ├── migrations/
│   ├── app/
│   │   ├── core/             # config, segurança, dependências
│   │   ├── models/
│   │   ├── schemas/          # Pydantic
│   │   ├── routers/          # um por domínio
│   │   ├── services/
│   │   └── auth/
│   ├── seeds/                # gerador de dados fictícios
│   └── tests/
└── frontend/
    └── src/
```

---

## 13. Convenções

- **Idioma:** domínio em português; termos técnicos em inglês; comentários e commits em português.
- **Banco:** tabelas no singular e em snake_case; chave primária `id`; timestamps `criado_em` / `atualizado_em`.
- **API:** REST, recursos no plural (`/api/criancas`), verbos HTTP padrão, erro em formato consistente.
- **Migrations:** Alembic, numeração sequencial, uma migration por PR, nunca editar migration já aplicada. **O time de plataforma é dono do schema** — migration só entra via PR revisado.
- **Branches:** `main` protegida; feature branch por spec (`feat/001-cadastro-crianca`).
- **PR:** pequeno, com referência à spec, revisão obrigatória.
- **Formatação:** linter e formatter rodando no CI. Formatação nunca é assunto de code review.
- **Segredos:** só em variável de ambiente. Nenhuma credencial no repositório, nem em exemplo.

---

## 14. Plano de execução

### Fase 0 — Plataforma (bloqueia todo o resto)

Entregue pelo time de infraestrutura antes de qualquer time de domínio começar:

- [ ] Repositório com estrutura, `.gitignore`, README de setup
- [ ] `docker-compose.yml` com Postgres local
- [ ] Alembic configurado; primeira migration: `usuario`, `papel`, `usuario_papel`, `log_auditoria`
- [ ] Autenticação ponta a ponta, com um endpoint protegido de exemplo
- [ ] Middleware/dependência de autorização por papel
- [ ] Registro automático de auditoria
- [ ] CI: lint, testes, migration check
- [ ] Staging no ar, mesmo com tela vazia
- [ ] Gerador de dados fictícios (150 crianças, famílias, projetos, presenças)
- [ ] `specs/000-constituicao.md` escrita

### Fase 1 — Núcleo

Projeto → Ciclo → Dia de atividade. Tudo depende disso.

### Fase 2 — Paralelizável

Cadastro de criança/família · Fila de espera · Matrículas

### Fase 3

Presenças · Psicossocial · Benefícios

### Fase 4

Alertas e prazos · Exportação completa · Indicadores agregados

### Fase 5 — Entrega e saída

- [ ] Transferência das contas de serviço para a MDCA
- [ ] Exportação testada pela própria coordenação
- [ ] Documentação de operação
- [ ] Handover para a próxima turma

---

## 15. Riscos conhecidos

| Risco | Impacto | Mitigação |
|---|---|---|
| Vazamento de dado de criança | Gravíssimo, legal e reputacional | Dados fictícios em dev; auth obrigatória; bucket privado; auditoria |
| Sistema sem mantenedor após o semestre | Alto | Exportação aberta; documentação; contas em nome da ONG |
| 40 pessoas no mesmo schema | Alto | Dono único do schema; migration por PR |
| Ferramenta exigir treinamento | Médio-alto | Interface autoexplicativa; voluntariado é rotativo |
| Escopo crescer para o financeiro | Médio | Fronteira declarada na seção 3.2 |
| Presença sem sinal na sala | Médio | Confirmar pergunta em aberto #4 antes de decidir sobre offline |

---

## 16. Glossário

| Termo | Significado |
|---|---|
| **MDCA** | Movimento pelos Direitos da Criança e do Adolescente — o cliente |
| **OSC** | Organização da Sociedade Civil |
| **CRAS** | Centro de Referência de Assistência Social — pode precisar aprovar cadastros |
| **ECA** | Estatuto da Criança e do Adolescente |
| **LGPD** | Lei Geral de Proteção de Dados |
| **Projeto** | Iniciativa permanente da ONG |
| **Ciclo** | Edição anual concreta de um projeto |
| **Sessão** | Uma data específica de atividade dentro de um ciclo |
| **Matrícula** | Vínculo entre uma criança e um ciclo |
| **Fila de espera** | Candidatos antes de vaga garantida |
| **SDD** | Spec-Driven Development |
| **Edital** | Chamada pública de financiamento à qual a ONG submete proposta |
