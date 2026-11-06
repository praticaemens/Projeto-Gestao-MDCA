# 007 — Atendimento Psicossocial e Confidencialidade

> **RASCUNHO para aprovação.** Cobre o épico **EP-07 — Atendimento Psicossocial e Confidencialidade** do backlog: **US-25** (registro de atendimento, Jira SCRUM-48) e **US-26** (confidencialidade do conteúdo, SCRUM-49). A **US-27** (sucessão de acesso quando o profissional sai, Should/Fase 2) fica fora, mas a pergunta dela aparece aqui porque muda o desenho. A **SPIKE-02** (guarda do registro psicossocial, SCRUM-16) continua sem resposta, e as perguntas dela estão na seção final.
>
> Esta é a spec de que a **spec 008** (fichas e documentos-base, rascunho no PR #14) depende: ela diz que a Ficha de Evolução "é conteúdo psicossocial — spec 007 manda". Ver a pergunta P-3.
>
> Esta spec não traz `plano.md` nem código. Tudo o que aparece como **proposta** na seção "Dados" é sugestão técnica para o plano, não decisão.

## Problema

A MDCA pediu, na elicitação (`CONTEXTO_MDCA.md` §5.4):

- existem **dados confidenciais preenchidos apenas pelos psicólogos, que ninguém além deles vê**;
- a coordenação deve saber **apenas** que o registro foi preenchido e que o psicólogo conversou com aquela pessoa, **nada do conteúdo**.

O backlog (EP-07) explica o motivo: é **sigilo profissional**. O psicólogo é o "único perfil com acesso ao conteúdo desses registros, por exigência de sigilo profissional". Hoje esse registro vive em papel, fora de qualquer controle de acesso verificável.

O risco desta spec é diferente do das outras. Num cadastro comum, um bug de permissão mostra um dado a quem não devia. Aqui, o mesmo bug quebra um sigilo profissional sobre criança em vulnerabilidade, guardado por até 20 anos (`CONTEXTO_MDCA.md` §7.2). Por isso a confidencialidade não pode depender de **um** ponto de controle (o `if` da rota). Ela precisa sobreviver:
- a um endpoint novo escrito sem cuidado;
- a uma exportação genérica;
- à trilha de auditoria;
- ao log de aplicação;
- ao backup;
- e a quem tem acesso ao painel do banco.

### Relação com o que já existe ou está em PR (conferido em 2026-11-05)

- **Spec 008, fichas e documentos (PR #14, `feat/pessoas/008-009-specs`).** A 008 diz que a Ficha de Evolução "é conteúdo psicossocial", que "spec 007 manda" em conteúdo e permissões, e que a RN08 vale para "qualquer download/impressão". O plano dela já prevê que as fichas psicossociais vão "para a estrutura da spec 007 (RN08) em vez de `ficha` genérica". **Resposta desta spec à 008:**
  - **Classe de proteção.** O texto da Ficha de Evolução tem a mesma proteção do conteúdo do atendimento: camadas A, B e C da seção "Dados", 403 com auditoria de tentativa para quem não é `psicologo`, e nada na auditoria nem no log.
  - **Onde fica.** A proposta é gravar o texto **na estrutura desta spec** (`atendimento_conteudo`), não em `ficha.valores_json`. O motivo é técnico: `registrar()` descarta os detalhes **pelo nome da entidade**. Uma ficha auditada como `ficha` teria o `valores_json` gravado na auditoria, e a role `pessoas_app` (que lê `ficha`) leria o texto. Se a 008 precisar de tabela própria, o nome dela entra em `ENTIDADES_CONFIDENCIAIS` e recebe as mesmas camadas, na mesma PR. A decisão final depende da P-3.
  - **Download e impressão.** Do PDF da Ficha de Evolução: nenhum até a P-5. O critério da 008 "download de PDF de ficha gera auditoria" vale, até lá, só para fichas que não são psicossociais.
  - **Correção.** A 008 trata a ficha como imutável e pergunta sobre correção. Esta spec tem a mesma pergunta (P-4); a resposta deve ser uma só.
- **Auditoria (PR #17, `feat/pessoas/001-002-rotas-de-escrita`).** `GET /auditoria` é só de `admin` e `coordenacao`. A constante `ENTIDADES_CONFIDENCIAIS`, em `app/services/auditoria.py`, é usada tanto na gravação (`registrar()` descarta `detalhes_json`) quanto na leitura (a rota de auditoria importa a mesma constante). Na revisão do PR #17 ficou pedido que, "quando a spec 007 chegar", as entidades dela entrem ali. **Entidades desta spec na lista:**
  - `atendimento_conteudo` **entra** (já está, via `ENTIDADE_ATENDIMENTO_CONTEUDO`);
  - `atendimento_psicossocial` (o metadado) **não entra**. Ver em "Regras de negócio" como evitar que o texto entre pela auditoria do metadado;
  - qualquer tabela futura que guarde conteúdo psicossocial (por exemplo, uma tabela própria da Ficha de Evolução, P-3) **entra** na mesma PR que a cria.
- **Spec 004, criança e família (PR #18, pasta `004-cadastro-crianca-familia`; emendas no PR #15).** A 004 diz que o psicossocial "pendura na `crianca`", que o `psicologo` **lê** criança e família (não escreve), e que o `educador` recebe 403 em todas as rotas dela. Esta spec é coerente com isso: o atendimento referencia `crianca`, o `psicologo` não precisa de escrita na 004, e o `educador` também não vê o metadado do atendimento.
  - **Psicólogo transversal aos ciclos.** A emenda à 004 (PR #15, pergunta 0) e a spec 010 (pergunta 1) perguntam se o `psicologo` enxerga todas as crianças ou só as dos ciclos em que atua. Esta spec **depende** dessa resposta. O provisório dela ("qualquer criança cadastrada", para registrar e para ler) só vale enquanto a 004 der ao `psicologo` leitura de todas as crianças, como o PR #18 faz hoje. Se a 004/010 restringirem por ciclo, o mesmo escopo passa a valer aqui.
- **Arquivo em bucket privado (emenda de foto à 004, PR #15).** Esta spec não tem upload (ver "Fora de escopo"). Se um dia houver anexo de atendimento, ele segue aquele padrão (chave opaca, URL assinada, auditoria sem nome de arquivo), **mais** as camadas desta spec. Uma URL assinada entregue a quem não é `psicologo` é vazamento, mesmo com bucket privado.

## Fora de escopo

- **Sucessão de acesso** quando o profissional deixa a MDCA (US-27, Should/Fase 2). O comportamento provisório desta spec já deixa o histórico legível a outro psicólogo (ver P-2 e P-6), mas a regra de transferência com autor, data e justificativa é da US-27.
- **Agendamento de atendimentos.** O protótipo de telas (`mdca-telas`, branch `refatoracao/modularizar-mdca-06-psicologia-calendario`) tem um status "Agendado". Nenhum material de requisito pede agenda; ver P-8.
- **Fichas e documentos-base** (spec 008). Aqui só se define a **classe de proteção** do conteúdo psicossocial, que a 008 reaproveita. Se a Ficha de Evolução e o registro da US-25 forem a mesma coisa, ver P-3.
- **Política de retenção e eliminação por categoria** (US-32, EP-09, Fase 2). Depende da SPIKE-02 e da SPIKE-07.
- **Upload de arquivo anexo** ao atendimento (laudo escaneado, por exemplo). Segue a decisão de escopo do `CONTEXTO_MDCA.md` §14: sem upload no MVP.
- **Tela** (frontend).

## Regras de negócio

Todas vêm do `CONTEXTO_MDCA.md` §6, da constituição ou do backlog. Nenhuma é nova.

- **RN08:**
  - O **conteúdo** do atendimento é visível apenas ao papel `psicologo`.
  - O **metadado** (que houve atendimento, com quem, quando) é visível à coordenação.
  - Isso vale também para a auditoria: uma alteração no conteúdo gera auditoria **só com metadado**, nunca com o texto anterior ou novo.
  - Constituição §1: é proibido ler o conteúdo "por qualquer via que não seja o papel `psicologo` — **incluindo pela trilha de auditoria**".
- **US-26, critérios 2 e 3:**
  - Um usuário sem o papel `psicologo` que tenta acessar o conteúdo **por qualquer via** recebe acesso **negado no servidor**, e a **tentativa fica registrada em auditoria**.
  - O `admin` **também** não vê o conteúdo.
- **US-25, critério 1:** ao registrar, o psicólogo informa **data** e **conteúdo**, e o sistema grava a **autoria**.
- **US-25, critério 3:** um registro de atendimento **não pode ser excluído** por ninguém. Mesmo princípio da constituição §4.
- **RN07:** a **data do atendimento** e a **data do registro** são campos distintos. Registro retroativo é normal.
- **RN09 / RN14:** toda escrita relevante é auditada, e o log é imutável.
- **Auditoria do metadado:** a entrada de auditoria do `atendimento_psicossocial` monta `detalhes_json` a partir de uma **lista explícita** de campos de metadado (criança, profissional, data do atendimento), nunca a partir do corpo da requisição inteiro. `ENTIDADES_CONFIDENCIAIS` filtra pelo **nome da entidade**. Um corpo com o texto, auditado sob o nome do metadado, passaria pelo filtro.
- **Constituição §1:** nunca há dado pessoal em log de aplicação. Para esta spec, isso inclui o **texto do conteúdo**, que é mais sensível que nome ou documento.
- **`docs/PADROES_TECNICOS.md` §1** (Definition of Done de qualquer spec que crie a tabela de conteúdo):
  - nome da tabela em `ENTIDADES_CONFIDENCIAIS`, na mesma PR;
  - uso da constante `ENTIDADE_ATENDIMENTO_CONTEUDO`;
  - sem `DELETE` por padrão.
- **Personas fechadas (constituição §10):** esta spec não cria papel novo.

## Comportamento esperado

**Registro (US-25)**
- Dado um `psicologo` e uma criança cadastrada, quando ele registra um atendimento informando a data do atendimento e o conteúdo, então o sistema guarda:
  - o **metadado**: criança, profissional (o próprio usuário logado, nunca um valor enviado pelo cliente), data do atendimento e momento do registro;
  - o **conteúdo**, separado do metadado;
  - uma entrada de auditoria `criar` com metadado e **sem o texto**.
- Dado um registro retroativo (data do atendimento anterior a hoje), quando é gravado, então é aceito, e a data do atendimento fica distinta do momento do registro (RN07).
- Dado uma data de atendimento **no futuro**, quando enviada, então ver P-9. Esta spec não decide.
- Dado um registro de atendimento, quando qualquer usuário tenta excluí-lo, então não existe rota de exclusão, e a role de banco da aplicação também não tem `DELETE` nas tabelas desta spec.
- Dado um `psicologo` com o **conteúdo** que quer corrigir, então ver P-4.
  - **Até a resposta, esta spec não prevê rota de edição do conteúdo.** Não é uma regra ("conteúdo é imutável"); é não construir o que ainda não foi definido.
- Dado uma criança **desativada** (RN01), quando o psicólogo consulta o histórico dela, então os atendimentos continuam legíveis para ele.
  - Registrar atendimento novo para criança desativada: ver P-10.

**Leitura do conteúdo (US-25, critério 2; US-26)**
- Dado um usuário com o papel `psicologo`, quando abre um atendimento, então lê o conteúdo.
  - **Provisório até a P-2:** qualquer usuário ativo com o papel `psicologo` lê o conteúdo de qualquer atendimento, não só dos que ele registrou. É a leitura literal da RN08 ("visível apenas ao **papel** `psicologo`") e da tabela de permissões do `CONTEXTO_MDCA.md` §10. A US-25 diz "conforme a política de acesso definida", e essa política não foi definida pelo cliente.
- Dado um usuário **sem** o papel `psicologo` (`admin`, `coordenacao`, `educador`), quando tenta ler o conteúdo por qualquer rota, então:
  - recebe **403**;
  - a resposta não contém nenhum trecho do conteúdo;
  - fica gravada uma entrada de auditoria de **tentativa negada**, com quem, qual atendimento e quando, sem o texto.
  - É o mecanismo que a spec 001 já previu: `tentativa_negada` em rota marcada como sensível (`specs/001-cadastro-usuario-acesso/plano.md` §5).
  - **O papel é conferido antes de buscar o atendimento.** A resposta é o mesmo 403 exista ou não o id pedido, para a rota não servir de sonda de existência. A `tentativa_negada` grava o id pedido mesmo que ele não exista. É o padrão do PR #3 em `GET /usuarios/{id}`, e vale também para o `educador` na rota de metadado.
- Dado um usuário com o papel `psicologo` que teve o acesso revogado (`usuario.ativo = false`), quando tenta ler o conteúdo, então é recusado já na autenticação, como em qualquer rota (constituição §1, revogação imediata).

**Metadado (US-26, critério 1)**
- Dado um atendimento registrado, quando `coordenacao`, `admin` ou `psicologo` consulta a criança, então vê a lista de atendimentos com **data do atendimento** e **profissional responsável**, e **nada do conteúdo**:
  - nem trecho;
  - nem tamanho do texto;
  - nem indicação derivada do texto, como palavra-chave, resumo ou classificação automática.
- Dado um `educador`, quando consulta a criança, então **não** vê a lista de atendimentos psicossociais (`CONTEXTO_MDCA.md` §10: "Atendimento (metadado)" é "—" para `educador`).

**Vias indiretas: todas fecham para o conteúdo**
- **Auditoria:** nenhuma entrada de `log_auditoria` ligada a esta spec contém o texto do conteúdo. Isso vale para criação, leitura negada e qualquer edição futura (P-4). É garantido pelo `registrar()` (descarta `detalhes_json` de entidade confidencial), e não pela disciplina de quem escreve o endpoint.
- **Log de aplicação:** o texto nunca aparece em stdout, em exceção, em stack trace ou em log de request/response.
  - Inclui erro de banco. São dois caminhos:
    - os **parâmetros** do comando, que o engine já esconde com `hide_parameters=True`;
    - a **mensagem do servidor**. Uma violação de `NOT NULL`/`CHECK` traz no `DETAIL` "Failing row contains (...)" com a linha inteira, inclusive o texto, e `hide_parameters` **não** esconde isso. O handler genérico (`logger.exception` em `main.py`) mandaria a linha para o stdout.
  - Por isso, as rotas de conteúdo capturam `DBAPIError` e registram no log só o tipo do erro, sem a mensagem da exceção, e a tabela de conteúdo não tem restrição que dependa do texto (ver "Dados"). Com a camada B, a linha teria cifra em vez de texto: é mais um argumento para B.
  - Inclui erro de validação (422): o handler atual já não devolve o `input`.
- **Exportação completa (US-35):** a exportação pedida pela coordenação leva **o metadado, e não o conteúdo**. Como o conteúdo sobrevive ao fim do semestre fica para a P-5.
- **Exportação e impressão pelo próprio psicólogo:** ver P-5.
- **Financeiro:** a role `financeiro_app` não lê nenhuma tabela desta spec. A allowlist de `scripts/testa_privilegios.py` já reprova qualquer tabela nova legível por ela.
- **Seeds:** o gerador de dados fictícios só produz conteúdo obviamente fictício (texto de preenchimento), nunca texto plausível de atendimento real.

## Permissões

Usa só os papéis da lista fechada de `docs/PERSONAS.md`. Reproduz `CONTEXTO_MDCA.md` §10.

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Atendimento: **metadado** (que houve, com quem, quando, por quem) | leitura | leitura | — | criar + leitura |
| Atendimento: **conteúdo** | **— (403 + auditoria)** | **— (403 + auditoria)** | **— (403 + auditoria)** | criar + leitura (edição: P-4) |
| Excluir atendimento | — | — | — | — (ninguém, US-25) |

**O que `admin` e `coordenacao` não veem, explicitamente:**
- o texto do conteúdo;
- qualquer trecho, resumo, contagem de caracteres ou campo derivado dele;
- o conteúdo dentro da auditoria;
- o conteúdo dentro da exportação completa.

**`admin` também não vê o conteúdo por ser administrador do sistema** (US-26, critério 3). Ser dono dos usuários e papéis não dá acesso ao conteúdo.

**Brecha conhecida, a decidir com o cliente (P-7).** A autorização da spec 001 é a **união** dos papéis do usuário (`specs/001-cadastro-usuario-acesso/plano.md` §2.6), e é o `admin` quem concede papéis. Logo, um `admin` pode conceder o papel `psicologo` a si mesmo (ou a uma conta que controle) e passar a ler o conteúdo. Hoje isso fica registrado em auditoria (`conceder_papel`, imutável por RN14), mas nada impede. É o mesmo risco da "conta fantasma" (`CONTEXTO_MDCA.md` §5.6 #9), com o agravante de que aqui o alvo é o dado mais sensível do sistema. Esta spec **não** muda a regra de papéis (isso seria mudança na spec 001 e em `PERSONAS.md`); registra a brecha para decisão.

**Mesma pessoa com `coordenacao` e `psicologo`:** pela regra de união, ela lê o conteúdo. É coerente com a RN08 (o papel `psicologo` está presente). Ver P-7, caso a MDCA queira separar.

## Dados

O modelo do `CONTEXTO_MDCA.md` §9.5 é o ponto de partida: **metadado** e **conteúdo** em tabelas separadas, "para que a separação física torne o controle de acesso mais difícil de furar por acidente".

```
atendimento_psicossocial  (id, crianca_id, profissional_usuario_id,
                           data_atendimento, criado_em)
atendimento_conteudo      (atendimento_id, conteudo, criado_em)
```

- `profissional_usuario_id` vem **sempre** do usuário autenticado, nunca do corpo da requisição (US-25: "o sistema grava minha autoria").
- `data_atendimento` (quando aconteceu) e `criado_em` (quando foi lançado, preenchido pelo banco) são campos distintos (RN07). É o mesmo par do `CONTEXTO_MDCA.md` §9.5, sem um terceiro campo de data.
- `atendimento_conteudo` está 1:1 com o atendimento **neste rascunho**. Se a P-4 vier como adendo ou retificação, vira 1:N (vários textos por atendimento, cada um com autor e data). O plano não deve travar a PK em `atendimento_id` sem a resposta da P-4: uma PK própria com FK para o atendimento serve aos dois casos.
- **Campos que esta spec não cria, por falta de definição** (ver P-1, P-3, P-8):
  - `familia_id`, para atendimento à família;
  - `tipo` (Individual/Familiar, do protótipo);
  - `status`;
  - `projeto_id`;
  - `encaminhamento`.

  O protótipo de telas tem `tipo`, `status`, `projeto` e um campo "Encaminhamento", mas protótipo não é requisito. Antes de virar coluna, cada um precisa da resposta sobre se é **metadado** (a coordenação vê) ou **conteúdo** (só o psicólogo vê). Classificar errado é exatamente o vazamento que esta spec existe para impedir.

### Como o banco garante a RN08 (**proposta para o `plano.md`, não decisão**)

Hoje a garantia da RN08 no código é uma só: o `registrar()` descarta `detalhes_json` de `atendimento_conteudo`. Isso protege a auditoria. Não protege:
- um endpoint novo que faça `SELECT` na tabela de conteúdo;
- uma exportação genérica que varra o schema;
- um relacionamento ORM carregado sem querer;
- o backup;
- o painel do Supabase.

As três camadas propostas abaixo são independentes; o plano decide quais entram.

**Camada A — privilégio de banco: a role de runtime não lê o conteúdo.**
- `REVOKE ALL ON pessoas.atendimento_conteudo FROM pessoas_app`. A role que atende **todas** as rotas não lê nem escreve o conteúdo.
- Uma role nova, `pessoas_psicossocial`, com só `SELECT` e `INSERT` (por coluna, sem `DELETE`) em `atendimento_conteudo`, e nada mais no schema.
- O backend abre a conexão dessa role **somente** dentro das rotas de conteúdo, **depois** de conferir que o usuário tem o papel `psicologo`. O engine também usa `hide_parameters=True`.
- O que isso compra: qualquer código que use a sessão normal (exportação, listagem, relacionamento ORM, um endpoint novo esquecido) **falha com erro de permissão** em vez de vazar. O esquecimento quebra alto e cedo, o mesmo princípio da migration 0002 para `DELETE`.
- O que **não** compra: o backend tem as duas credenciais. Um backend comprometido lê tudo.
- `scripts/testa_privilegios.py` ganharia asserções:
  - `pessoas_app` sem nenhum privilégio em `atendimento_conteudo`;
  - `pessoas_psicossocial` sem nada fora dela;
  - nenhuma view expondo a tabela.

**Camada B — cifra na aplicação, com a chave fora do banco.**
- O conteúdo é gravado cifrado (cifra autenticada) pela aplicação, com uma chave que vive só na variável de ambiente do serviço no Render, nunca no banco nem no repositório.
- É a mitigação que o próprio `CONTRATO-PROJETO-CICLO.md` pediu para decidir **antes** desta spec ("o conteúdo psicossocial (spec 007) deveria ser cifrado na aplicação, com a chave fora do banco: é a única mitigação que sobrevive a esta decisão"). A decisão de 2026-09-22 (um projeto Supabase só, compartilhado com o financeiro) significa que qualquer membro da organização no painel lê todo o schema `pessoas`. Também significa que o backup (`docs/BACKUP.md`, role `pessoas_backup`, que lê toda tabela nova) carrega o conteúdo, e quem guarda a chave do backup o leria.
- Com a camada B, o painel, o backup e a role `postgres` só veem texto cifrado.
- **Limite conhecido:** o tamanho da cifra revela o tamanho aproximado do texto a quem lê o banco (painel, backup). O risco é baixo, mas contradiz o "nem tamanho do texto" de "Comportamento esperado", que vale para a **aplicação**. O plano decide entre aceitar o limite ou preencher o texto até um tamanho fixo por faixa antes de cifrar.
- O custo, que é decisão do cliente e não técnica (P-6): **perder a chave é perder 20 anos de prontuário**. Quem guarda a chave, como ela é rotacionada e como ela sobrevive ao fim do semestre precisa de dono antes da implementação.

**Camada C — o que já existe e continua valendo.**
- `ENTIDADES_CONFIDENCIAIS` no `registrar()`.
- O handler de 422 sem `input`.
- `hide_parameters=True` no engine.
- A allowlist da `financeiro_app`.

A **proposta** desta spec é **A + B + C**, com a decisão final no plano.
- A sozinha não resolve o painel nem o backup.
- B sozinha não impede que um endpoint esquecido devolva texto cifrado (inútil, mas sinal de bug) nem que uma rota de conteúdo sem checagem de papel decifre para qualquer um.
- Se o cliente não aceitar o risco da chave (P-6), cai para **A + C** e o limite fica escrito: painel e backup leem o conteúdo.

Outras restrições:
- Sem `DELETE` em `atendimento_psicossocial` nem em `atendimento_conteudo` para a role de runtime. Já é o default da 0002; não conceder.
- **`UPDATE` e `SELECT` por default.** A 0001 deu `SELECT`, `INSERT` e `UPDATE` por default a `pessoas_app` (a 0002 só tirou `DELETE`), e a 0005 dá `SELECT` por default a `pessoas_backup`. Sem nada explícito, `pessoas_app` nasceria com `UPDATE` no conteúdo (contradizendo "sem rota de edição até a P-4") e o backup leria o conteúdo (a P-18 nasceria respondida "sim" sem decisão). Por isso, a migration desta spec faz `REVOKE` **explícito**, com asserção em `scripts/testa_privilegios.py`:
  - `UPDATE` de `pessoas_app` em `atendimento_conteudo` **em qualquer caso**, mesmo sem a camada A;
  - `SELECT` de `pessoas_backup` em `atendimento_conteudo` conforme a resposta da P-18. Até ela, o plano registra qual escolha fez e por quê.
- **Nenhum `CHECK` nem `NOT NULL` que dependa do texto** em `atendimento_conteudo.conteudo`. A validação (vazio, tamanho máximo) fica no schema Pydantic. Motivo: a violação de `CHECK`/`NOT NULL` traz no `DETAIL` do Postgres a linha inteira (`Failing row contains (...)`), com o texto. Isso vem na mensagem do servidor, não nos parâmetros, e `hide_parameters=True` não esconde.
- **Atomicidade (com a camada A).** Metadado e auditoria ficam na sessão de `pessoas_app`, e o conteúdo na conexão de `pessoas_psicossocial`: são duas transações. Uma falha numa delas não pode deixar metadado sem conteúdo (a coordenação veria um "houve atendimento" vazio) nem conteúdo sem metadado. O mecanismo fica para o plano. **Cuidado:** tornar `pessoas_app` membro de `pessoas_psicossocial` (para usar `SET ROLE` numa transação só) anula a camada A, porque a role de runtime passaria a poder ler o conteúdo.
- O metadado segue o padrão das outras tabelas: privilégio por coluna, `criado_em` preenchido pelo banco.

## Critérios de aceite

**Registro**
- [ ] `psicologo` registra um atendimento com data e conteúdo; o metadado guarda criança, profissional (o usuário logado) e data do atendimento; `criado_em` vem do banco.
- [ ] Uma falha ao gravar o conteúdo não deixa metadado nem auditoria órfãos, e uma falha ao gravar o metadado não deixa conteúdo órfão (teste com a falha forçada em cada lado).
- [ ] Um `profissional_usuario_id` enviado no corpo da requisição é ignorado ou recusado: a autoria é sempre o usuário autenticado.
- [ ] Registro retroativo é aceito, e `data_atendimento` ≠ `criado_em`.
- [ ] `admin`, `coordenacao` e `educador` recebem 403 ao tentar **criar** atendimento.
- [ ] Não existe rota de exclusão de atendimento (`DELETE` → 405), e a role de runtime não tem `DELETE` em nenhuma tabela desta spec (checado por catálogo).

**Confidencialidade (testes negativos)**
- [ ] `admin` recebe **403** ao ler o conteúdo de um atendimento, e a resposta não contém nenhum trecho do texto.
- [ ] `coordenacao` recebe **403** ao ler o conteúdo, idem.
- [ ] `educador` recebe **403** ao ler o conteúdo **e** ao listar o metadado.
- [ ] Para quem não é `psicologo`, a rota de conteúdo devolve o mesmo 403 com um id existente e com um id inexistente; para o `educador`, a rota de metadado também.
- [ ] Toda leitura negada de conteúdo gera **uma** entrada em `log_auditoria` (`tentativa_negada`, entidade `atendimento_conteudo`, id do atendimento, usuário), com `detalhes_json` nulo.
- [ ] A auditoria de criação de `atendimento_psicossocial` tem em `detalhes_json` só os campos de metadado da lista explícita, e nenhuma chave com o texto.
- [ ] `GET /auditoria` (PR #17), chamado por `admin` e `coordenacao`, não devolve o sentinela em nenhuma entrada.
- [ ] **Auditoria sem texto:** depois de criar atendimentos com um conteúdo-sentinela único (ex.: `SENTINELA-7f3a`), uma busca por esse texto em **todas** as colunas de `log_auditoria` não encontra nada.
- [ ] **Log de aplicação sem texto:** o mesmo conteúdo-sentinela não aparece no log capturado durante o teste. Isso inclui:
  - um erro forçado de banco **na própria `atendimento_conteudo`** (por exemplo, uma violação de restrição na gravação do conteúdo). Uma criança inexistente bate na FK do metadado e não exercita o caminho em que a linha com o texto aparece no `DETAIL`;
  - um 422 de validação;
  - um 500 não tratado.
- [ ] **Metadado sem conteúdo:** a resposta da listagem de atendimentos para `coordenacao` e `admin` não contém o sentinela, nem um campo de tamanho ou resumo.
- [ ] **Exportação:** a exportação completa da coordenação (quando a US-35 existir) não contém o sentinela. O teste nasce nesta spec e passa a valer quando a exportação existir.
- [ ] `financeiro_app` não tem `SELECT` em nenhuma tabela desta spec (allowlist existente de `testa_privilegios.py`).
- [ ] Usuário `psicologo` desativado recebe 401/403 na rota de conteúdo já na próxima requisição.
- [ ] `pessoas_app` não tem `UPDATE` em `atendimento_conteudo`, com ou sem a camada A (checado por catálogo em `testa_privilegios.py`). O privilégio de `pessoas_backup` nessa tabela é o que o plano registrou para a P-18, e não o default da 0005.
- [ ] **Se a camada A entrar:**
  - `pessoas_app` não tem nenhum privilégio em `atendimento_conteudo`;
  - uma consulta ao conteúdo feita com a sessão normal da aplicação falha com erro de permissão;
  - nenhuma view do schema expõe a tabela.
- [ ] **Se a camada B entrar:**
  - o valor gravado em `atendimento_conteudo` não contém o sentinela em texto claro (lido direto no banco com a role dona);
  - sem a chave, o backend recusa subir (não grava conteúdo em claro por esquecimento de configuração).

**Leitura pelo psicólogo**
- [ ] `psicologo` lê o conteúdo de um atendimento registrado por **outro** `psicologo` (provisório até a P-2).
- [ ] A mesma pessoa com `coordenacao` **e** `psicologo` lê o conteúdo (união de papéis, spec 001; ver P-7).

**Processo**
- [ ] `atendimento_conteudo` está em `ENTIDADES_CONFIDENCIAIS`, e o código desta spec usa `ENTIDADE_ATENDIMENTO_CONTEUDO`, nunca a string literal.

## Perguntas em aberto

Todas são do **cliente** (MDCA), exceto onde está indicado. Cada uma diz o que esta spec faz até a resposta. Nenhuma foi decidida por suposição.

**SPIKE-02 — guarda do registro (SCRUM-16, sem resposta)**
- **P-11. O prazo de 20 anos vale só para o registro psicossocial ou para todo o cadastro?** De que norma vem? O backlog levanta a hipótese de norma de conselho profissional aplicável ao prontuário psicológico; o cliente confirmou só que é "exigência do governo" (`CONTEXTO_MDCA.md` §5.6 #3). *Até a resposta:* esta spec não implementa prazo nem eliminação (US-32 é Fase 2); o registro fica guardado indefinidamente, como o resto do schema.
- **P-12. Depois do prazo, o registro psicossocial é eliminado, anonimizado ou continua guardado?** (`CONTEXTO_MDCA.md` §5.6 #10.) *Até a resposta:* nada é eliminado automaticamente. A US-32 também diz "sinaliza à coordenação, sem eliminar automaticamente".
- **P-13. O responsável legal pode pedir a eliminação do registro psicossocial?** E a criança, ao atingir a maioridade, pode pedir acesso ao próprio registro? (§5.6 #7, para o caso psicossocial.) *Até a resposta:* não há fluxo; o pedido é tratado fora do sistema.

**Quem lê, e quando a pessoa sai**
- **P-2. Política de acesso entre psicólogos** (US-25: "conforme a política de acesso definida"). Todo psicólogo lê todos os atendimentos, ou só o autor (e um sucessor designado)? *Provisório:* todo usuário ativo com o papel `psicologo` lê tudo (leitura literal da RN08 e do §10).
- **P-6. Quando o psicólogo sai, quem herda o acesso ao histórico?** (US-27, SPIKE-06, `CONTEXTO_MDCA.md` §5.6 #6.) E se a MDCA ficar um período **sem nenhum** psicólogo ativo, alguém precisa conseguir ler, e quem? *Provisório:* pela P-2, qualquer psicólogo que entrar depois lê o histórico; sem psicólogo ativo, ninguém lê pelo sistema. **Ligada à camada B:** quem guarda a chave de cifra, e quem a recebe quando a equipe muda?
- **P-7. Brecha do admin.**
  - Como o `admin` concede papéis, ele pode conceder `psicologo` a si mesmo e ler o conteúdo. Para a "conta fantasma", a equipe já decidiu não ter controle técnico na v1 e aceitar a auditoria como mitigação, com a sugestão de notificar a lista institucional (`CONTEXTO_MDCA.md` §5.6 #9 e §15). Aqui o alvo é o sigilo profissional, então a pergunta volta: a MDCA aceita que a única proteção seja a auditoria imutável da concessão?
  - Ou quer algo a mais, por exemplo aviso automático à lista institucional sempre que alguém ganha o papel `psicologo`, ou concessão desse papel só com um segundo aprovador?
  - Pergunta derivada: uma pessoa da coordenação pode acumular o papel `psicologo`?
  - Qualquer mudança aqui altera a spec 001 e o `PERSONAS.md`, não esta. *Provisório:* união de papéis, como hoje.
- **P-14. Quem registra atendimento é só psicólogo?** O backlog fala em "Psicólogo(a) / Equipe Psicossocial", e o protótipo fala em "Técnico responsável pelo atendimento". Assistente social ou outro técnico registra atendimento? Se sim, com qual papel? Papel novo passa por `PERSONAS.md` antes. *Provisório:* só o papel `psicologo`.
- **P-15. Leitura do conteúdo pelo psicólogo também deve ficar registrada** (quem leu qual prontuário e quando)? Não está em nenhum material; a US-26 só exige registrar a **tentativa negada**. *Provisório:* só a tentativa negada é auditada.

**O que é o registro**
- **P-1. Atendimento com quem?** A US-25 diz "com crianças **e famílias**", mas o critério de aceite fala em "uma criança cadastrada". A elicitação fala que o psicólogo "conversou com aquele **candidato**" (`CONTEXTO_MDCA.md` §5.4), o que sugere atendimento a quem ainda está na **fila de espera**, sem cadastro. *Provisório:* só criança cadastrada (texto do critério da US-25); atendimento à família ou a candidato da fila não tem onde ser registrado.
- **P-3. A Ficha de Evolução da spec 008 é o mesmo registro da US-25?** O protótipo de Ficha de Evolução tem data, educando, "Registro de atendimento", "Encaminhamento" e técnico responsável, que é o mesmo conteúdo de um atendimento. Se for o mesmo, as duas specs precisam convergir para **um** armazenamento protegido. Se for diferente, a 008 reaproveita a classe de proteção desta spec (camadas A, B e C). Decisão conjunta das specs 007 e 008, com confirmação do cliente.
- **P-8. Quais campos, além de data e conteúdo, o registro tem, e cada um é metadado ou conteúdo?** O protótipo mostra `tipo` (Individual/Familiar), `status` (Agendado/Concluído), `projeto` e "Encaminhamento". Por exemplo, "encaminhado à assistente social" revela algo sobre o caso: é conteúdo? A coordenação precisa saber em qual **projeto** o atendimento ocorreu? Existe agenda de atendimentos (status "Agendado")? *Provisório:* só data e conteúdo; nada mais é criado.
- **P-9. Pode registrar um atendimento com data futura?** *Provisório:* não decidido. O plano não cria regra sem a resposta, e a rota aceita o que a validação genérica de data aceitar.
- **P-10. Pode registrar atendimento para criança desativada?** *Provisório:* não decidido; o histórico existente continua legível.

**Correção, impressão e exportação**
- **P-4. Como se corrige um registro com erro?** Edição do texto (com o histórico guardado?), adendo/retificação ligado ao original, ou nada? A spec 008 tem a mesma pergunta para fichas (pergunta 3 dela), e as duas deveriam ter a mesma resposta. *Provisório:* não há rota de edição do conteúdo.
- **P-5. Impressão e exportação do conteúdo.**
  - O psicólogo pode imprimir ou baixar o prontuário (PDF, por exemplo)?
  - A exportação completa da coordenação (US-35, "nunca ficar dependente da equipe") inclui o conteúdo? Pela RN08, a coordenação não pode vê-lo, mas então como o conteúdo sobrevive ao fim do semestre, se só existe dentro do sistema?
  - Existe uma exportação do conteúdo feita só por psicólogo?
  - *Provisório:* a exportação da coordenação leva só o metadado; não há impressão nem exportação do conteúdo.
- **P-16. Migração do papel (US-39):** os registros psicossociais em papel serão migrados? Se sim, quem digita, já que só o psicólogo pode ver o conteúdo? *Provisório:* fora desta spec.

**Para a equipe (técnica, não do cliente)**
- **P-17. Quais camadas entram (A, B, C)?** A camada B depende da P-6 (quem guarda a chave), mas a decisão técnica de cifrar é da equipe, e o contrato pede para tomá-la antes desta spec.
- **P-18. Backup:** o `pg_dump` diário (`docs/BACKUP.md`) deve incluir a tabela de conteúdo?
  - Sem ela, uma perda de banco perde o prontuário.
  - Com ela, e sem a camada B, os guardiões da chave do backup leem o conteúdo, o que a RN08 não permite.
  - Atenção: a 0005 dá `SELECT` por default a `pessoas_backup` em toda tabela nova. Sem um `REVOKE` explícito, esta pergunta já sai respondida "sim" sem ninguém decidir (ver "Dados").
