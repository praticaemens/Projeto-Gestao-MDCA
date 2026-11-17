# 001 — Plano técnico: Fundação, Usuários, RBAC e Auditoria

> Como `spec.md` (US-01 a US-04) é implementada. A spec decide o quê/por quê; este documento decide o como — schema, tipos, integridade, autenticação/autorização e o mecanismo de auditoria. Convenções gerais (linguagem, stack, contrato de API) vêm de `../../docs/PADROES_TECNICOS.md`; o que nunca muda vem de `../000-constituicao.md`.

## 1. Decisões técnicas gerais

Valem para todas as tabelas desta spec e são o padrão para as próximas (002 em diante), a menos que uma spec futura justifique exceção.

| Decisão | Escolha | Por quê |
|---|---|---|
| Chave primária | `BIGINT GENERATED ALWAYS AS IDENTITY` | Instância única (Supabase), sem escrita distribuída/offline no MVP (o registro offline de presença, SPIKE-03, é Fase 3 e resolve geração de id no cliente separadamente, se necessário). UUID não traz ganho aqui e complica depuração/joins. |
| Campos de tipo/status fechado mas extensível (`papel.codigo`, futuro `projeto.tipo`, `matricula.status` etc.) | `VARCHAR` + `CHECK` | Não usar `ENUM` nativo do Postgres: `projeto.tipo` precisa aceitar um terceiro valor ainda desconhecido (`CONTEXTO_MDCA.md` §5.6 #1) sem migration de `ALTER TYPE`. Um `CHECK` se troca com `ALTER TABLE ... DROP CONSTRAINT / ADD CONSTRAINT`, no mesmo tipo de migration de sempre. |
| Timestamps | `TIMESTAMPTZ`, sempre UTC; `criado_em DEFAULT now()`; `atualizado_em` só onde a linha é de fato atualizável (ver §2) | Consistente com `PADROES_TECNICOS.md` §2 (datas sempre UTC/ISO 8601). |
| Nomenclatura de constraint/índice | `naming_convention` do SQLAlchemy fixada em `backend/app/core/db.py` antes da primeira migration (`ix_%(table_name)s_%(column_0_name)s`, `uq_...`, `fk_...`, `ck_...`, `pk_...`) | Sem isso, o autogenerate do Alembic cria nomes como `usuario_email_key1`, difíceis de referenciar em migrations futuras. |
| Exclusão física de linha | **Nunca**, para `usuario` (e para toda entidade "pessoa" das specs futuras — RN01/RN13). "Revogar" é `ativo = false`, não `DELETE`. | Já é regra da spec (US-04); aqui vira também restrição de permissão de banco (§2.5), não só disciplina de código. |
| Imutabilidade de `log_auditoria` (RN14) | Reforçada em duas camadas: nenhuma rota de API expõe `UPDATE`/`DELETE`; e a *role* de banco do backend não tem esses privilégios na tabela (§5) | RN14 diz "ninguém, incluindo admin". Um bug de código não deve conseguir violar isso — a segunda camada é de banco, não de aplicação. |

## 2. Modelo de dados (DDL)

Todas as tabelas no schema `pessoas`. DDL abaixo é a intenção para a migration Alembic (§6), não SQL literal a copiar sem revisão de tipos específicos do dialeto.

### 2.1 `eixo_atuacao`

```sql
CREATE TABLE pessoas.eixo_atuacao (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo      VARCHAR(30) NOT NULL,
    nome        VARCHAR(80) NOT NULL,
    CONSTRAINT uq_eixo_atuacao_codigo UNIQUE (codigo)
);
```

Tabela de apoio, não uma US isolada: existe porque **tanto `organizacao` (aqui) quanto `projeto` (spec 002)** precisam referenciar "eixo de atuação" como vocabulário compartilhado, e o backlog já cita três eixos conhecidos (educação, nutrição, apoio psicossocial) sem fechar a lista para sempre. Seed inicial na própria migration: `educacao`, `nutricao`, `apoio_psicossocial`. Adicionar um eixo novo é `INSERT`, não migration de schema.

### 2.2 `organizacao`

```sql
CREATE TABLE pessoas.organizacao (
    id                              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome                            VARCHAR(200) NOT NULL,
    capacidade_maxima_atendimento   INTEGER NOT NULL CHECK (capacidade_maxima_atendimento > 0),
    horario_funcionamento           VARCHAR(200),
    singleton                       BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em                       TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em                   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_organizacao_singleton CHECK (singleton),
    CONSTRAINT uq_organizacao_singleton UNIQUE (singleton)
);
```

`organizacao` é deliberadamente uma linha só (a MDCA). `singleton BOOLEAN CHECK (singleton) UNIQUE` é o padrão Postgres para "no máximo uma linha nesta tabela, para sempre" — uma segunda `INSERT` viola a `UNIQUE`, e o `CHECK` impede contornar isso inserindo `singleton = false`. A migration já insere a única linha com valores mínimos (nome da MDCA); US-01 edita essa linha via `UPDATE`, nunca cria uma nova.

`horario_funcionamento` fica texto livre (ex.: "Segunda a sexta, 8h–17h30") — não modelar como estrutura de dias/horários aqui; isso já existe, com semântica própria, em `dia_atividade` (spec 002, por ciclo de projeto). Este campo é só exibição institucional.

### 2.3 `organizacao_eixo`

```sql
CREATE TABLE pessoas.organizacao_eixo (
    organizacao_id  BIGINT NOT NULL REFERENCES pessoas.organizacao(id),
    eixo_atuacao_id BIGINT NOT NULL REFERENCES pessoas.eixo_atuacao(id),
    PRIMARY KEY (organizacao_id, eixo_atuacao_id)
);
```

M:N entre organização e eixo — modelado como tabela de junção (não como array de códigos em `organizacao`) porque `eixo_atuacao` é vocabulário compartilhado e a própria `spec.md` pediu essa decisão para `organizacao` especificamente (§"Dados", nota final).

**Correção de escopo (revisão adversarial):** a primeira versão deste plano dizia que isso "antecipa" o modelo de `projeto` (spec 002). Isso está errado e foi removido — `CONTEXTO_MDCA.md` §9.3 e `../../CONTRATO-PROJETO-CICLO.md` já documentam `projeto.eixo` como campo **escalar** (`texto/enum`), não M:N, e esse último já é superfície pública prometida ao módulo financeiro via `GRANT SELECT` só em `pessoas.projeto`/`pessoas.ciclo`. Se a spec 002 decidisse copiar o padrão M:N daqui, isso quebraria essa promessa em silêncio (o financeiro não tem `GRANT` em `eixo_atuacao` nem em uma futura `projeto_eixo`). **Este plano não decide `projeto.eixo` — isso é da spec 002**, que deve ler `CONTEXTO_MDCA.md`/`CONTRATO-PROJETO-CICLO.md` primeiro, não copiar `organizacao_eixo` por precedente.

### 2.4 `papel`

```sql
CREATE TABLE pessoas.papel (
    id        SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo    VARCHAR(30) NOT NULL,
    descricao VARCHAR(200) NOT NULL,
    CONSTRAINT uq_papel_codigo UNIQUE (codigo)
);
```

Lista fechada — `CONTEXTO_MDCA.md` §9.1/§10 e `docs/PERSONAS.md`. As 4 linhas (`admin`, `coordenacao`, `educador`, `psicologo`) são inseridas **pela própria migration** (dado de seed, não input de usuário). **Não existe rota de API para criar/editar/excluir `papel`** — se um papel novo for necessário (ex.: Administrativo/RH do EP-13), isso é uma migration nova depois que a spec daquele épico decidir, não um formulário.

### 2.5 `usuario`

```sql
CREATE TABLE pessoas.usuario (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome        VARCHAR(200) NOT NULL,
    email       VARCHAR(320) NOT NULL,
    senha_hash  VARCHAR(255) NOT NULL,
    ativo       BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_usuario_email UNIQUE (email),
    CONSTRAINT ck_usuario_email_normalizado CHECK (
        email = lower(email) AND email IS NFC NORMALIZED
        AND strpos(email, '@') > 1
        AND email !~ '<espaço, controle e caracteres invisíveis — faixas exatas na migration 0004>'
    )
);
```

> **Revisto em 2026-09-15 (migration 0004), depois de validar contra o banco real.** O desenho original — índice de expressão `UNIQUE (lower(trim(email)))` com a coluna guardando o valor cru, descrito nos dois parágrafos seguintes e mantido só como histórico — falhou em três pontos demonstrados em transação desfeita: (1) quem se cadastrou como `Ana@MDCA.org ` não era encontrado por `WHERE email = 'ana@mdca.org'`; (2) o índice aceitou como contas diferentes o mesmo e-mail com TAB no fim, com espaço não-quebrável no fim e com acento em NFD, porque o `trim()` do Postgres só remove espaço ASCII e não existe normalização Unicode no índice; (3) portanto ele não era a "garantia de última linha" que este plano afirmava. **Desenho em vigor (2ª correção, depois da revisão adversarial de 2026-09-15):** a primeira versão desta correção listava faixas de caracteres invisíveis no `CHECK`; a revisão criou **84 contas visualmente idênticas** com invisíveis fora da lista (fillers Hangul, seletores de variação, bloco de tags), e mostrou que domínio em largura cheia, ponto ideográfico e IDN escrito das duas formas viravam contas diferentes. Perseguir lista de caractere invisível é corrida perdida. Agora: `normalizar_email()` exige **parte local ASCII** (`allow_smtputf8=False`) e grava o **domínio em punycode**, tudo em minúsculas; o `CHECK` aceita só ASCII minúsculo, com no máximo 254 caracteres, domínio de rótulos alfanuméricos terminado em rótulo que começa por letra, sem ponto no início ou no fim da parte local e sem ponto duplo; e a unicidade é um `UNIQUE (email)` simples. **Decisão técnica registrada para o time rever:** e-mail com acento ou caractere não-ASCII na parte local passa a ser recusado no cadastro — na prática nenhum provedor usado pela equipe emite endereço assim, e isso fecha a classe inteira de contas sósias. A 2ª rodada adversarial confirmou por varredura de **todos** os code points Unicode: só 84 passam na parte local (82 ASCII imprimíveis, mais dois que a NFC colapsa para a forma ASCII), nenhum invisível passa, e nenhuma saída de `normalizar_email()` é recusada pelo `CHECK`.

**O que continua sendo duas contas, por definição (perguntas para o time, não defeitos):** `maria.silva@gmail.com` e `mariasilva@gmail.com`; `maria@gmail.com` e `maria+projeto@gmail.com`. Canonizar ponto e `+tag` depende do provedor, é lista infinita e quebraria domínios onde o ponto importa. Como só a equipe interna cadastra usuário, e a auditoria registra quem criou, o risco é baixo; se incomodar, a tela pode **avisar** o admin sem bloquear. Já o domínio sósia com letra cirílica é mitigado sem esforço: como a coluna guarda **punycode**, ele aparece na lista de usuários como `xn--mdc-7cd.org`, visivelmente diferente. Se algum código esquecer de normalizar, o `INSERT` falha em vez de criar conta duplicada. Efeito colateral bom: some o índice de expressão que o `alembic check` não conseguia comparar.

`UNIQUE (lower(trim(email)))` (índice de expressão) em vez de `UNIQUE (email)`: e-mail é case-insensitive na prática (`Ana@mdca.org` e `ana@mdca.org` são a mesma conta) — sem isso, duas contas "diferentes" por causa de maiúscula é um bug de cadastro esperado, não hipotético. **`trim()` foi adicionado na 1ª rodada de revisão**: `lower()` sozinho não pega `"ana@mdca.org "` (espaço à direita, comum em copiar/colar de assinatura de e-mail) como duplicata de `"ana@mdca.org"` — duas strings diferentes por byte, mesma conta na prática.

**Normalização Unicode fechada (era risco residual aceito; fechado agora por pedido explícito de reforçar segurança de dados):** a aplicação normaliza todo e-mail para forma **NFC** (`unicodedata.normalize("NFC", email)`) **antes** de aplicar `lower()`/`trim()`, tanto no cadastro quanto no login — não só "deveria fazer", é passo obrigatório da função `normalizar_email()` central (mesma função usada nos dois lugares, para não haver dois caminhos de normalização divergentes). Isso fecha o cenário de dois e-mails visualmente idênticos (um em NFC, outro em NFD) colidirem como contas diferentes. Desde a migration 0004, a garantia de última linha é o `CHECK` descrito no início desta seção, não mais o índice.

`senha_hash` guarda o resultado de `passlib[bcrypt]` (`PADROES_TECNICOS.md` §1) — nunca a senha em texto puro, nem em log (constituição §1). **Reforço adicional, ver §5:** `senha_hash` também nunca entra em `log_auditoria.detalhes_json`, mesmo sendo campo de uma entidade não confidencial (`usuario`) — RN09 permite logar valor anterior/novo de campos alterados, mas um hash de senha não tem valor de auditoria (ninguém audita "a senha mudou de hash X para hash Y") e é exatamente o tipo de dado que não deveria acumular em uma tabela retida por 20 anos só porque um diff genérico de campos o incluiria sem essa exclusão explícita.

**Reforço de banco para "nunca excluir" (§1), mesma migration:**
```sql
REVOKE DELETE ON pessoas.usuario FROM pessoas_app;
```
Igual ao raciocínio de `log_auditoria` (§5): US-04 já proíbe excluir usuário por regra de negócio ("revogar" é `ativo = false`), mas sem essa linha isso era só disciplina de código, não uma garantia. `UPDATE` continua permitido (é como `ativo` muda). Esta mesma linha deve se repetir em toda migration futura que criar uma tabela "pessoa" sob RN01/RN13 (`crianca`, `funcionario`, `voluntario`) — registrado aqui para virar padrão, não reinventado spec a spec.

### 2.6 `usuario_papel`

```sql
CREATE TABLE pessoas.usuario_papel (
    usuario_id  BIGINT NOT NULL REFERENCES pessoas.usuario(id),
    papel_id    SMALLINT NOT NULL REFERENCES pessoas.papel(id),
    concedido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, papel_id)
);
```

M:N — US-02 permite atribuir "um ou mais papéis" a um usuário (spec.md, US-02; `spec.md` critério de aceite). **Revogar um papel é `DELETE` desta linha**, não um soft-delete com `revogado_em`: o estado histórico "quem teve qual papel e quando" já fica preservado em `log_auditoria` (RN09), então `usuario_papel` pode ficar só com o estado *atual*, sem duplicar histórico em dois lugares com risco de divergirem. `concedido_em` fica aqui (não só no log) para permitir consulta direta ("desde quando fulano é coordenação") sem depender de parsear `detalhes_json`.

**Essa garantia só se sustenta se duas coisas forem verdade. Na 1ª rodada de revisão, essas duas coisas ficaram só em prosa ("regra deste plano") sem nenhum reforço estrutural — a 2ª rodada apontou corretamente que isso é insuficiente (nada impede `tarefas.md`, a próxima etapa do SDD desta própria spec, de desenhar um endpoint "substitua tudo" mesmo lendo esta seção). Correção: contrato de API explícito, com um único ponto de escrita no código, análogo ao que `registrar()` já é para `log_auditoria`.**

1. **Conceder/revogar papel é sempre uma operação atômica sobre uma linha específica** (`INSERT`/`DELETE` de um par `usuario_id, papel_id`), **nunca** um endpoint "substitua o conjunto completo de papéis do usuário por este novo conjunto" (ler estado atual → recalcular → sobrescrever). Um endpoint "substituir tudo" tem uma janela de *lost update*: dois admins editando papéis do mesmo usuário concorrentemente, o segundo `UPDATE` sobrescreve silenciosamente a mudança do primeiro sem violar nenhuma constraint.

   **Contrato de API obrigatório (não fica a critério de `tarefas.md`):**
   ```
   POST   /api/v1/usuarios/{id}/papeis        { "codigo": "psicologo" }   → concede
   DELETE /api/v1/usuarios/{id}/papeis/{codigo}                            → revoga
   ```
   Não existe (e não deve existir) um `PATCH /usuarios/{id}` com corpo `{"papeis": [...]}` — se `tarefas.md` desenhar isso, está violando este plano, não uma zona cinzenta. Os dois endpoints acima chamam, respectivamente, `backend/app/services/usuarios.py::conceder_papel(usuario_id, papel_codigo)` e `revogar_papel(usuario_id, papel_codigo)` — **único** ponto de escrita em `usuario_papel`, mesmo padrão de `registrar()` para `log_auditoria`. `conceder_papel` usa `INSERT ... ON CONFLICT (usuario_id, papel_id) DO NOTHING` (idempotente — conceder um papel que o usuário já tem não é erro).

2. **O `DELETE`/`INSERT` nesta tabela e o `INSERT` correspondente em `log_auditoria` acontecem na mesma transação de banco (um único commit)** — ver §5. Sem isso, a premissa "o histórico está preservado em `log_auditoria`" pode falhar exatamente quando mais importa (o processo cai entre as duas escritas), e a revogação de um papel sensível fica sem qualquer rastro de que um dia existiu. `conceder_papel`/`revogar_papel` recebem a `Session` do request (mesmo mecanismo de §5) e não commitam por conta própria.

3. **Convenção de auditoria para papel (não estava definida — achado da 2ª rodada):** `usuario_papel` não tem chave substituta (`id`), só o par composto — então `registrar()` é chamado com `entidade="usuario_papel"`, `entidade_id=usuario_id` (o usuário afetado, não um id de linha que não existe), e `detalhes_json={"papel_codigo": codigo, "operacao": "conceder"|"revogar"}`. Fixado aqui para as 6 pessoas da equipe não inventarem 6 convenções diferentes.

**Semântica de múltiplos papéis (não estava explícita em `spec.md`):** a autorização é uma **união** dos papéis do usuário — se um usuário tem `coordenacao` **e** `psicologo`, ele pode tudo que qualquer um dos dois permite, incluindo ver conteúdo psicossocial (porque tem `psicologo`), mesmo que `coordenacao` sozinho não permitisse. Não existe conceito de "papel principal" nem de restrição por combinação de papéis nesta spec — se isso vier a ser necessário (ex.: um papel que *restringe* outro), é uma regra de negócio nova, com spec própria.

### 2.7 `log_auditoria`

```sql
CREATE TABLE pessoas.log_auditoria (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id   BIGINT REFERENCES pessoas.usuario(id),
    acao         VARCHAR(50) NOT NULL,
    entidade     VARCHAR(50) NOT NULL,
    entidade_id  BIGINT NOT NULL,
    ocorrido_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
    detalhes_json JSONB
);

CREATE INDEX ix_log_auditoria_entidade ON pessoas.log_auditoria (entidade, entidade_id);
CREATE INDEX ix_log_auditoria_usuario_id ON pessoas.log_auditoria (usuario_id);
CREATE INDEX ix_log_auditoria_ocorrido_em ON pessoas.log_auditoria (ocorrido_em);
```

**`usuario_id` é nullable** (revisão da versão original, que era `NOT NULL`). **Nota de honestidade (apontada na 2ª rodada de revisão):** nenhuma ação de sistema real existe hoje nesta migration nem em spec aprovada — isto é uma folga de schema tomada por antecipação de um caso de uso ainda não confirmado (a spec 006/RN12 ou uma futura spec de alertas *podem* precisar disso, mas nenhuma foi escrita). Diferente de inventar uma regra de negócio, é uma mudança de tipo barata e reversível (permitir `NULL` nunca quebra dado existente), então mantida — mas a leitura "`NULL` = ação de sistema" só vira fato confirmado quando a primeira spec que realmente gravar `usuario_id = NULL` existir; até lá, é hipótese de schema, não comportamento definido. **Efeito colateral a registrar para relatórios futuros:** qualquer consulta que agrupar `log_auditoria` por `usuario_id` (painel de indicadores, spec 010) precisa decidir explicitamente o que fazer com o grupo `NULL` — tratá-lo como categoria própria ("ações automáticas"), não como dado ausente/erro.

**`entidade_id` não é chave estrangeira.** `log_auditoria` é uma tabela genérica que vai registrar escritas em `usuario`, `organizacao` e, a partir da spec 002 em diante, `crianca`, `matricula`, `presenca` etc. — não existe um único tipo de "coisa referenciada" para declarar `REFERENCES`. Isso é uma referência polimórfica não garantida pelo banco: **o schema não impede sozinho um `entidade_id` apontando para nada.** A mitigação é de processo, não de constraint: existe **um único ponto de escrita** para esta tabela (§5) — nenhum router insere em `log_auditoria` diretamente.

`acao` e `entidade` são texto livre (não `CHECK` fechado): o vocabulário cresce a cada spec nova (`criar`, `atualizar`, `desativar`, `conceder_papel`, `revogar_papel`, `revogar_acesso`, `tentativa_negada`, ...) e travar isso num `CHECK` exigiria alterar essa constraint a cada épico novo, para uma tabela que nenhuma spec futura deveria precisar tocar de novo. A lista de valores usados até aqui fica documentada em `backend/app/services/auditoria.py` (docstring), não no banco.

`detalhes_json` **nunca** contém o texto de `atendimento_conteudo` (RN08/RN09) — regra que só passa a valer de fato na spec 007 (psicossocial), mas o campo já nasce aqui porque `log_auditoria` é fundacional, e o mecanismo que a torna cumprida de verdade (não só de intenção) está definido em §5.

### 2.8 `limite_login`

**Segunda versão desta tabela — a primeira (`tentativa_login`, uma linha por tentativa + `COUNT` antes de inserir) foi substituída depois da 2ª rodada de revisão adversarial**, que encontrou uma condição de corrida real: "contar, depois inserir" não é atômico, então requisições verdadeiramente concorrentes (o padrão óbvio de um ataque automatizado) passam todas pela checagem antes de qualquer uma commitar sua própria linha — o limite valia só para tráfego sequencial, não sob paralelismo. A versão abaixo usa um contador de janela fixa, incrementado atomicamente pelo próprio Postgres:

```sql
CREATE TABLE pessoas.limite_login (
    chave         VARCHAR(80) NOT NULL,   -- 'email:<sha256 do e-mail normalizado>' ou 'ip:<ip>'
    janela_inicio TIMESTAMPTZ NOT NULL,   -- início do bloco fixo de 10 minutos
    contador      INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (chave, janela_inicio)
);

CREATE INDEX ix_limite_login_janela ON pessoas.limite_login (janela_inicio);
```

**Por que isso elimina a condição de corrida:** o incremento é um único `INSERT ... ON CONFLICT (chave, janela_inicio) DO UPDATE SET contador = limite_login.contador + 1 RETURNING contador`. Essa é uma operação atômica de linha no Postgres — duas transações concorrentes tentando incrementar a mesma `(chave, janela_inicio)` serializam automaticamente no nível da linha (a segunda espera a primeira, não há leitura-then-escrita separada para correr). Não precisa de `pg_advisory_xact_lock` nem de transação `SERIALIZABLE` — o `RETURNING` já entrega o valor pós-incremento, atômico, para comparar contra o limite.

**Uso (ver algoritmo completo em §4):** antes de checar a senha, executa esse `UPSERT` duas vezes — uma para `chave = 'email:' || sha256(<e-mail normalizado>)`, outra para `chave = 'ip:' || <ip>` — com a **mesma** `janela_inicio` (bloco de 10 min corrente, ex.: `to_timestamp(floor(extract(epoch from now())/600)*600)`). Se qualquer um dos dois contadores retornados exceder o limite daquela chave, responde `429` sem calcular hash de senha. **Trade-off aceito, janela fixa em vez de deslizante:** um atacante pode, em teoria, concentrar tentativas nos últimos segundos de uma janela e nos primeiros segundos da seguinte, aproximando-se de ~2× o limite num intervalo curto ao redor da borda — aceitável pela simplicidade e pela ausência total de race condition, comparado à complexidade de uma janela deslizante de verdade.

**Minimização de dados (fechado agora, era risco residual aceito):** a chave da parte "email" **não guarda o e-mail em texto** — guarda `sha256(e-mail normalizado)`. A finalidade desta tabela é só contar, nunca precisou do valor legível; hashear é estritamente melhor aqui (SHA-256 simples, sem salt, é suficiente — não é armazenamento de senha, é só evitar que uma tabela nova acumule e-mails reconhecíveis sem necessidade, alinhado à minimização exigida pela constituição §1). O IP continua em texto — diferente do e-mail, ele tem valor operacional real em texto claro (bloquear na borda/firewall durante um ataque em andamento), e é dado de sensibilidade menor que um e-mail institucional associável a uma pessoa da equipe.

`limite_login` **não** é `log_auditoria`: não é ação de usuário autenticado sobre uma entidade (RN09), não tem obrigação de imutabilidade/retenção de 20 anos — é controle técnico de taxa. **Poda definida (era só "trivial", agora tem mecanismo):** a cada requisição de login, além do `UPSERT` de contagem, a aplicação executa oportunisticamente `DELETE FROM limite_login WHERE janela_inicio < now() - interval '1 day'` — sem depender de cron externo (o plano gratuito do Render não tem cron; um serviço agendado seria infraestrutura adicional só para isto). Custo desprezível (índice em `janela_inicio` já existe) e mantém a tabela permanentemente pequena mesmo sob ataque sustentado.

### 2.9 "Quando" confiável — privilégio por coluna e `atualizado_em` por trigger (migration 0004)

**Achado de 2026-09-15, validando contra o banco real:** conectada como `pessoas_app`, uma transação conseguiu gravar `log_auditoria` com `ocorrido_em = 2001-01-01` e com `id` escolhido (`OVERRIDING SYSTEM VALUE`). RN14 impede *editar* um registro; não impedia *forjar* um registro com data antiga — por bug ou injeção de SQL. O mesmo valia para `usuario.criado_em`/`atualizado_em`, `usuario_papel.concedido_em` e `organizacao.singleton`.

**Correção:** a role de runtime escreve só as colunas que o sistema de fato preenche; o resto vem de `DEFAULT` ou de trigger.

| Tabela | `pessoas_app` pode escrever |
|---|---|
| `log_auditoria` | `INSERT (usuario_id, acao, entidade, entidade_id, detalhes_json)` — nunca `id`/`ocorrido_em` |
| `usuario` | `INSERT`/`UPDATE (nome, email, senha_hash, ativo)` — nunca `criado_em`/`atualizado_em` |
| `usuario_papel` | `INSERT (usuario_id, papel_id)`; **sem `UPDATE`** (conceder/revogar é sempre `INSERT`/`DELETE`, §2.6 — um `UPDATE` trocaria o papel por fora do caminho auditado) |
| `organizacao` | `UPDATE (nome, capacidade_maxima_atendimento, horario_funcionamento)`; **sem `INSERT`** (linha única, criada pela 0001) |

`atualizado_em` passa a ser mantido pelo trigger `BEFORE UPDATE` `pessoas.definir_atualizado_em()` em `organizacao` e `usuario`, não mais pelo `onupdate` do ORM — que só valia para `UPDATE` feito pelo ORM. O trigger não move o carimbo em `UPDATE` que não muda nada. A `pessoas_app` não pode desligá-lo nem trocar a função (não é dona da tabela nem tem `CREATE` no schema). Os models declaram `server_onupdate=FetchedValue()`.

Também caiu o `USAGE` das sequências: coluna identity não precisa dele para o `INSERT`, e o único uso que sobrava era queimar ids.

**Isto vale para as tabelas das próximas specs sem ninguém precisar lembrar:** `scripts/testa_privilegios.py` tem uma regra de catálogo que falha se a `pessoas_app` puder escrever em **qualquer** coluna identity ou com **qualquer** `DEFAULT`, em qualquer tabela do schema, com uma allowlist curta e explícita (hoje `usuario.ativo` e `limite_login.contador`). A regra é invertida de propósito: a primeira versão listava as expressões conhecidas (`now()`, identity) e deixava passar `gen_random_uuid()`, `bigserial` e `clock_timestamp()` — justamente os idiomas mais prováveis numa tabela futura. Foi essa checagem que encontrou `eixo_atuacao.id`, esquecida na primeira versão desta migration.

Ela também falha se alguma **view** do schema for escrivível pela `pessoas_app`: numa view auto-atualizável o Postgres verifica a permissão na tabela base como dono da view, e a revisão adversarial usou uma view de conveniência para forjar `criado_em` contornando todo o privilégio por coluna. E confere que toda tabela com `atualizado_em` (inclusive particionada) tem o trigger, e que o `CHECK` do e-mail existe — nada disso é detectado pelo `alembic check`.

**Dois limites que continuam:**

- `usuario_id` em `log_auditoria` é informado pela aplicação: o banco não sabe quem é o usuário autenticado. Fechar isso exigiria passar a identidade por variável de sessão e ler no `DEFAULT`.
- A 0004 garante que o registro de auditoria não seja **forjado**, não que ele **exista**. Quem escrever direto em `usuario_papel` ou em `usuario` com a credencial da aplicação (por exemplo, por injeção de SQL) muda o estado sem rastro. Fechar isso seria um trigger de auditoria no banco — **decisão em aberto com o time** (`tarefas.md`).

## 3. Relacionamentos (visão geral)

```
organizacao 1───N organizacao_eixo N───1 eixo_atuacao

usuario 1───N usuario_papel N───1 papel

usuario 0..1───N log_auditoria         (autor da ação; NULL = ação de sistema)
(sem FK)  ⇢  log_auditoria.entidade_id → linha de qualquer tabela, por convenção de aplicação

limite_login                           (sem FK — contador por chave email/ip, sem ligação com usuario)
```

`organizacao_eixo`/`eixo_atuacao` (§2.3) e `limite_login` (§2.8) são as únicas tabelas desta spec que não vêm diretamente de uma US do backlog — a primeira porque `spec.md` pediu essa decisão de modelagem para `organizacao`; a segunda porque a revisão adversarial encontrou uma falha real no mecanismo original de rate limit (§4) que exigia contagem compartilhada e atômica entre instâncias.

## 4. Autenticação e autorização

- **JWT contém só `sub` (usuario_id) e `exp`** — **não** contém a lista de papéis. Alternativa descartada: embutir `papeis` no token (mais comum em outros projetos) foi descartada aqui porque a spec já exige checar `usuario.ativo` no banco a cada requisição (US-04); buscar os papéis atuais na mesma consulta não tem custo adicional relevante e evita uma inconsistência esquisita: revogar *acesso* (ativo=false) é imediato, mas revogar/trocar um *papel* de um usuário ainda ativo ficaria só refletido no próximo login se os papéis vivessem no token. Com papéis carregados do banco a cada request, os dois casos (revogar acesso, trocar papel) se comportam da mesma forma: efeito imediato. **Custo aceito, não mitigado:** toda rota autenticada passa a depender do Postgres estar de pé e responsivo (inclusive cold start do compute do Supabase) — não só o login. Dado o volume/porte deste projeto, aceito como está; documentado aqui para não ser redescoberto como "mistério" depois.
- Dependência de autorização do FastAPI (`backend/app/auth/`) faz, em toda rota protegida: `SELECT usuario.ativo, papel.codigo ... WHERE usuario.id = :sub` (um `JOIN` com `usuario_papel`/`papel`) → 401 se `ativo = false` ou usuário não existe mais (não deveria acontecer, dado RN de nunca excluir, mas tratado); 403 se nenhum papel do usuário permite a ação.
- Expiração do token: 8–12h (`PADROES_TECNICOS.md` §1) — variável `JWT_EXPIRES_MINUTES`. Sem refresh token: expirado, novo login. **Risco residual aceito:** trocar a senha não invalida tokens já emitidos (sem versionamento de token/`jti`); o único jeito de derrubar sessões em massa é rotacionar `JWT_SECRET`, o que desloga a equipe inteira, não só o usuário afetado. Aceitável dado o porte da equipe; revisitar se a MDCA crescer.
- **Requisição já em andamento no momento em que o acesso é revogado não é interrompida no meio** — só a *próxima* requisição autenticada é rejeitada. Isso é exatamente o que o critério de aceite de US-04 pede ("o próximo request... é rejeitado"), não mais que isso; registrado aqui para não ser lido como omissão.
- **Rate limit de login — redesenhado duas vezes na revisão adversarial.** Versão 1 do plano (`slowapi`, contador em memória por IP+e-mail): não sobrevivia a múltiplas instâncias nem ao reinício do processo (no Render gratuito o serviço dorme e sobe de novo o tempo todo), e a chave combinada não pegava *password spraying*. Versão 2 (`tentativa_login`, contar linhas antes de inserir): resolvia a instância múltipla, mas tinha uma condição de corrida real (contar-depois-inserir não é atômico) — requisições concorrentes de verdade driblavam o limite proporcionalmente ao paralelismo do ataque. Versão 3, abaixo, usa `limite_login` (§2.8), um contador de janela fixa incrementado atomicamente:
  - Antes de verificar a senha, incrementa (via `UPSERT ... RETURNING`, ver §2.8) **duas chaves**: `email:<sha256 do e-mail normalizado>` e `ip:<ip>`, na janela de 10 minutos corrente. Se o contador retornado de **qualquer uma das duas** exceder o limite (proposta inicial: 6 por e-mail, 30 por IP — números diferentes da versão anterior, ver justificativa abaixo), responde `429` sem calcular hash de senha. Limites são configuração (`Settings`), ajustáveis sem migration.
  - **Confiabilidade do IP — lacuna real da versão anterior, corrigida aqui:** atrás do proxy do provedor (Render), o socket que chega ao container não é a conexão direta do cliente; o "IP do cliente" só existe via cabeçalho (`X-Forwarded-For`), que um cliente malicioso pode tentar forjar. Sem validar quantos saltos de proxy confiar, o limite por IP é decorativo — um atacante manda um `X-Forwarded-For` diferente a cada requisição e nunca bate o teto. **Exigência explícita, não estava dita antes:** o backend configura o middleware de proxy confiável (`ProxyHeadersMiddleware`/equivalente do Uvicorn/Starlette) para confiar em **exatamente um salto** — o proxy do próprio provedor — e usar o IP que ele valida, nunca um header lido cru sem essa camada. Sem essa configuração, o limite por IP abaixo não vale nada e a spec 001 não está pronta (item de Definition of Ready para `tarefas.md`).
  - **Por que os números mudaram (6/30, não 10/20):** o e-mail é o eixo mais confiável de limitar (não depende de IP validado), então o limite por e-mail desce para 6 — folga suficiente para erro de digitação humano, teto suficientemente baixo para não sobrar margem de força bruta por conta. O limite por IP sobe para 30/10min porque, uma vez que o IP é validado de verdade (ponto anterior), ele deixa de ser um vetor de bypass — mas precisa ficar alto o bastante para não bloquear uma equipe pequena inteira digitando senha errada da mesma rede de escritório. A defesa real contra password spraying passa a ser a combinação dos dois: um atacante externo (IP validado, não compartilhado com a equipe) que tente poucas senhas contra muitos e-mails esbarra no limite de IP (30/10min) antes de cobrir uma fração grande da base de usuários — diferente da versão anterior, em que o IP forjável tornava esse teto inútil.
- **Mitigação de timing attack (adicionada na revisão adversarial):** se o e-mail não existe, o backend ainda assim **executa** (não simula com `sleep`) uma verificação `bcrypt.verify()` contra um hash dummy pré-computado, antes de retornar a mensagem genérica de erro — sem isso, a ausência do custo de `bcrypt.verify` (dezenas/centenas de ms) para e-mail inexistente permite inferir quais e-mails existem só pelo tempo de resposta, mesmo com mensagem de erro idêntica. O hash dummy usa o mesmo fator de custo (`rounds`) configurado para hashes reais — um dummy mais barato que o real reabriria a mesma distinção por tempo, só que mais sutil.
- Senha incorreta e usuário inexistente retornam a **mesma mensagem genérica** ("credenciais inválidas") — não confirmar/negar existência de e-mail cadastrado.
- **Política de senha (decisão técnica de 2026-09-15, não regra do cliente):** mínimo de 12 caracteres e máximo de 72 bytes (`app/core/security.py::validar_senha_nova`). O máximo não é arbitrário: o bcrypt ignora tudo depois do 72º byte, então duas senhas com os mesmos 72 bytes iniciais seriam a mesma — recusar é melhor que truncar em silêncio. Sem regra de composição (maiúscula/símbolo): comprimento protege mais e atrapalha menos uma equipe com voluntariado rotativo.
- **Bootstrap do primeiro admin (resolvido em 2026-09-15):** `python -m scripts.criar_admin --nome ... --email ...`, rodado por quem opera o sistema. Conecta com `DATABASE_URL` (`pessoas_app`, que já pode inserir em `usuario`, `usuario_papel` e `log_auditoria` — a credencial de migration não é necessária). Senha pedida no terminal, duas vezes, sem eco; recusa pipe. Recusa se já houver admin ativo, para não virar porta alternativa de criação de admin sem autor. Grava a auditoria com `usuario_id = NULL` e `origem = "bootstrap_cli"` — é o primeiro uso concreto da folga de schema descrita em §2.7.
- **Senha: NFKC e recusas explícitas (revisão adversarial).** A senha é normalizada em NFKC antes do hash e da verificação — sem isso a mesma senha digitada em teclados/sistemas diferentes não confere. Byte nulo e surrogate são recusados com erro de regra (o bcrypt levantava exceção não tratada, que viraria 500 na rota de login). `verificar_senha()` nunca levanta: senha acima do limite ou hash corrompido no banco viram `False`. **Efeito colateral aceito do NFKC:** ele colapsa formas de compatibilidade, então `senha` com espaço não-quebrável e com espaço comum viram a mesma senha, assim como `ﬁ` e `fi`. Como vale dos dois lados (hash e verificação), ninguém fica sem entrar. **Ponto para o time:** a única regra de senha é de tamanho — 12 espaços em branco é uma senha válida hoje.
- **Quando a rota de login existir:** a mensagem de erro do validador de e-mail pode conter pedaço do endereço digitado; ela nunca vai para o cliente nem para log de aplicação (constituição §1) — o cliente recebe a mensagem genérica de credencial inválida.
- **Trava do último admin ativo (resolvido em 2026-09-15):** revogar o papel `admin` ou desativar um usuário que é admin é recusado se ele for o último admin ativo (`UltimoAdminAtivo`). A checagem sozinha tem condição de corrida — dois admins revogando um ao outro ao mesmo tempo veem "ainda sobra outro" e os dois saem —, por isso toda operação que pode reduzir o número de admins ativos pega antes um `pg_advisory_xact_lock` de chave fixa (`app/services/usuarios.py::LOCK_ADMINS_ATIVOS`) e só então conta, em `READ COMMITTED` (verificado em código). Advisory lock, e não `SELECT ... FOR UPDATE` na linha de `papel`, porque `FOR UPDATE` exige privilégio de `UPDATE`, que a `pessoas_app` não tem em `papel`. A espera pela trava tem teto (`SET LOCAL lock_timeout`), porque qualquer sessão do banco — inclusive a role de backup — consegue segurar um advisory lock, e sem teto a revogação ficaria pendurada ocupando conexão de um pool pequeno. A trava recusa rodar em `AUTOCOMMIT` (onde ela não serializaria nada) e fora de `READ COMMITTED`.

  **Ordem de aquisição, fixada depois de dois deadlocks reproduzidos:** **toda** função desta camada pega a trava de admins como primeiro passo — `criar_primeiro_admin`, `definir_ativo`, `revogar_papel` e também `conceder_papel`, que não mexe na contagem de admins. O motivo do último: o `INSERT` em `usuario_papel` faz o Postgres tomar `FOR KEY SHARE` na linha de `usuario` (checagem de chave estrangeira), então, sem passar pela trava, ele formava a ordem inversa de `definir_ativo`. Com duas chamadas compostas na mesma transação — o padrão que este plano prescreve, um commit só — isso dava deadlock de verdade (40P01). A trava vem antes inclusive do `flush()`, que já tranca linha. `definir_ativo` a pega **sempre**, não só ao desativar. Enquanto só a desativação travava, uma reativação (que pega `FOR UPDATE` sem trava) e uma desativação chegavam em ordem inversa e davam deadlock de verdade (40P01); e o bootstrap, que segura a trava, podia correr com uma reativação e terminar com dois admins ativos, furando o "não é porta alternativa para criar admin sem autor". Quem escrever serviço novo sobre `usuario` segue essa ordem.

  **Efeito colateral da mesma correção, registrado porque muda comportamento:** como `conceder_papel` também trava, uma concessão e uma revogação simultâneas do mesmo papel deixaram de se perder — antes o `INSERT` não commitado era invisível para o `DELETE`, que respondia "nada mudou", não auditava, e o papel ficava. Agora a segunda espera a primeira e **vence quem commita por último**. Se a MDCA quiser outra regra de desempate (ex.: revogação sempre vence), é decisão de negócio e vira spec.

  **A espera tem teto e o estouro tem nome:** `SET LOCAL lock_timeout` vale para a trava **e** para o `FOR UPDATE` (não volta para o padrão no meio), e o estouro — assim como um deadlock (40P01) — vira `OperacaoConcorrente`. **Contrato que isso cria:** a transação inteira de quem chama herda esse teto de espera, porque tudo entre a trava e o commit roda segurando a trava global. Essa exceção **não** é `ErroUsuario`: quando ela aparece a transação já está abortada, e quem chama precisa dar `rollback()` antes de usar a sessão — está na docstring, porque um handler que tratasse tudo como erro de regra devolveria 409 e quebraria na consulta seguinte.

  **`definir_ativo` trava a linha (`SELECT ... FOR UPDATE`) antes de decidir.** A versão anterior lia o valor e comparava: numa corrida com uma reativação, a revogação de acesso via "já está como eu quero", respondia "sem mudança" e a pessoa **continuava com acesso**, sem auditoria. Um `UPDATE` condicional também não resolve — se a linha, no snapshot dele, já parecer inativa, ele não casa a condição e não espera lock nenhum.

  **Criação de usuário é `INSERT ... ON CONFLICT DO NOTHING`,** não "consultar e depois inserir" (duas criações simultâneas do mesmo e-mail passariam as duas pela consulta) e não `SAVEPOINT`: a revisão adversarial demonstrou que, depois da violação de `UNIQUE` dentro de um savepoint, o objeto vira transiente e a sessão fica inutilizável com `PendingRollbackError` — o que, dentro de `criar_primeiro_admin`, exigiria um `rollback()` que soltaria a trava. Com `ON CONFLICT`, linha ausente no `RETURNING` já significa e-mail repetido e a transação segue viva.

  **Limite conhecido:** se, por SQL direto fora do sistema, todos os admins ficarem inativos, o comando de bootstrap só recupera com um **e-mail novo** (com o mesmo e-mail ele responde "já existe usuário com este e-mail"). O admin novo pode então reativar o antigo pelo próprio sistema. Se mesmo assim todos os admins ficarem inativos por fora do sistema, o comando de bootstrap é o caminho de recuperação. Teste de concorrência em `tests/test_usuarios.py`.
- **Senha em texto puro nunca chega a um log de aplicação (constituição §1, "vale sem exceção") — achado novo, adicionado a pedido explícito de reforçar segurança:** o corpo de `POST /api/v1/auth/login` contém a senha em texto puro por natureza (é assim que o cliente a envia). Se o backend adicionar qualquer middleware de log de request/response no futuro (comum, ex.: para depuração), esse middleware **precisa** excluir o corpo de `/auth/login` (e o header `Authorization` de toda rota) do que é logado — senão a senha em texto puro vaza para o Cloud Logging na primeira tentativa de qualquer usuário, revogável só trocando a senha de todo mundo. Não existe esse middleware nesta spec ainda, então não há nada para "quebrar" hoje — isto é uma restrição de projeto para quando ele existir, registrada aqui para não ser esquecida quando parecer só "adicionar um log de request para depurar mais rápido".
- **Nota de escopo:** o critério de aceite de US-02 sobre `educador` não listar famílias/crianças fora de "seus ciclos" (`spec.md`, Comportamento esperado) não é verificável só com o schema desta spec — `ciclo` e `matricula` (o vínculo usuário↔ciclo que definiria "seus ciclos") só existem a partir da spec 002. Esta spec entrega o RBAC genérico (papel → recurso); o escopo fino por ciclo é uma checagem adicional que a spec 002/005 precisa desenhar, referenciando este mecanismo, não substituindo-o.

## 5. Mecanismo de auditoria (RN08/RN09/RN14)

**Esta seção foi reescrita em duas rodadas de revisão adversarial.** 1ª rodada: a versão original tratava RN14 (imutabilidade) com reforço de banco, mas deixava RN08 (confidencialidade psicossocial) protegida só por convenção de código, o que os três revisores independentemente trataram como a falha mais grave do plano — corrigido com o denylist abaixo. 2ª rodada: apontou que o denylist e o `REVOKE` só viviam aqui, num documento que a spec 007 não é obrigada a reabrir — **a convenção agora está fixada em `../../docs/PADROES_TECNICOS.md` §1 ("Reforço de banco para RN01/RN08/RN13/RN14"), como item de Definition of Done de qualquer spec futura**; o que segue aqui é a implementação de referência, não mais a única fonte da regra.

- Um único helper, `backend/app/services/auditoria.py::registrar(usuario_id, acao, entidade, entidade_id, detalhes=None)`, é o **único** caminho de escrita em `log_auditoria`. Nenhum router ou service faz `INSERT INTO log_auditoria` diretamente. **Essa garantia era só disciplina/code review — fechada agora com uma checagem de CI (custo baixo, vale a pena dado o que essa tabela protege):** um passo de CI (`grep -rn "INSERT INTO.*log_auditoria\|log_auditoria.*insert(" backend/app --include=*.py | grep -v services/auditoria.py`, ou equivalente) falha o build se aparecer qualquer escrita em `log_auditoria` fora de `auditoria.py`. Não impede alguém determinado a escrever SQL cru deliberadamente, mas pega o caso comum (um dev novo, sem saber do padrão, escrevendo `db.execute(insert(LogAuditoria)...)` direto num router).

- **Reforço de RN08 dentro do próprio helper, não por convenção externa:**
  ```python
  # Constantes, uma por entidade confidencial — specs futuras IMPORTAM isto,
  # nunca reescrevem a string à mão (erro de digitação vira erro de import, não vazamento silencioso).
  ENTIDADE_ATENDIMENTO_CONTEUDO = "atendimento_conteudo"
  ENTIDADES_CONFIDENCIAIS = {ENTIDADE_ATENDIMENTO_CONTEUDO}  # cresce por spec — ver PADROES_TECNICOS.md §1

  def registrar(usuario_id, acao, entidade, entidade_id, detalhes=None):
      if entidade.strip().lower() in ENTIDADES_CONFIDENCIAIS:
          detalhes = None  # descarta o que o chamador tiver passado, sem exceção
      ...
  ```
  Isso move a garantia de RN08 de "50+ pontos de chamada espalhados por 8 specs futuras, cada um precisando lembrar" para "uma checagem central, no único arquivo que já existe para isso" — o mesmo padrão de defesa em profundidade que a versão original já usava para RN14 (reforço de banco), agora espelhado para a regra que mais precisa dele. `entidade` é normalizado (`strip().lower()`) antes da checagem para não escapar por diferença de caixa/espaço. **Isso reduz o risco de esquecimento, não o elimina** (a spec 007 ainda precisa lembrar de importar `ENTIDADE_ATENDIMENTO_CONTEUDO` ao chamar `registrar()`, em vez de escrever a entidade errada) — por isso o item foi promovido a Definition of Done em `PADROES_TECNICOS.md` §1/§8, checado em code review, não só confiado à leitura deste plano.

- **Segundo denylist, no nível de *campo*, não de entidade (adicionado agora, a pedido explícito de reforçar segurança de dados de criança):** entidade confidencial (RN08) e campo sensível-mas-não-confidencial são problemas diferentes. `usuario` não é uma entidade confidencial (RN08 não se aplica a ela), então uma atualização de `usuario` **pode** logar valor anterior/novo em `detalhes_json` (RN09 permite isso para entidades não confidenciais) — mas isso não deveria incluir `senha_hash`. Um diff genérico "log todo campo alterado" incluiria o hash antigo e o novo a cada troca de senha, acumulando hashes de senha numa tabela retida por 20 anos, sem nenhum valor de auditoria real. `registrar()` também recebe:
  ```python
  # Fragmentos de nome de campo, nao nomes exatos (revisao adversarial):
  # uma rota futura de troca de senha passaria `senha`/`nova_senha` num diff
  # generico e gravaria a senha em claro numa tabela retida por 20 anos.
  CAMPOS_NUNCA_LOGADOS = ("senha", "password", "token", "segredo", "secret")

  def registrar(usuario_id, acao, entidade, entidade_id, detalhes=None):
      if entidade.strip().lower() in ENTIDADES_CONFIDENCIAIS:
          detalhes = None
      elif detalhes:
          detalhes = {k: v for k, v in detalhes.items() if k not in CAMPOS_NUNCA_LOGADOS}
      ...
  ```
  Diferente de `ENTIDADES_CONFIDENCIAIS` (por tabela inteira), este é por **nome de campo**, então se aplica automaticamente a qualquer tabela futura que também tenha uma coluna chamada `senha_hash` (não deveria haver outra, mas o filtro não depende de listar cada tabela). Specs futuras com outro campo sensível-mas-não-confidencial (ex.: um token de reset de senha, se um dia existir) adicionam o nome aqui, mesmo padrão.

- **Auditoria de tentativa negada (lacuna nova encontrada na revisão — a spec exige e a versão original não cobria):** `spec.md`, US-02, exige explicitamente "quando [`coordenacao`] tenta acessar o conteúdo de um atendimento psicossocial, então o acesso é negado **e a tentativa é auditada**" (também no critério de aceite). Isso é uma leitura negada (403), não uma escrita — a versão original do helper só era chamado "após a operação de negócio ter sucesso", o que estruturalmente não cobre esse caso. Correção: a dependência de autorização (`backend/app/auth/`) chama `registrar(usuario_id, "tentativa_negada", entidade, entidade_id)` sempre que uma rota **marcada como sensível** (a primeira, e por ora única, é o conteúdo de `atendimento_conteudo` — a marcação é por decorator/config na rota, não em todo 403 do sistema, para não inflar `log_auditoria` com toda tentativa de acesso comum negada) devolve 403. Isso significa que o gatilho de auditoria não é só "POST/PATCH bem-sucedido" — é "escrita bem-sucedida" **ou** "leitura negada em recurso marcado sensível".

- Fora desses dois pontos (POST/PATCH e leitura negada em recurso sensível), a chamada ao helper continua explícita por endpoint, não um hook genérico de ORM (`after_flush` do SQLAlchemy): um hook genérico não sabe, por si só, o que é `acao` em termos de domínio, nem quais campos pertencem a `detalhes` — só a checagem de `ENTIDADES_CONFIDENCIAIS` acima é automática/central; o resto continua desenhado por endpoint.

- **Atomicidade (lacuna encontrada na 1ª rodada; a 2ª rodada apontou que a correção continua sendo convenção, sem trava estrutural — registrado aqui com a mesma honestidade usada no resto do documento para riscos residuais):** a escrita de negócio (ex.: `DELETE FROM usuario_papel`, `UPDATE usuario SET ativo = false`) e a chamada a `registrar()` acontecem **na mesma transação de banco — um único commit**. Sem isso, um crash do processo entre as duas operações deixa uma mudança de estado sem qualquer rastro de auditoria (viola RN09) — e, no caso de `usuario_papel` (que não guarda histórico próprio, ver §2.6), a informação de que aquele papel um dia existiu se perde para sempre, não só temporariamente. Mecanismo estrutural (não só disciplina): a dependência `get_db` do FastAPI (`backend/app/core/db.py`) entrega **uma única `Session` por requisição**, via `Depends`, reaproveitada por todo o request handler — `registrar()` recebe essa mesma sessão como parâmetro e nunca abre uma `Session` própria nem chama `commit()`; só o router/service da operação, no fim, faz um commit único.

**Armadilha concreta que quebra isso, encontrada em revisão adversarial — vale mais que o parágrafo acima:** numa criação (`POST /usuarios`), o `entidade_id` que a auditoria precisa só existe depois que o banco gera a PK. Com `autoflush=False` (que é como a `SessionLocal` está configurada), `usuario.id` ainda é `None` logo após o `db.add()` — e `log_auditoria.entidade_id` é `NOT NULL`. O código estoura, e a correção intuitiva sob prazo é enfiar um `db.commit()` antes do `registrar()`. Pronto: escrita de negócio e auditoria em transações separadas, exatamente o que esta seção diz estar resolvido, com o teste "existe entrada em `log_auditoria`" passando normalmente e a garantia sumindo em silêncio.

A resposta certa é **`db.flush()`** — envia o `INSERT` e popula a PK sem encerrar a transação:
```python
db.add(usuario)
db.flush()                       # usuario.id existe a partir daqui; nada foi commitado
registrar(db, ..., entidade="usuario", entidade_id=usuario.id)
db.commit()                      # um commit só, os dois INSERTs juntos
```
Quem implementar qualquer endpoint de escrita das specs 002 em diante precisa saber disso; é a diferença entre a atomicidade ser real ou ser prosa. **Risco residual aceito, não eliminado:** nada impede um service futuro de abrir uma `Session` própria por engano (ex.: `SessionLocal()` direto) — o teste do item abaixo (entrada existe em `log_auditoria`) verifica o resultado feliz, não simula um crash no meio para provar atomicidade de verdade. Aceitar isso é mais barato do que construir um mecanismo de Unit of Work mais rígido para 6 pessoas numa spec fundacional; revisitar se um incidente real acontecer.

- Teste obrigatório (`PADROES_TECNICOS.md` §7) por endpoint de escrita: existe uma entrada em `log_auditoria` depois da chamada, com `entidade`/`entidade_id` corretos; e, para `atendimento_conteudo` especificamente (quando a spec 007 existir), que `detalhes_json` é `NULL` mesmo que o código do endpoint tente passar algo.

- **Reforço de banco para RN14**, na mesma migration que cria a tabela:
  ```sql
  REVOKE UPDATE, DELETE ON pessoas.log_auditoria FROM pessoas_app;
  GRANT INSERT, SELECT ON pessoas.log_auditoria TO pessoas_app;
  ```
  **Desde a migration 0004 o `INSERT` é por coluna** — `id` e `ocorrido_em` só vêm do banco (§2.9).
  `pessoas_app` é o nome da *role* de banco usada pela conexão do backend (`DATABASE_URL`) — nome fixado aqui porque nenhum documento anterior o tinha decidido; usar esse nome ao provisionar a role no Supabase.

  **Limite honesto desse reforço (apontado na revisão, não estava dito antes):** isso protege contra um bug/injeção de SQL via a conexão normal do backend. **Não** protege contra alguém com credencial de superusuário/DBA do Supabase (quem roda a migration precisa de privilégio maior que `pessoas_app` para criar tabela) — RN14 ("ninguém, incluindo admin") é sobre o papel de aplicação `admin`, não sobre acesso de infraestrutura. Correção de dado errado em `log_auditoria` nunca é `UPDATE`/`DELETE` — é uma entrada nova, corretiva, referenciando a original.

  **Teste de regressão exigido (novo, para este privilégio não "voltar" silenciosamente):** o CI deste módulo deve incluir um teste que conecta como `pessoas_app` e verifica que `UPDATE`/`DELETE` em `log_auditoria` falha por permissão — para pegar o caso de uma migration futura rodar algo como `GRANT ALL ON ALL TABLES IN SCHEMA pessoas TO pessoas_app` sem lembrar dessa exceção.

## 6. Migration Alembic

- Uma única revisão inicial (`0001_fundacao_usuarios_auditoria` ou equivalente gerado pelo Alembic), cobrindo, nesta ordem (respeita dependência de FK): `eixo_atuacao` → `organizacao` → `organizacao_eixo` → `papel` → `usuario` → `usuario_papel` → `log_auditoria` → `limite_login` → seeds (`eixo_atuacao`, `papel`, linha única de `organizacao`) → `REVOKE DELETE` em `usuario` (§2.5) → `REVOKE`/`GRANT` de `log_auditoria` (§5).
- `alembic.ini` com `version_table_schema="pessoas"`; todos os `Table`/modelo SQLAlchemy com `schema="pessoas"` (`PADROES_TECNICOS.md` §1).
- `downgrade()` remove as tabelas na ordem inversa — inclui reverter o `GRANT`/`REVOKE` antes de dropar a tabela.
- Checklist de PR desta migration (`PADROES_TECNICOS.md` §4/§8): roda contra banco limpo no CI; revisada por mais de uma pessoa da equipe de 6 por criar o alicerce que toda spec futura herda.

## 7. O que fica para depois (não resolver aqui)

- Papel de acesso do Administrativo/RH (EP-13) — `papel` não ganha uma 5ª linha nesta migration; ver `docs/PERSONAS.md` e pergunta em aberto #1 de `spec.md`. **Custo aceito, apontado na revisão adversarial:** como não existe tabela de permissão dinâmica (`papel_permissao`) — a checagem "esse papel pode fazer X" é por decorator/config na própria rota, não dado no banco — dar ao papel novo acesso a recursos já existentes (ex.: ler `usuario`) vai exigir editar rotas de specs já entregues, não só um `INSERT` em `papel`. Aceito deliberadamente por ora (4 papéis fixos não justificam uma tabela de permissão genérica ainda — YAGNI); revisitar se o número de papéis crescer de verdade.
- Sucessão de acesso quando um psicólogo sai (pergunta em aberto #3 de `spec.md`) — nenhuma coluna/tabela de "transferência de titularidade" é criada aqui; se vier a existir, é migration futura sobre `atendimento_psicossocial` (spec 007), não sobre `usuario`.
- Período de inatividade configurável (US-04, pergunta em aberto #2) — sem coluna nova; quando definido, é um valor de configuração (`Settings`) comparado contra `usuario.criado_em`/último login, não um campo persistido nesta spec. (Nota: nada aqui grava "último login" ainda — se o período de inatividade precisar disso, é campo a adicionar em `usuario` na spec que implementar a US-04 de fato, ainda não coberta pela Fase 0a.)
- Mitigação técnica contra admin criar acesso indevido a si mesmo (`CONTEXTO_MDCA.md` §5.6 #9) — decisão já tomada de não mitigar na v1. **Ligação explícita que faltava (apontada na revisão):** a semântica de união de papéis (§2.6) é o mecanismo técnico exato por onde esse risco se materializaria contra o conteúdo psicossocial especificamente — um `admin` pode conceder `psicologo` a si mesmo e, pela união, passar a ler conteúdo que a spec deliberadamente esconde até dele. A auditoria (agora reforçada, §5) continua sendo a mitigação aceita; nenhuma restrição nova é criada aqui.

## 8. Perguntas em aberto herdadas de `spec.md`

Ver `spec.md` §"Perguntas em aberto" — nenhuma delas bloqueia o schema acima; todas afetam comportamento/spec futura, não a fundação criada aqui.
