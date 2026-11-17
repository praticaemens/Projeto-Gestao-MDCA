# Projeto MDCA — Módulo de Gestão de Pessoas

> **Como usar este documento:** ele é o contexto-raiz do **módulo de gestão de pessoas** — um dos dois módulos deste monorepo (o outro é `financeiro/`, ver `../README.md` e `../CONTRATO-PROJETO-CICLO.md`). Se você é um agente de codificação (Claude Code) iniciando uma sessão neste módulo, leia-o inteiro antes de escrever qualquer linha. Ele contém o domínio, as restrições legais, as decisões de arquitetura já tomadas e a metodologia de trabalho acordada (SDD). Onde houver conflito entre este documento e uma instrução pontual do usuário, **pergunte** em vez de assumir.

---

## 1. Resumo executivo

Estamos construindo uma plataforma web para a **MDCA — Movimento pelos Direitos da Criança e do Adolescente**, uma OSC sem fins lucrativos de Porto Alegre/RS, como projeto da disciplina de Prática em Engenharia de Software (PUCRS).

A necessidade original relatada pela ONG foi *"controlar e monitorar projetos e iniciativas executados internamente e junto a parceiros"*. Depois da elicitação, o escopo foi dividido em dois módulos. **Esta pasta (`pessoas/`) trata exclusivamente do módulo de gestão de pessoas** — o financeiro é outro módulo, de outra equipe, no mesmo repositório (`financeiro/`).

**O sistema precisa responder, na prática, a perguntas como:**

- Quais crianças estão matriculadas em qual projeto, neste ciclo?
- Quem faltou, em qual dia, em qual projeto?
- Quem está na fila de espera e desde quando?
- Quantas crianças atendemos este ano? E em 2019?
- Quem alterou este cadastro, e quando?

---

## 2. O cliente

> Endereço, horário e detalhes de voluntariado remoto abaixo vêm do material institucional público da MDCA (site institucional), não da elicitação direta — fonte permitida pelas premissas do backlog (`MDCA_Pessoas_Requisitos (1).docx` §8), mas vale menos que informação confirmada pela representante da MDCA se algum dia divergirem.

**MDCA — Movimento pelos Direitos da Criança e do Adolescente**
Av. Antônio Carvalho, 535 — Jardim Carvalho, Porto Alegre/RS
Atendimento: segunda a sexta, 8h–17h30

Atende crianças, adolescentes em vulnerabilidade social e suas famílias. Três eixos declarados: **educação** (reforço escolar, leitura), **nutrição** (refeições diárias) e **apoio psicossocial** (escuta, fortalecimento de vínculos familiares).

Trabalha com equipe fixa pequena e **voluntariado rotativo**, inclusive remoto (design, gestão de projetos, redes sociais, captação). O site divulga contadores públicos de crianças atendidas, refeições servidas e voluntários ativos.

**Capacidade atual: até 150 crianças.**

> Ponto em aberto: o site institucional diz "desde 1996", mas há referências a atuação desde o fim dos anos 1980. Não é relevante para o software, mas aparece em material institucional.

---

## 3. Escopo

### 3.1. Dentro do escopo (este módulo)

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
- **Cadastro de funcionários e voluntários** (dados pessoais, admissionais e documentação — RH), substituindo as fichas de papel hoje usadas. Adicionado por revisão cruzada com o material institucional da MDCA (ver `MDCA_Pessoas_Requisitos_Correcoes.docx`, EP-13). Não se confunde com o cadastro de **usuário do sistema** (acesso), que é outra entidade — ver spec 001.

### 3.2. Fora do escopo (outro módulo / outra equipe)

- Prestação de contas e relatórios a financiadores
- Orçamento, rubricas, remanejo de verba
- Despesas, notas fiscais, comprovantes
- Fontes de recurso e conciliação bancária
- Gestão de editais e propostas

> **Importante:** o módulo financeiro existe, é feito por outra equipe, e vive no mesmo repositório (`../financeiro/`) e no mesmo banco Postgres, em schema separado (`financeiro`, vs. `pessoas` aqui). O ponto de costura entre os dois é a entidade **Projeto/Ciclo** — este módulo é dono dela; o financeiro referencia `pessoas.projeto`/`pessoas.ciclo` por chave estrangeira entre schemas, nunca escreve nelas. O contrato completo (campos garantidos, o que pode mudar, o que não pode) está em `../CONTRATO-PROJETO-CICLO.md` — qualquer mudança em `Projeto`/`Ciclo` passa por lá antes de virar migration. Não implemente nada financeiro aqui.

---

## 4. Contexto organizacional (afeta decisões técnicas)

- **Este módulo (gestão de pessoas) é desenvolvido por uma equipe de 6 pessoas.** É o tamanho de time que efetivamente mexe no schema `pessoas` e neste código — as regras de disciplina de schema/migration/spec valem por boa prática de qualquer forma, mas o risco de "muita gente pisando no mesmo schema sem perceber" aqui é moderado, não extremo.
- **O módulo financeiro é um projeto à parte, de outra equipe**, dentro da mesma disciplina (Prática em Engenharia de Software, ~40 pessoas na turma como um todo, divididas em várias frentes). Ele compartilha este repositório e o mesmo banco Postgres (schemas separados) com o módulo de pessoas — decisão tomada para simplificar a coordenação entre os dois times sem forçar um schema único. A integração de dados (além da referência a Projeto/Ciclo) segue sendo trabalho futuro — ver §3.2 e `../CONTRATO-PROJETO-CICLO.md`.
- **A divisão dentro da equipe é por fatia vertical de domínio quando fizer sentido**, não necessariamente por camada — mas com 6 pessoas, é aceitável que a mesma pessoa toque frontend e backend da própria funcionalidade sem que isso vire regra rígida.
- **O semestre acaba.** O sistema precisa sobreviver sem seus autores. Isso torna documentação, exportação de dados e transferência de contas requisitos de primeira classe, não boas intenções.
- **Contas de serviço devem ficar em nome da MDCA**, com e-mail institucional — nunca no e-mail pessoal de um aluno.

---

## 5. Descobertas da elicitação

Tudo abaixo veio de conversa direta com a representante da MDCA. É informação de cliente, não suposição.

### 5.1. Projetos

- Existem pelo menos dois tipos: **(a)** edital lançado por governo ou empresa, ao qual a ONG submete proposta; **(b)** projeto da casa, idealizado internamente, para o qual buscam patrocinadores. Um terceiro tipo foi mencionado mas não registrado. **Decisão da equipe:** seguir a implementação com apenas esses dois tipos (`edital_externo`, `projeto_da_casa`); o terceiro tipo não bloqueia o desenvolvimento — ver §5.6 #1 e §9.3.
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

1. Qual é o **terceiro tipo de projeto**? Ainda não sabemos — **não bloqueia o desenvolvimento**: seguimos com os dois tipos conhecidos (`edital_externo`, `projeto_da_casa`) e o valor `a_definir` fica reservado para quando a resposta chegar (§9.3). Não modelar como enum fechado de forma que impeça adicionar um terceiro valor depois.
2. Cesta básica vai para a **família** ou para a **criança**? (Caso de irmãos em projetos diferentes.)
3. ~~De onde veio o número 20 anos?~~ **Parcialmente respondido pelo cliente.** Duas coisas diferentes aqui — não misturar:
   - **Fato confirmado pela MDCA:** os 20 anos de guarda são uma exigência do governo, e a organização afirma ter permissão legal para reter os dados por esse período. Não temos, neste repositório, a citação exata da norma — se for necessária para a documentação acadêmica do projeto, é informação a buscar com a coordenação, não a inventar aqui.
   - **Ainda não respondido:** se o prazo vale para **todo o cadastro** ou só para o **prontuário psicossocial** — essa é exatamente a pergunta original do SPIKE-02 do backlog, e continua sem resposta explícita do cliente. **Decisão de trabalho da equipe, não fato confirmado:** até haver resposta, tratamos os 20 anos como aplicáveis de forma geral (ver §7.2), por ser a leitura mais conservadora — mas se o cliente confirmar depois que é só o psicossocial, os demais dados voltam a ter prazo de guarda em aberto.
   
   Isso **eleva a prioridade dos requisitos de segurança da seção 7.1** de qualquer forma: reter dado sensível de criança por duas décadas aumenta a superfície e o custo de qualquer vazamento — nenhuma das regras de segurança da constituição (`specs/000-constituicao.md` §1) é negociável em nome de prazo ou conveniência.
4. Presença no papel é por **falta de sinal/dispositivo** na sala, ou por **hábito**? Define se precisamos de registro offline.
5. Com que frequência a coordenação senta no computador? (Define se alerta no portal funciona.)
6. Quando um psicólogo sai da ONG, **quem herda o acesso** ao histórico dele?
7. Existe **prazo após o qual um cadastro pode ser eliminado** a pedido do responsável?
8. Quantas pessoas há na coordenação, e alguém já usou algum sistema antes?
9. **Como impedir (ou pelo menos detectar de forma mais forte) que um `admin` conceda acesso indevido a si mesmo ("conta fantasma")?** Decisão da equipe por ora: não implementar controle técnico adicional na v1 — confiamos que quem tem papel `admin` não vai abusar disso, e a criação de qualquer usuário (inclusive pelo próprio admin) já fica registrada, com autor e momento, em `log_auditoria` (RN09/RN14), que ninguém consegue editar ou apagar. Melhoria barata a considerar sem esperar spec própria: notificar automaticamente (e-mail para lista institucional da MDCA) sempre que um usuário `admin` for criado ou promovido — não exige workflow de segundo aprovador. Revisitar controle mais forte (ex.: segundo aprovador) mais adiante, se a MDCA achar necessário.
10. **O que acontece aos dados depois de vencidos os 20 anos de retenção (§7.2)?** Anonimização, purga, ou continuam retidos indefinidamente? Não foi perguntado ao cliente ainda — registrar como lacuna reconhecida, não decidir por suposição.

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
| RN08 | O **conteúdo** do atendimento psicossocial é visível apenas ao papel `psicologo`. O **metadado** (que houve atendimento, com quem, quando) é visível à coordenação. **Isso vale também para a auditoria (RN09):** uma alteração em `atendimento_conteudo` gera entrada em `log_auditoria` só com o metadado da alteração (quem, quando) — o texto anterior/novo do conteúdo **nunca** entra em `detalhes_json`. Sem essa exceção, a auditoria genérica furaria a confidencialidade pela porta dos fundos. |
| RN09 | Toda escrita relevante gera **registro de auditoria** com usuário, ação, entidade, identificador e momento. Para entidades não confidenciais, `detalhes_json` pode registrar valor anterior/novo de campos alterados — **isso é uma exceção deliberada e controlada** à proibição de logar dado pessoal (§7.1): vale só para `log_auditoria` (tabela de negócio, RBAC restrito, mesma política de retenção do dado de origem), nunca para log de aplicação (stdout, exceções, logs de request/response), que continua proibido de conter nome/endereço/documento sem exceção. |
| RN10 | Consentimento do responsável legal é vinculado ao cadastro e pode ser **revogado**. |
| RN11 | Cadastro pode ter estado **"aguardando aprovação externa"** (ex.: CRAS) — que não bloqueia o registro, mas bloqueia a matrícula. **Nota de rastreabilidade:** os critérios de aceite originais de US-10/US-11 no backlog só previam um alerta, sem bloqueio; a correção ao backlog (`MDCA_Pessoas_Requisitos_Correcoes.docx` §5) reescreveu a US-11 para alinhar com esta RN, em vez de a RN ter sido revista. O comportamento de bloqueio em si ainda não foi confirmado explicitamente pelo cliente por escrito neste repositório — **SPIKE-04 segue em aberto** exatamente sobre em que situações a admissão depende de aprovação externa. Tratar como regra de trabalho da equipe até confirmação. |
| RN12 | Um ciclo tem **dias de ocorrência** próprios; sessões são geradas a partir deles. |
| RN13 | Funcionário ou voluntário **nunca é excluído**, apenas desligado, com data e motivo. Extensão da RN01 ao cadastro de pessoal (`MDCA_Pessoas_Requisitos_Correcoes.docx`). |
| RN14 | O **log de auditoria é imutável** — nenhum papel, incluindo `admin`, pode editar ou apagar um registro de auditoria já gravado. (Derivada dos critérios de aceite de US-03; formalizada na spec 001.) |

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

**Base legal confirmada pelo cliente** (ver pergunta em aberto #3, §5.6): os 20 anos são uma exigência do governo, e a MDCA afirma ter permissão legal para essa guarda. **O escopo do prazo (todo o cadastro vs. só o prontuário psicossocial) não foi confirmado** — é o próprio SPIKE-02, ainda em aberto. Por ora, decisão de trabalho da equipe (não fato do cliente): aplicar o prazo de forma geral, por ser a leitura mais conservadora, revisando se o cliente responder de outra forma. Se a citação legal exata for necessária para a documentação acadêmica do projeto, é algo a buscar com a coordenação — este repositório registra a confirmação do cliente, não substitui um parecer jurídico.

Isso não elimina os dois problemas reais, só muda a natureza do primeiro:

1. **Segurança, não mais base legal, é o ponto crítico.** Com a retenção confirmada por 20 anos, o sistema vai guardar dado sensível de criança por muito mais tempo do que o ciclo de vida do próprio time que o constrói. Isso **não reduz** nenhuma das regras da seção 7.1 — ao contrário, é o motivo pelo qual elas são inegociáveis (ver também `specs/000-constituicao.md` §1). Segurança é prioridade deste projeto, não um item de backlog entre outros.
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
| Backend | Python + FastAPI | **Render** (Web Service) |
| Banco | PostgreSQL | Supabase |
| Arquivos | Object storage S3-compatible | Cloudflare R2 |
| Código | Git | GitHub |

Todos os serviços têm camada gratuita permanente.

> **Região: North Virginia para tudo** — Supabase `us-east-1`, Render `virginia`, R2 `enam` —, decidida em 2026-09-15 e acompanhada pelo time do financeiro. Motivo, medição de latência e quando reabrir a decisão: `docs/PADROES_TECNICOS.md` §1.
>
> **O backend saiu do Google Cloud Run para o Render em 2026-09-29.** Não foi preferência técnica: ativar a conta de faturamento do Google exigiu um depósito de R$ 150, reembolsável só no encerramento da conta — o que derruba a premissa "todos os serviços têm camada gratuita permanente" que sustentava a escolha. O Render não pede cartão e suspende em vez de cobrar. Comparativo das seis opções verificadas, e o que se perde (o serviço dorme após 15 min), em `docs/DEPLOY.md`.

> **O banco Postgres (Supabase) é compartilhado com o módulo financeiro** — um projeto Supabase só, dois schemas (`pessoas` e `financeiro`), cada módulo dono do seu. Ver `../CONTRATO-PROJETO-CICLO.md` para a fronteira entre os dois. O backend deste módulo continua deployado à parte (Web Service próprio no Render, em workspace próprio) — só o banco é a mesma instância.

> **Os dois módulos no Render, em workspaces separados (decidido em 2026-09-29, pendente de confirmação do time do financeiro).** Cada time cria o próprio workspace e o próprio Web Service. O motivo principal é segredo: quem tem acesso a um workspace lê as variáveis de ambiente de todos os serviços dele, inclusive `DATABASE_URL` e `JWT_SECRET` do outro módulo. Somam-se os 500 minutos de build e os 5 GB de banda por mês, que são por workspace e são consumidos mesmo com o serviço dormindo. Isso é o oposto do que faria sentido no Google Cloud (projeto compartilhado), e por isso está escrito. **Não** é um backend só para os dois módulos: isso exigiria credencial de banco com acesso aos dois schemas e anularia a separação de privilégio por coluna das migrations 0002 e 0006. O que continua compartilhado é só o banco. **Pela regra do monorepo, esta mudança precisa de PR revisado por alguém de cada time.**
>
> **A hospedagem dos dois módulos era diferente de propósito — isto não era inconsistência.** O documento de entrega E1 do time do financeiro (Bryan Melo, Gabriel Vieira, Guilherme Sanches, Pedro Munhoz) registra a hospedagem deles como **Render ou Railway**, e o backend como **Python (Django ou FastAPI)**, ainda em aberto do lado deles. A tabela acima vale para **este** módulo. As duas escolhas convivem porque o único recurso compartilhado é o banco — cada módulo faz o próprio deploy, com a própria stack, como o `CLAUDE.md` da raiz já estabelece ("cada módulo decide sua própria stack técnica"). Registrado aqui porque quem ler os dois documentos vai estranhar a diferença e tentar "corrigir" um dos lados.
>
> O que os dois documentos **concordam**, e que vale conferir se algum dia mudar: Postgres gerenciado no mesmo projeto Supabase; storage em Cloudflare R2 (ou S3 compatível); RBAC por papel; e log de auditoria imutável (a US-20 deles diz "logs não podem ser editados ou apagados", que é a nossa RN14 pelo outro lado). O documento deles também cita **backups automáticos diários do banco** — mas o plano Free do Supabase **não faz backup nenhum** (verificado em 2026-09-15), então isso não existe hoje para nenhum dos dois módulos. O lado de pessoas tem plano próprio para o schema `pessoas` (ver §15 e `docs/BACKUP.md`).

### 8.1. O que herdar do guia

- A topologia geral (frontend estático + backend gerenciado + Postgres gerenciado + object storage), com o backend no Render em vez do Cloud Run — ver `docs/DEPLOY.md`
- Deploy sem Dockerfile: o Render detecta Python e usa `pip install -r requirements.txt` + comando de início configurado
- Frontend publicado automaticamente a cada push na `main`
- Configuração exclusivamente por variável de ambiente
- `.gitignore` cobrindo `.env` e `env-vars.yaml`

### 8.2. O que **NÃO** herdar do guia

O guia foi escrito para um cadastro de produtos didático. Três padrões dele são inaceitáveis aqui:

| Padrão do guia | Por que não serve | O que fazer |
|---|---|---|
| `--allow-unauthenticated` + `allow_origins=["*"]` sem login | Deixa qualquer pessoa da internet ler e escrever dados de criança | Autenticação obrigatória; CORS restrito à origem do Pages |
| Bucket R2 público (`r2.dev subdomain`) | O próprio guia avisa para nunca usar com dado sigiloso | Bucket privado + URL assinada de curta duração. Melhor ainda: adiar upload de arquivo na v1 |
| `CREATE TABLE IF NOT EXISTS` no startup | Não aplica alterações de schema; sem migration, cada ambiente diverge silenciosamente do outro | **Migrations versionadas (Alembic)**, revisadas por PR |

### 8.3. Ajuste compatível

O Cloudflare Pages suporta build. Basta preencher *Build command* e *Build output directory* em vez de deixar em branco. Ou seja: dá para usar um framework de frontend moderno **sem sair da plataforma do guia**. Com uma aplicação deste tamanho, HTML/JS puro seria doloroso.

### 8.4. Ambientes

| Ambiente | Onde | Dados |
|---|---|---|
| Local | `../docker-compose.yml` (raiz do monorepo) com Postgres único, schemas `pessoas`+`financeiro` | Fictícios (seed) |
| Staging | Render + Supabase (serviço/branch separado) | Fictícios |
| Produção | Render + Supabase | Reais, só após entrega |

**Ninguém desenvolve apontando para o banco de staging/produção.** ("Compartilhado" aqui é sobre dev vs. staging/prod — não confundir com o compartilhamento schema-a-schema com o financeiro, que é o modelo normal em todo ambiente.)

---

## 9. Modelo de dados proposto

Ponto de partida, não verdade final. Domínio nomeado em **português** (é o vocabulário do cliente e da turma); termos técnicos em inglês.

### 9.1. Organização, identidade e acesso

```
organizacao       (id, nome, eixos_atuacao, capacidade_maxima_atendimento,
                   horario_funcionamento)

usuario           (id, nome, email, senha_hash, ativo, criado_em)
papel             (id, codigo, descricao)
usuario_papel     (usuario_id, papel_id)
log_auditoria     (id, usuario_id, acao, entidade, entidade_id,
                   ocorrido_em, detalhes_json)
```

`organizacao` guarda os parâmetros institucionais (US-01) — eixos de atuação, capacidade máxima, horário — usados como referência em painéis e relatórios de outras specs. Deliberadamente uma linha só (singleton): a MDCA é uma organização.

Papéis previstos: `admin`, `coordenacao`, `educador`, `psicologo`. (Persona `Administrativo/RH`, do épico EP-13, ainda não tem papel de acesso mapeado — spec futura decide se reaproveita um papel existente ou cria um novo.)

### 9.1.1. Pessoal (RH) — modelo pendente

`funcionario`, `voluntario` e os documentos associados (EP-13) ainda não têm modelo de dados formal — depende de spec própria. Não inventar campos aqui; os campos citados no backlog (CPF, RG, PIS, CTPS, etc.) são um ponto de partida do cliente, não um schema aprovado.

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
| Parâmetros institucionais (`organizacao`) | CRUD | leitura | leitura | leitura |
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

Adotamos desenvolvimento guiado por especificação. Com uma equipe de 6 pessoas trabalhando com agentes de codificação, sobre um domínio de dado sensível (criança/adolescente) e um sistema que precisa sobreviver ao fim do semestre, a especificação escrita é o que torna o comportamento esperado verificável e o trabalho do agente previsível — sem depender de decisão tácita de quem escreveu o código.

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

Numeração segue o épico do backlog que a spec cobre (ver `docs/PADROES_TECNICOS.md` §0) — não a ordem de implementação nem uma spec por User Story:

```
specs/
  000-constituicao.md            # princípios inegociáveis do projeto
  001-cadastro-usuario-acesso/   # EP-01 — fundação, usuários, RBAC, auditoria
    spec.md
    plano.md
    tarefas.md
  002-projetos-e-ciclos/         # EP-02
  003-fila-espera/               # EP-03
  004-cadastro-crianca-familia/  # EP-04
  005-matriculas/                # EP-05
  006-frequencia/                # EP-06
  007-psicossocial/              # EP-07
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
- **Prefira a solução óbvia.** O código será lido e mantido pela equipe de 6 pessoas e, depois do semestre, por ninguém do time original.

> Existem ferramentas que automatizam este fluxo (o *spec-kit* do GitHub é uma delas). Vale avaliar, mas o fluxo acima funciona só com pastas e markdown. Verifique a documentação atual antes de adotar qualquer ferramenta.

---

## 12. Estrutura do repositório

Este módulo é uma pasta dentro de um monorepo compartilhado com o financeiro — ver a raiz do repositório (`../README.md`, `../CLAUDE.md`, `../CONTRATO-PROJETO-CICLO.md`, `../docker-compose.yml`). Dentro de `pessoas/`:

```
pessoas/
├── CONTEXTO_MDCA.md          # este documento
├── CLAUDE.md                 # instruções curtas para o agente, deste módulo
├── docs/                     # PADROES_TECNICOS.md, PERSONAS.md
├── specs/                    # ver seção 11.3
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── Procfile
│   ├── alembic.ini           # migrations só no schema `pessoas`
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
- **Banco:** todas as tabelas deste módulo vivem no schema Postgres `pessoas` (compartilhado por instância, não por schema, com o financeiro — ver `../CONTRATO-PROJETO-CICLO.md`). Tabelas no singular e em snake_case; chave primária `id`; timestamps `criado_em` / `atualizado_em`.
- **API:** REST, recursos no plural e versionados (`/api/v1/criancas`), verbos HTTP padrão, erro em formato consistente. (Versionamento `/v1` decidido em `docs/PADROES_TECNICOS.md`, como refinamento posterior a esta seção.)
- **Migrations:** Alembic, numeração sequencial, uma migration por PR, nunca editar migration já aplicada. **Este módulo é dono único do schema `pessoas`** — migration só entra via PR revisado pelo time de pessoas; nunca cria/altera nada no schema `financeiro`.
- **Branches:** `main` protegida; feature branch por spec, com prefixo do módulo: `feat/pessoas/001-cadastro-usuario-acesso`.
- **PR:** pequeno, com referência à spec, revisão obrigatória.
- **Formatação:** linter e formatter rodando no CI. Formatação nunca é assunto de code review.
- **Segredos:** só em variável de ambiente. Nenhuma credencial no repositório, nem em exemplo.

---

## 14. Plano de execução

> Nota sobre pontos do MVP: o roadmap do backlog (`MDCA_Pessoas_Requisitos (1).docx` §7) soma 122 pontos de MVP, calculados **antes** de `MDCA_Pessoas_Requisitos_Correcoes.docx` introduzir o EP-13 (RH). US-43, US-44, US-45 e US-47 (todas Must/MVP) somam mais 18 pontos. **O MVP real é ~140 pontos**, não 122 — planejar a capacidade da equipe de 6 pessoas por esse número, não pelo do roadmap original.

### Fase 0 — Plataforma

Com 6 pessoas, transformar a Fase 0 inteira num gate único antes de liberar o resto do time é caro — é essencialmente um produto de plataforma completo para 1-2 pessoas construírem sozinhas. Ela se divide em duas partes:

**0a — Esqueleto mínimo (bloqueia o resto, mantenha curto):**
- [ ] Estrutura do módulo, README de setup (`docker-compose.yml` com Postgres já existe na raiz do monorepo, compartilhado com o financeiro — nada a criar aqui)
- [ ] Alembic configurado, escopado ao schema `pessoas`; primeira migration: `organizacao`, `usuario`, `papel`, `usuario_papel`, `log_auditoria`
- [ ] Autenticação ponta a ponta, com um endpoint protegido de exemplo
- [ ] Middleware/dependência de autorização por papel (incluindo checagem de `usuario.ativo` por requisição)
- [ ] CI: lint, testes, migration check
- [ ] `specs/000-constituicao.md` escrita

**0b — Pode rodar em paralelo à Fase 1, feito por quem sobrar da Fase 0a:**
- [ ] Registro automático de auditoria (a dependência básica de RN09 pode nascer em 0a; consolidar cobertura em 0b)
- [ ] Staging no ar
- [ ] Gerador de dados fictícios (150 crianças, famílias, projetos, presenças)

### Fase 1 — Núcleo

Projeto → Ciclo → Dia de atividade. Tudo depende disso.

### Fase 2 — Paralelizável

Cadastro de criança/família · Fila de espera · Matrículas · Papel de acesso do Administrativo/RH (decisão bloqueia a spec de EP-13, ver `docs/PERSONAS.md`)

### Fase 3

Presenças · Psicossocial · Benefícios · Cadastro de funcionários/voluntários (EP-13, sem upload de documento ainda — ver decisão abaixo)

### Fase 4

Alertas e prazos · Exportação completa · Indicadores agregados

### Decisão de escopo: upload de arquivo fica fora do MVP

O backlog marca US-30 (consentimento assinado) e US-45 (documentos de RH) como Must/MVP, mas a própria adaptação do guia de referência (§8.2) recomenda adiar upload de arquivo — bucket privado + URL assinada é trabalho real, não detalhe de uma spec de domínio. **Decisão da equipe:** MVP registra o **metadado** de consentimento e de documentação (quem assinou/entregou, quando, tipo) sem exigir o upload do arquivo escaneado; `arquivo_ref` fica no schema como campo nulo desde já, para não migrar depois. Upload real (bucket R2 + URL assinada) entra como funcionalidade da Fase 2/3, num único esforço de infraestrutura reaproveitado por todas as specs que precisam anexar arquivo (consentimento, documentos de RH), em vez de cada spec implementar seu próprio storage.

### Risco de cronograma: ordem de corte se o semestre apertar

US-39 (migração de dados reais) e US-42 (piloto em paralelo ao papel) são Must/MVP mas dependem de calendário que só se resolve nas últimas semanas do semestre — e o próprio backlog já lista qualidade dos dados históricos como risco. Ordem de corte decidida **agora**, para não decidir sob pressão na última semana:
1. Primeiro a ser reduzido: **US-42** (piloto) vira recomendação documentada para a próxima turma, em vez de execução formal medida, se não houver tempo.
2. Segundo: **US-39** (migração) vira um relatório de mapeamento/spike sem carga efetiva de dados reais, entregando o plano de migração em vez da migração executada.
3. **Nunca cortar:** US-35 (exportação completa), US-40 (dados fictícios) e US-41 (transferência de contas) — são os três que impedem a MDCA de ficar dependente da equipe depois do semestre (§15).

### Fase 5 — Entrega e saída

- [ ] Transferência das contas de serviço para a MDCA
- [ ] Exportação testada pela própria coordenação
- [ ] Documentação de operação
- [ ] Handover para a próxima turma

---

## 15. Riscos conhecidos

| Risco | Impacto | Mitigação |
|---|---|---|
| Vazamento de dado de criança | Gravíssimo, legal e reputacional | Dados fictícios em dev; auth obrigatória; bucket privado; auditoria — **prioridade elevada pela guarda confirmada de 20 anos (§5.6, §7.2)** |
| Sistema sem mantenedor após o semestre | Alto | Exportação aberta; documentação; contas em nome da ONG |
| Vários devs no mesmo schema | Médio | Dono único do schema; migration por PR — risco moderado com equipe de 6, mas a disciplina vale independente do tamanho do time |
| Ferramenta exigir treinamento | Médio-alto | Interface autoexplicativa; voluntariado é rotativo |
| Escopo crescer para o financeiro | Médio | Fronteira declarada na seção 3.2; integração com o módulo financeiro de outra equipe é trabalho futuro, não vira dependência de bloqueio hoje |
| Presença sem sinal na sala | Médio | Confirmar pergunta em aberto #4 antes de decidir sobre offline |
| Admin criar acesso indevido para si mesmo (conta fantasma) | Médio | Sem controle técnico adicional na v1 — mitigação aceita é a trilha de auditoria (RN09/RN14), que torna a criação de qualquer usuário, inclusive pelo próprio admin, rastreável e não editável. Ver §5.6, pergunta em aberto #9. |
| **Transferência internacional de dado de criança (LGPD art. 33)** | Médio-alto | Banco (Supabase `us-east-1`) e arquivos (R2, sem região na América do Sul) ficam nos EUA. A LGPD não proíbe, mas exige base legal para a transferência — e o dado é de criança (art. 14). **Sem mitigação registrada ainda:** documentar a justificativa no material de LGPD entregue à ONG e confirmar com a orientação se há exigência de residência no Brasil **antes** de entrar dado real. Se houver, a decisão de região (`docs/PADROES_TECNICOS.md` §1) volta para São Paulo e o R2 precisa ser trocado. |
| **Perda de dados sem backup** | Alto | **Plano B em implantação (decidido em 2026-09-15).** O plano Free do Supabase não faz backup nenhum, e prometemos guarda de 20 anos (§7.2). Mitigação: `pg_dump` diário do schema `pessoas` por uma role somente leitura, cifrado com age antes de tocar o disco, enviado a um bucket privado no R2, com teste de restauração periódico — `docs/BACKUP.md`. Pendências de decisão: quem guarda a chave privada e por quanto tempo os backups ficam. O schema `financeiro` não está coberto; é do outro time. O Pro (US$ 25/mês) daria backup gerenciado de 7 dias, mas a MDCA só pagará se escolher este projeto. |
| **Projeto Supabase pausado por inatividade** | Médio | O plano Free pausa depois de ~7 dias de pouca atividade (ex.: férias escolares), com e-mail de aviso ao dono uma semana antes. Os dados sobrevivem, mas o sistema fica fora do ar até alguém restaurar pelo painel. O dump diário provavelmente conta como atividade, sem garantia documentada. Mitigação mínima: o e-mail do dono do projeto precisa ser lido por alguém da operação. |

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
| **RBAC** | Role-Based Access Control — controle de acesso baseado em papéis |
| **MVP** | Minimum Viable Product — versão mínima viável do sistema |
| **DoD** | Definition of Done — condição de aceite que define quando uma história está pronta |
| **Spike** | Tarefa de investigação delimitada por tempo, usada para reduzir incerteza antes do desenvolvimento (ver `MDCA_Pessoas_Requisitos (1).docx` §5) |
| **EP** / **US** | Épico / User Story — unidades do backlog em `MDCA_Pessoas_Requisitos (1).docx`, que alimentam as specs em `specs/` |
