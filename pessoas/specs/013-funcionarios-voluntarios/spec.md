# 013 — Cadastro de Funcionários e Voluntários

> **RASCUNHO para aprovação.** Não abrir `plano.md` nem código antes de a equipe aprovar esta spec e responder a pergunta P-1 (papel de acesso), que bloqueia a implementação.

> Cobre o épico **EP-13 — Cadastro de Funcionários e Voluntários**, introduzido por `MDCA_Pessoas_Requisitos_Correcoes.docx` §3: US-43 (SCRUM-27), US-44 (SCRUM-31), US-45 (SCRUM-36) e US-47 (SCRUM-43), todas Must/MVP (18 pontos). US-46 (termo de adesão, Should/Fase 2) fica fora. O texto do Jira e o do documento de correções conferem, palavra por palavra (lidos em 2026-11-05).

## Problema

A administração da MDCA mantém o cadastro de pessoal em fichas de papel: Ficha de Ingresso de Educadores/Funcionários, Ficha de Admissão e Ficha de Cadastro para Trabalho Voluntário (Correções §3). Os documentos ficam em pastas físicas. Ninguém responde depressa "que documento falta deste funcionário?" nem "quais voluntários estão ativos e em que área?". A equipe fixa é pequena e o voluntariado é rotativo, inclusive remoto (`CONTEXTO_MDCA.md` §2 e §7), então entrada e saída de pessoal acontecem o tempo todo e precisam ser triviais.

**Funcionário e voluntário não são usuários do sistema.** O cadastro de RH é o registro funcional ou de voluntariado de uma pessoa da equipe. O `usuario` da spec 001 é uma credencial de acesso ao sistema, e é outra entidade (Correções §3: "sem se confundir com o controle de acesso ao sistema, já coberto pela US-02"; spec 001, "Fora de escopo"). A mesma pessoa pode ter os dois registros, ou só um deles. Por exemplo, um voluntário de redes sociais provavelmente nunca terá login (SPIKE-06).

### Relação com o que já existe ou está em PR (conferido em 2026-11-05)

- **`usuario` e a tela "Meu perfil" (PR #3, branch `feat/pessoas/009-rota-perfil-usuario`).** A rota `GET /usuarios/{id}` e a tela `/pessoas/:id` mostram o perfil de **usuário**: nome, e-mail, ativo, papéis e criado_em. O PR não traz nenhum campo novo. A docstring do PR fala em "perfil de um funcionário", mas o recurso é o `usuario` da spec 001, não o `funcionario` desta spec. Recomendação ao PR #3: chamar de "perfil do usuário", para os dois conceitos não se confundirem no código. Esta spec **não** alimenta essa tela nem altera essa rota. Mostrar ao próprio usuário os dados de RH dele é a pergunta P-12.
- **Criação de usuário e papéis (PR #17, `POST /usuarios`).** Já está coberto lá, e esta spec não repete nada disso. Também não acrescenta tabelas a `TABELAS_COM_DELETE` (`scripts/testa_privilegios.py` do PR #17), cujo comentário já lista funcionário e voluntário entre as entidades que nunca perdem linha.
- **Spec 010, equipe no ciclo** (rascunho no branch `docs/pessoas/emendas-004-005`). Ela modela `usuario ↔ ciclo`: **onde** alguém com login atua, e o que o `educador` enxerga. Exclui o EP-13 e pergunta (pergunta 3 da 010) se, quando o EP-13 existir, o vínculo migra para `funcionario_id`. A resposta desta spec é **não, por ora**. O histórico de cargo e projeto do funcionário (`funcionario_historico`, abaixo) é registro de RH e não concede nem delimita acesso. O vínculo da 010 continua em `usuario_id`. Se P-2 criar uma ligação `funcionario ↔ usuario`, a 010 continua igual: a ligação é feita uma vez, aqui, e não em cada vínculo de ciclo.
- **Arquivo em bucket privado (emenda à spec 004, PR #15).** O upload de documento, quando entrar, segue o mesmo padrão definido para a foto da criança (ver "Regras de negócio").

## Fora de escopo

- **US-46, termo de adesão do voluntário** (Lei nº 9.608/1998). É Should/Fase 2 e tem spec própria.
- **Upload e download do arquivo escaneado.** É decisão da equipe registrada em `CONTEXTO_MDCA.md` §14: o MVP registra só o **metadado** do documento (tipo, quem registrou, quando foi entregue). `arquivo_ref` nasce nulo no schema. O upload real (bucket R2 privado e URL assinada) entra na Fase 2/3, num único esforço de infraestrutura compartilhado com o consentimento (US-30). Por isso o critério de aceite de "download por usuários autorizados" da US-45 fica para depois.
- **Usuário, papel e login.** Isso é da spec 001. Esta spec não cria, não altera e não revoga `usuario` (ver P-2).
- **"Escala de uma atividade"** (critério de aceite da US-44). Nenhum outro material define o que é uma escala. Esta spec entrega só a **listagem filtrável** de voluntários por área de interesse e disponibilidade, e a montagem da escala vira a pergunta P-11.
- **Cadastro de dependentes.** A US-45 cita "comprovantes de dependentes" como tipo de documento, mas nenhum material pede registrar os dependentes em si. Isso seria dado de terceiros, possivelmente menores (P-9).
- **Qualquer campo financeiro**, como salário, centro de custo como entidade contábil ou folha de pagamento. Esse dado vive no schema `financeiro` (`CLAUDE.md` da raiz e de `pessoas/`). Ver P-5 sobre "centro de custo".

## Regras de negócio

- **RN13:** funcionário ou voluntário **nunca é excluído**, só desligado, com **data e motivo** registrados. A constituição §4 acrescenta que o registro pode ser reativado. Não existe rota de exclusão, e a role `pessoas_app` não tem `DELETE` nas tabelas desta spec. Os documentos (metadado) também não são excluídos (US-47: "seu histórico e documentos permanecem consultáveis").
- **RN09:** criar, alterar, desligar ou reativar funcionário ou voluntário, e registrar ou alterar documento, gera entrada em `log_auditoria` com usuário, ação, entidade, identificador e momento. Para documentos, a auditoria guarda **só metadado** (tipo, datas, quem registrou) e nunca o conteúdo nem a referência ao arquivo. Para os identificadores civis do funcionário, ver o comportamento provisório da P-7.
- **RN14:** `log_auditoria` é imutável, e esta spec não muda isso.
- **Minimização** (constituição §1): o schema só tem os campos que o backlog ou o cliente declararam (seção "Dados"). Campo que não tem uso declarado não entra, mesmo que pareça óbvio numa ficha de RH.
- **Bucket nunca público** (constituição §1 e §7): quando o upload entrar, o arquivo vai para bucket privado, com URL assinada de curta duração, e só para usuário autenticado e autorizado (US-45, terceiro critério de aceite, "mesma regra já aplicada aos documentos de consentimento (US-30)"). O padrão é o da emenda de foto da criança à spec 004 (PR #15, "Emenda proposta (2026-11-05)"):
  - chave opaca no bucket (ex.: `pessoal/{id}/{uuid}.{ext}`, sem nome nem CPF no caminho);
  - no banco, `arquivo_ref` guarda só essa chave, nunca uma URL;
  - o tipo é validado pelo conteúdo, não pela extensão, e o tamanho é limitado;
  - entrega só por URL assinada de curta duração;
  - a auditoria registra "arquivo anexado/trocado", sem chave nem nome de arquivo.

  A emenda reencoda a imagem para remover EXIF/GPS. Para documento escaneado em imagem, vale o mesmo. PDF não é imagem e não tem um reencode equivalente: o tratamento de PDF fica para o esforço de upload compartilhado (§14), não para esta spec.
- **Nenhum dado pessoal em log de aplicação** (constituição §1): nome, CPF, RG, PIS, CTPS e endereço nunca aparecem em stdout, mensagem de exceção ou log de request/response, nem quando a validação falha. A mensagem de erro de CPF inválido diz "CPF inválido", nunca o CPF.
  - **Violação de unicidade é o caminho de vazamento mais provável.** O erro de unique violation do Postgres traz no DETAIL `Key (cpf)=(…) already exists`. `hide_parameters=True` não esconde isso, porque o valor vem na mensagem do servidor e não nos parâmetros. Se a `IntegrityError` subir até o handler genérico, o CPF vai para o stdout.
  - Toda restrição única desta spec é capturada na rota e vira **409 sem o valor**: o CPF duplicado vira "CPF já cadastrado", e o mesmo vale para o índice de histórico vigente único. Isso fica registrado aqui para o `plano.md`.

## Comportamento esperado

**Cadastro de funcionário (US-43)**
- Dado um usuário autorizado (P-1), quando ele preenche nome, CPF, cargo e data de admissão e salva, então o funcionário é criado com situação **ativa**.
- Dado um cadastro sem algum desses quatro campos, quando o usuário tenta salvar, então o sistema recusa e indica o campo que falta. Os demais campos da seção "Dados" são opcionais.
- Dado um CPF que não passa na verificação dos dígitos, quando o usuário salva, então o sistema recusa.
- Dado um CPF já cadastrado para outro funcionário, quando o usuário salva, então o sistema responde 409 "CPF já cadastrado", sem repetir o CPF na resposta nem no log. Comportamento provisório, ver P-4.
- Dado um funcionário, quando o cargo ou o projeto vinculado muda, então o registro de histórico vigente é **encerrado** com data de fim e um novo começa. Nada é sobrescrito.
- Dado um funcionário, quando o cadastro é consultado, então mostra o **histórico de cargos e de projetos vinculados** ao longo do tempo (US-43, segundo critério de aceite).

**Cadastro de voluntário (US-44)**
- Dado um usuário autorizado, quando ele preenche nome e contato e salva, então o voluntário é criado com situação **ativa**.
- Dado um voluntário, quando o usuário informa disponibilidade, então ela é um dos três valores declarados: `semanal`, `quinzenal` ou `mensal`.
- Dado o quadro de voluntários, quando a listagem é filtrada por área de interesse e/ou disponibilidade, então mostra só os voluntários ativos que atendem ao filtro (US-44, segundo critério de aceite, sem a montagem da escala).

**Documentos e pendências (US-45, só metadado no MVP)**
- Dado um funcionário ou voluntário cadastrado, quando o usuário registra que um documento foi entregue, informando o tipo e a data de entrega, então o registro fica consultável no cadastro da pessoa, com quem registrou e quando.
- Dado um documento registrado com erro (tipo errado, data errada ou pessoa errada), quando o usuário o corrige, então o registro é **alterado**, nunca excluído, e a alteração vai para a auditoria com o valor anterior e o novo desses metadados. Comportamento provisório: a correção de pessoa errada é feita trocando a referência. Não existe um estado "anulado" enquanto o cliente não pedir um.
- Dado a lista de documentos **obrigatórios por tipo de vínculo** (funcionário ou voluntário), quando comparada com os documentos já registrados, então o sistema mostra as pendências no cadastro da pessoa e num relatório consolidado de pendências de todo o pessoal ativo.
- Enquanto a MDCA não informar quais documentos são obrigatórios para cada vínculo (P-8), nenhum tipo é marcado como obrigatório e o relatório de pendências sai vazio. Isso é intencional: o sistema não acusa falta de um documento que o cliente não disse ser exigido.

**Desligamento e reativação (US-47)**
- Dado um funcionário ou voluntário ativo, quando o usuário registra o desligamento com data e motivo, então ele passa a **desligado** e sai das listagens de equipe ativa e do relatório de pendências. Cadastro, histórico de cargo/projeto e documentos continuam consultáveis.
- Dado um desligamento sem data ou sem motivo, quando o usuário tenta salvar, então o sistema recusa.
- Dado um funcionário com data de desligamento anterior à data de admissão, quando o usuário salva, então o sistema recusa.
- Para o voluntário não existe data de início declarada (P-13), e a data de desligamento **não** é comparada com `criado_em`. A data do fato é diferente da data do registro (RN07), e o lançamento retroativo de um voluntário que saiu antes de ser cadastrado no sistema é normal.
- Dado qualquer funcionário ou voluntário, quando alguém tenta excluí-lo, então não existe operação de exclusão: nem rota, nem `DELETE` no banco.
- Dado um funcionário ou voluntário desligado, quando o usuário o reativa, então ele volta a **ativo** (constituição §4). Comportamento provisório (P-3):
  - `desligado_em` e `motivo_desligamento` voltam a nulo;
  - o desligamento anterior não se perde, porque a auditoria da reativação guarda o valor anterior desses dois campos;
  - por isso, data e motivo do desligamento **nunca** estão entre os campos mascarados da P-7.
- Desligar um funcionário ou voluntário **não** mexe no `usuario` dele, se houver um. Comportamento provisório, ver P-2.

## Permissões

O papel que opera o RH ainda não existe. `docs/PERSONAS.md` registra que a persona Administrativo/RH ("Fernanda") não tem `papel.codigo`, e que a decisão (reaproveitar `admin`/`coordenacao` ou criar um papel novo) é **da equipe, não do cliente**, e bloqueia esta spec (P-1). A constituição §10 proíbe criar o papel aqui: se a decisão for por um papel novo, ele entra primeiro em `docs/PERSONAS.md` e esta tabela é refeita.

**Comportamento provisório (o mais restritivo possível com a lista fechada atual):**

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Funcionário: cadastro, histórico de cargo/projeto, desligamento/reativação | CRUD (sem excluir) | — | — | — |
| Voluntário: cadastro, desligamento/reativação | CRUD (sem excluir) | — | — | — |
| Voluntário: listagem filtrada (nome, contato, área de interesse, disponibilidade, situação) | leitura | leitura | — | — |
| Documentos (metadado) e relatório de pendências | CRUD (sem excluir) | — | — | — |
| Auditoria destas entidades | leitura | leitura | — | — |

- `admin` é o provisório porque a persona Administrador já cuida de "cadastros estruturantes" (backlog §2), e porque entregar CPF, PIS e CTPS a mais papéis é o tipo de decisão que a minimização manda não tomar por padrão.
- `coordenacao` lê a listagem de voluntários porque a US-44 diz literalmente que "a coordenação monta a escala" filtrando por área e disponibilidade. Essa leitura se limita aos campos da linha acima e não inclui documentos nem dados civis.
- `educador` e `psicologo` não têm uso declarado para dado de RH.
- A linha "Auditoria" reproduz `CONTEXTO_MDCA.md` §10 (admin e coordenação leem a auditoria). Isso significa que `coordenacao` enxerga, pela auditoria, alterações em cadastro de funcionário que não consegue ler pela tela, e esse é mais um motivo para o comportamento provisório da P-7.
- Autorização sempre verificada no backend (constituição §1).
- **Vocabulário `tipo_documento`:** nenhum papel o altera pela aplicação. Criar um tipo novo ou marcar um tipo como obrigatório só acontece por **migration de dados revisada por PR**, até a P-8 ser respondida. A obrigatoriedade é regra do cliente, não configuração de tela. Se depois a MDCA quiser manter a lista sozinha, essa vira uma decisão nova, com linha nesta tabela.
- **Nenhuma entidade desta spec é confidencial no sentido da RN08**, então nenhuma entra em `ENTIDADES_CONFIDENCIAIS` (`app/services/auditoria.py`, PR #17). O mascaramento da P-7 é outra coisa: ele esconde valores de quatro campos, não o registro inteiro.

## Dados

Só os campos que o backlog declarou, cada um com a fonte. **Esta seção não é DDL.** Tipos, restrições e GRANTs por coluna vão para o `plano.md` depois da aprovação. Tudo que a ficha de papel da MDCA possa ter e o backlog não citou fica de fora até o cliente pedir (P-10).

**`funcionario`.** Fonte de todos os campos: US-43 (SCRUM-27).

| Campo | Obrigatório | Fonte / observação |
|---|---|---|
| `nome` | sim | US-43, campos obrigatórios. |
| `cpf` | sim | US-43, campos obrigatórios. Dígitos verificados. Único entre funcionários, provisório (P-4). |
| `endereco` | não | US-43. Texto livre, sem estrutura até o cliente pedir (P-10). |
| `contatos` | não | US-43. A forma (telefone, e-mail, um ou vários) não foi declarada (P-10). |
| `filiacao` | não | US-43. Texto livre: o backlog não diz se são dois campos (mãe/pai) ou um (P-10). |
| `data_nascimento` | não | US-43. |
| `estado_civil` | não | US-43. Valores não declarados, texto livre provisório (P-10). |
| `rg` | não | US-43. |
| `pis` | não | US-43. |
| `ctps` | não | US-43. |
| `escolaridade` | não | US-43 ("dados de formação"). Texto livre provisório (P-10). |
| `carga_horaria` | não | US-43. Unidade não declarada; provisório: horas semanais (P-6). |
| `data_admissao` | sim | US-43, campos obrigatórios. |
| `ativo`, `desligado_em`, `motivo_desligamento` | — | US-47 e RN13. `desligado_em` e `motivo_desligamento` são obrigatórios ao desligar. |
| `criado_em`, `atualizado_em` | — | Convenção (constituição §8). |

**`funcionario_historico`.** Histórico de cargo e projeto. Fonte: US-43, segundo critério de aceite ("histórico de cargos e projetos/centros de custo vinculados ao longo do tempo").

| Campo | Obrigatório | Fonte / observação |
|---|---|---|
| `funcionario_id` | sim | — |
| `cargo` | sim | US-43, campo obrigatório. Texto livre provisório (P-10). |
| `projeto_id` | não | US-43, "projeto/centro de custo vinculado". FK para `pessoas.projeto` (spec 002). Provisório: só projeto, sem centro de custo (P-5). |
| `inicio`, `fim` | `inicio` sim | O primeiro registro começa na `data_admissao`. `fim` nulo marca o registro vigente: no máximo um por funcionário (índice único parcial, ver 409 em "Regras de negócio"). |

`cargo` e o projeto vigentes são lidos do registro aberto, não duplicados em `funcionario`. O nome evita "vínculo" de propósito: `vinculo_equipe` (spec 010) é outra coisa (usuário ↔ ciclo, escopo de acesso).

**`voluntario`.** Fonte: US-44 (SCRUM-31).

| Campo | Obrigatório | Fonte / observação |
|---|---|---|
| `nome` | sim | US-44, dados obrigatórios. |
| `contato` | sim | US-44, dados obrigatórios. Forma não declarada (P-10). |
| `escolaridade` | não | US-44. |
| `experiencia` | não | US-44. Texto livre. |
| `area_interesse` | não | US-44. Texto livre provisório: a lista não foi declarada (P-10). `CONTEXTO_MDCA.md` §2 cita design, gestão de projetos, redes sociais e captação como exemplos da organização, não como lista fechada. |
| `disponibilidade` | não | US-44: `semanal`, `quinzenal` ou `mensal`. É o único vocabulário fechado declarado pelo cliente nesta spec. |
| `ativo`, `desligado_em`, `motivo_desligamento` | — | US-47 e RN13. |
| `criado_em`, `atualizado_em` | — | Convenção. |

A US-44 diz "dados pessoais" sem enumerá-los. Esta spec **não** copia para o voluntário os campos civis do funcionário (CPF, RG, endereço etc.) por analogia (P-10).

**`documento_pessoal`.** Metadado de documento entregue. Fonte: US-45 (SCRUM-36) e a decisão de `CONTEXTO_MDCA.md` §14.

| Campo | Obrigatório | Fonte / observação |
|---|---|---|
| pessoa (funcionário **ou** voluntário) | sim | US-45 ("por funcionário ou voluntário"). Exatamente uma das duas referências preenchida. |
| `tipo` | sim | US-45 (ver `tipo_documento` abaixo). |
| `entregue_em` | sim | §14: "quem entregou, quando". |
| `registrado_por` | sim | Usuário que registrou. A auditoria também registra isso. |
| `arquivo_ref` | não | §14: nulo desde já, preenchido quando o upload existir. Nunca uma URL pública. |
| `criado_em`, `atualizado_em` | — | Convenção. |

**`tipo_documento`.** Vocabulário. Valores iniciais: os cinco citados na US-45, que são `rg`, `cpf`, `ctps`, `atestado_saude_ocupacional` e `comprovante_dependentes`. Cada tipo tem uma marcação de obrigatório para funcionário e outra para voluntário, **todas falsas** até a resposta da P-8. A lista é extensível sem migration de **schema**: um tipo novo entra por migration de **dados**, ver "Permissões".

## Critérios de aceite

- [ ] Funcionário só é criado com nome, CPF válido, cargo e data de admissão, e nasce ativo.
- [ ] Voluntário só é criado com nome e contato, e nasce ativo.
- [ ] `disponibilidade` só aceita `semanal`, `quinzenal` ou `mensal`.
- [ ] Mudar cargo ou projeto encerra o registro de histórico vigente e abre outro. A consulta mostra todo o histórico, e nunca há dois registros abertos para o mesmo funcionário.
- [ ] A listagem de voluntários filtra por área de interesse e disponibilidade, e só mostra ativos.
- [ ] Registrar documento grava tipo, data de entrega e quem registrou, com `arquivo_ref` nulo.
- [ ] O relatório de pendências compara obrigatórios × registrados por vínculo e, com a configuração inicial (nenhum obrigatório), sai vazio.
- [ ] Desligar exige data e motivo, recusa (só para funcionário) data anterior à admissão, aceita desligamento retroativo de voluntário, tira a pessoa das listagens ativas e das pendências, e mantém cadastro, histórico e documentos consultáveis.
- [ ] Reativar volta a pessoa para ativa, zera data e motivo do desligamento, e a auditoria da reativação guarda os valores anteriores desses dois campos, sem máscara.
- [ ] Corrigir um documento registrado errado (tipo, data ou pessoa) é alteração auditada, nunca exclusão.
- [ ] Não existe rota de exclusão, e a role `pessoas_app` não tem `DELETE` em nenhuma tabela desta spec.
- [ ] Criar, alterar, desligar e reativar funcionário/voluntário, e registrar ou alterar documento, geram entrada em `log_auditoria`. A de documento tem só metadado.
- [ ] Permissões conforme a tabela, verificadas no backend: `educador` e `psicologo` recebem 403 em todas as rotas, e `coordenacao` recebe 403 em funcionário e documentos.
- [ ] Nenhum teste nem seed usa dado real. CPF, PIS e nomes de teste são fictícios e gerados.
- [ ] Nenhuma mensagem de erro ou log de aplicação contém nome, CPF, RG, PIS, CTPS ou endereço. O teste cobre explicitamente o caminho de **CPF duplicado** (`IntegrityError` capturada, 409 sem o valor) e o de segundo registro de histórico aberto.

## Perguntas em aberto

Treze perguntas. **P-1 bloqueia a implementação.** As demais têm comportamento provisório conservador e não bloqueiam, exceto onde dito.

**Da equipe**

1. **P-1. Qual papel opera o EP-13?** Reaproveitar `admin`, reaproveitar `coordenacao` ou criar um papel novo (ex.: `rh`)? `docs/PERSONAS.md` diz que é decisão da equipe e que bloqueia esta spec. O roadmap (`CONTEXTO_MDCA.md` §14) põe essa **decisão** na Fase 2 e o **cadastro** de funcionários/voluntários na Fase 3. *Provisório:* só `admin` escreve, e `coordenacao` lê a listagem de voluntários. Se a decisão for por um papel novo, `docs/PERSONAS.md` muda **antes** e esta seção de Permissões é refeita. **Bloqueia:** sem essa resposta, não sai `plano.md`.
2. **P-2. Desligar um funcionário/voluntário deve revogar o `usuario` dele, se houver?** O material não liga os dois registros: a correção ao backlog só diz que não devem se confundir. Não existe FK entre `funcionario`/`voluntario` e `usuario`. *Provisório:* nenhum vínculo, e o desligamento não toca o acesso. A revogação continua sendo um ato separado (US-04, que exige que ela seja imediata). Isso deixa aberto o risco de alguém ser desligado no RH e continuar com login, e é o ponto mais importante a decidir junto com P-1. Precedente: em `CONTEXTO_MDCA.md` §5.6 #9 a equipe já aceitou, para outro caso de acesso indevido (conta fantasma), a trilha de auditoria (RN09/RN14) como mitigação na v1 sem controle técnico adicional. A mesma lógica sustenta o provisório aqui, com a ressalva de que o login esquecido de um ex-funcionário é um risco mais provável que a conta fantasma. Se a resposta for "sim", entra uma FK opcional e a revogação passa a fazer parte do desligamento.

**Do cliente (MDCA)**

3. **P-3. Readmissão é reativação do mesmo cadastro ou um cadastro novo?** A constituição §4 permite reativar, mas não diz se um funcionário que volta anos depois tem uma nova data de admissão. *Provisório:* reativação do mesmo registro, com o histórico de desligamentos na auditoria. Se a MDCA precisar listar períodos de trabalho ("trabalhou de 2024 a 2025 e voltou em 2027") fora da auditoria, entra uma tabela de períodos.
4. **P-4. O mesmo CPF pode aparecer em dois funcionários?** *Provisório:* não. A unicidade é imposta no banco, coerente com a P-3 (quem volta é reativado, não recadastrado). É mais barato remover uma restrição depois do que limpar duplicatas.
5. **P-5. O que é o "centro de custo" da US-43?** Se for só o projeto, o `projeto_id` já resolve. Se for um conceito contábil, ele pertence ao módulo `financeiro` e precisa de conversa com aquele time, porque `pessoas` não modela campo financeiro. *Provisório:* só `projeto_id`.
6. **P-6. Em que unidade é a carga horária?** *Provisório:* horas semanais, inteiro.
7. **P-7. Os identificadores civis (CPF, RG, PIS, CTPS) entram com valor na auditoria?** RN09 permite valor anterior/novo para entidade não confidencial, mas `coordenacao` lê a auditoria e, pelo provisório da P-1, não lê o cadastro de funcionário. *Provisório:* a auditoria registra **que** o campo mudou, sem os valores, para esses quatro campos. Os demais campos seguem a RN09 normal, inclusive data e motivo do desligamento, que nunca são mascarados (ver reativação). A decisão envolve a equipe também, porque mexe na RN09. Nota para o `plano.md`: o mecanismo `CAMPOS_NUNCA_LOGADOS` do PR #17 **remove** a chave e compara por fragmento de nome. Ele não serve para "registrar que mudou", e o fragmento `rg` pegaria também `cargo`. O mascaramento precisa de uma lista de nomes exatos.
8. **P-8. Quais documentos são obrigatórios para funcionário e quais para voluntário?** A US-45 fala em "lista de documentos obrigatórios definida por tipo de vínculo", mas não a define. Atestado de saúde ocupacional para voluntário, por exemplo, não pode ser suposto. *Provisório:* nenhum obrigatório, e o relatório de pendências fica vazio. A funcionalidade só entrega valor depois desta resposta.
9. **P-9. "Comprovantes de dependentes" implica cadastrar os dependentes?** *Provisório:* não. Só se registra que o comprovante foi entregue, sem nome nem dado do dependente.
10. **P-10. Quais campos a ficha de papel tem de fato, e em que forma?** Isso inclui:
    - os "dados pessoais" do voluntário, que a US-44 não enumera;
    - a forma de endereço e contatos;
    - filiação como um campo ou dois;
    - a lista de estados civis, de escolaridade, de cargos e de áreas de interesse.

    *Provisório:* só os campos listados na seção "Dados", como texto livre onde não houver vocabulário declarado. Seria útil pedir à MDCA as três fichas citadas na correção (versão em branco, sem dado real) para alinhar.
11. **P-11. O que é "montar a escala de uma atividade" (US-44)?** Nenhum outro material define uma escala de voluntários. *Provisório:* esta spec entrega só a listagem filtrável, e a escala, se existir, vira uma história nova.
12. **P-12. A tela "Meu perfil" (`/pessoas/:id`, PR #3) deve mostrar ao funcionário os próprios dados de RH?** Hoje ela mostra só o `usuario`. Mostrar o RH dela exigiria a ligação `funcionario ↔ usuario` da P-2. *Provisório:* não mostra. A tela continua só de usuário, e o direito do titular de consultar os próprios dados (LGPD art. 18) é atendido pela administração, fora da tela. É decisão da equipe, que depende da P-2.
13. **P-13. O voluntário tem uma data de início de atividade?** A US-44 não declara essa data, e a US-47 fala em "encerramento da atividade", que pressupõe um começo. *Provisório:* sem campo de data de início, e por isso sem validação de data no desligamento de voluntário (ver "Desligamento"). Se o cliente declarar a data, entra o campo e a mesma validação do funcionário.

**Já registradas em outro lugar, que afetam esta spec**

- **Retenção:** `CONTEXTO_MDCA.md` §5.6 #3 (SPIKE-02) não diz se os 20 anos valem para todo o cadastro, e o cadastro de pessoal é um caso que nem foi perguntado. A obrigação trabalhista de guarda de documentos de ex-funcionário também não foi levantada. §5.6 #10 trata do que acontece depois do prazo. Nada disso é decidido aqui. Até lá, vale a regra geral: o registro não é excluído.
- **SPIKE-06 (SCRUM-20):** ainda sem resposta. Diz se o voluntário remoto é "equipe interna para fins de acesso" e quantas pessoas ocupam cada função. Afeta a P-1 e a P-2, e não afeta o cadastro de RH em si, que existe com ou sem login.
- **§5.6 #6 (quem herda o acesso de um psicólogo que sai):** não é resolvido pelo desligamento desta spec. Fica registrado porque o desligamento de RH de um psicólogo é justamente o momento em que essa pergunta aparece na prática.
- **Transferência internacional (LGPD art. 33):** CPF, PIS e CTPS de funcionários passam a ficar na mesma hospedagem dos demais dados, e o risco já está em `CONTEXTO_MDCA.md` §15. Esta spec aumenta o volume de dado de identificação civil sujeito a esse risco, sem mudá-lo de natureza.
