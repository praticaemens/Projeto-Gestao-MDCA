# 004 — Cadastro de Crianças, Famílias e Responsáveis Legais

> **Status: rascunho, aguardando revisão do time** (escrito em 2026-10-29). **Implementado na branch `feat/pessoas/004-criancas-familias`** com as decisões provisórias abaixo; o PR espera a aprovação (constituição §2). Se a revisão mudar algo, muda a spec e o código acompanha. Cobre o épico **EP-04** do backlog (`MDCA_Pessoas_Requisitos (1).docx`): US-12, US-13 e US-15. A numeração segue o épico (`docs/PADROES_TECNICOS.md` §0) — por isso 004, e não 003, que é a fila de espera (EP-03). Pela constituição §2, **nenhum código desta spec entra antes da aprovação**.

## Problema

A MDCA mantém hoje o registro das crianças atendidas em planilhas e papel (US-13), sem um lugar único que diga quem é a criança, de que família ela é e quem responde por ela. Duas descobertas da elicitação moldam esta spec (`CONTEXTO_MDCA.md` §5.2):

- crianças **param de frequentar e voltam depois de muito tempo** — por isso o cadastro é desativado, nunca excluído;
- **irmãos** são atendidos, às vezes em projetos diferentes — por isso a família é uma entidade própria, e o contato do responsável muda num lugar só para todos os filhos (US-12).

Esta spec é o pré-requisito de quase todo o resto do domínio: fila de espera (promoção para cadastro, US-11), matrículas (US-16), presenças e psicossocial penduram na `crianca`.

## Fora de escopo

- **Fila de espera** (US-09 a US-11) — spec 003. A criança só é cadastrada aqui quando a vaga está garantida (RN02); a promoção fila → cadastro é operação da spec 003.
- **Matrículas** (US-16 a US-19) — spec 005. O critério da US-13 "mostra as matrículas atuais e passadas" só fica completo quando ela existir; até lá a consulta da criança não tem essa seção.
- **Campos variáveis por projeto** (US-14) — release Fase 2 do backlog, spec própria.
- **Consentimento do responsável** (US-30 a US-32) — épico EP-09, spec própria. Esta spec não cria `consentimento`.
- **Upload de documento** — fora do MVP (`CONTEXTO_MDCA.md` §14).
- **Exportação** (US-35) — spec do EP-10, sempre pelo backend e auditada.

## Regras de negócio

- **RN01**: criança **nunca é excluída**. É desativada, com data e motivo, e pode ser reativada.
- **Constituição §4**, que estende a RN01 a "qualquer entidade futura com o mesmo padrão": **família e responsável também nunca são excluídos**. Responsável que deixa de responder pela criança é desativado.
- **RN07**: a data da desativação é a **data do fato** (informada por quem registra), distinta do momento do registro (`criado_em`/`log_auditoria.ocorrido_em`). Registro retroativo é normal.
- **RN09**: criar, alterar, desativar e reativar qualquer uma das três entidades gera `log_auditoria` com valor anterior e novo. É a exceção controlada da constituição §1: dado pessoal pode ir para `detalhes_json`, nunca para log de aplicação.
- **Minimização (constituição §1)**: só entra campo com uso declarado pelas histórias. Campos de ficha (CPF, NIS, escola, sexo, observações livres) **não** entram sem a MDCA declarar o uso — ver Perguntas em aberto.

## Comportamento esperado

**Família e responsáveis (US-12)**
- Dado um `admin` ou `coordenacao`, quando cadastra uma família com nome de referência e endereço, então ela passa a existir e pode receber responsáveis e crianças.
- Dado uma família, quando cadastra um responsável, então informa nome, parentesco e **pelo menos uma** forma de contato (telefone ou e-mail).
- Dado mais de uma criança na mesma família, então todas compartilham os mesmos responsáveis e o mesmo endereço — porque estão **na família**, não copiados em cada criança.
- Dado uma alteração no contato de um responsável, quando salva, então passa a valer para todas as crianças daquela família (consequência do item anterior).
- Dado um responsável que deixou de responder pela criança, quando a coordenação o desativa, então ele sai da lista de responsáveis ativos da família, e o registro e a auditoria continuam.

**Criança (US-13)**
- Dado uma criança com vaga garantida, quando a coordenação registra nome, data de nascimento e família, então o cadastro nasce **ativo**.
- Dado já existir criança com o mesmo nome (sem diferença de maiúsculas, acento ou espaço sobrando) e a mesma data de nascimento, quando a coordenação tenta cadastrar outra, então o sistema **avisa da possível duplicidade antes de salvar** e mostra o cadastro existente. O aviso não é bloqueio: a coordenação pode confirmar e salvar mesmo assim (gêmeos com nomes parecidos, homônimos).
- Dado um cadastro salvo, quando consultado, então mostra os dados da criança e da família com os responsáveis ativos. (As matrículas entram com a spec 005.)

**Desativação e reativação (US-15)**
- Dado uma criança que deixou de frequentar, quando a coordenação a desativa, então informa **data e motivo**, e ela deixa de aparecer nas listagens de ativos.
- Dado uma criança desativada, quando volta, então a coordenação a reativa e todo o histórico anterior continua (auditoria agora; matrículas e frequência quando existirem).
- Dado qualquer cadastro de criança, família ou responsável, quando alguém tenta excluí-lo, então não existe rota para isso, e a role do banco também não tem `DELETE`.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Família e responsáveis | CRUD (sem excluir) | CRUD (sem excluir) | — (ver nota) | leitura |
| Criança | CRUD (sem excluir) | CRUD (sem excluir) | — (ver nota) | leitura |

Reproduz `CONTEXTO_MDCA.md` §10, **com uma restrição a mais para `educador`, e ela é deliberada**: o §10 dá leitura ao educador, mas a US-02 e o critério de aceite da spec 001 dizem que ele vê **apenas** as crianças dos ciclos aos quais está vinculado — e o vínculo educador ↔ ciclo ainda não existe em nenhuma spec. Sem esse vínculo, "leitura" seria leitura de **todas** as crianças. Até a spec que criar o vínculo, o `educador` recebe **403** nestas rotas — a opção mais restritiva, que não expõe dado de criança por falta de modelagem. Isso é pergunta em aberto #1, não decisão final.

Toda verificação é no backend. Esconder o menu no frontend não é controle de acesso.

## Dados

DDL completo em `plano.md`. Superfície:

```
familia      (id, nome_referencia, endereco, criado_em, atualizado_em)

responsavel  (id, familia_id, nome, parentesco, telefone, email,
              ativo, desativado_em, motivo_desativacao,
              criado_em, atualizado_em)

crianca      (id, familia_id, nome, data_nascimento,
              ativo, desativado_em, motivo_desativacao,
              criado_em, atualizado_em)
```

Diferenças em relação ao modelo de partida do `CONTEXTO_MDCA.md` §9.2, todas por minimização ou por regra já existente:

- `familia.observacoes` **não entra**: texto livre sobre família vulnerável, sem uso declarado, retido por 20 anos. Pergunta em aberto #4.
- `responsavel.documento` **não entra**: nenhuma das três histórias usa. Se o termo de consentimento (spec do EP-09) exigir, entra lá, com o uso declarado.
- `responsavel` ganha `ativo`/`desativado_em`/`motivo_desativacao`: constituição §4 — pessoa não é excluída.
- `atualizado_em` nas três: padrão do projeto (trigger da migration 0004).

**Nada desta superfície vai para o módulo financeiro.** O contrato (`CONTRATO-PROJETO-CICLO.md`) só expõe `projeto` e `ciclo`; a role do financeiro não recebe `GRANT` nenhum aqui.

## Critérios de aceite

- [ ] `admin` e `coordenacao` criam e editam família, responsável e criança; `psicologo` só lê; `educador` recebe 403 em todas as rotas desta spec.
- [ ] Responsável sem telefone **e** sem e-mail é recusado (422), na API e no banco.
- [ ] Duas crianças da mesma família enxergam os mesmos responsáveis e o mesmo endereço; alterar o contato de um responsável muda para as duas.
- [ ] Cadastro com mesmo nome normalizado e mesma data de nascimento de criança existente responde **409 `possivel_duplicidade`** com o id do cadastro existente, e é aceito quando reenviado com `confirmarDuplicidade: true`.
- [ ] Criança nasce ativa. Desativar exige data e motivo (422 sem eles); a criança some da listagem de ativos; reativar devolve à listagem e mantém a auditoria anterior.
- [ ] Data de desativação no futuro é recusada (422).
- [ ] Não existe rota de exclusão para as três entidades (405), e a role `pessoas_app` **não tem `DELETE`** nelas — conferido pelo teste de catálogo com allowlist de `scripts/testa_privilegios.py` (PADROES §1).
- [ ] Toda escrita gera `log_auditoria` na mesma transação, com antes/depois dos campos alterados.
- [ ] A role do financeiro não lê nenhuma das três tabelas.
- [ ] `pessoas` continua fora de *Exposed schemas* da Data API do Supabase, e `anon`/`authenticated` sem privilégio no schema (DoD de tabela com dado pessoal, PADROES §1).
- [ ] O seed (`seeds/dados.py`) ganha famílias, responsáveis e crianças **fictícios**, incluindo irmãos, uma criança desativada e um par de possíveis duplicados (US-40).

## Perguntas em aberto

As de número 1 a 3 mudam permissão ou schema e precisam de resposta antes de a spec virar definitiva.

1. **O que o `educador` vê de uma criança, e de quais crianças?** O §10 diz leitura; a US-02 diz "só as dos seus ciclos, sem o cadastro completo das famílias". Depende do vínculo educador ↔ ciclo, que não está modelado. Até lá: 403.
2. **Endereço é obrigatório? Em texto livre ou estruturado (rua, número, bairro, CEP)?** Esta spec propõe texto livre e opcional, o mínimo que atende a US-12. Bairro estruturado só se algum relatório da MDCA precisar agrupar por região.
3. **`parentesco` é lista fechada (mãe, pai, avó, tio, responsável judicial…) ou texto livre?** Texto livre até a MDCA responder, para não travar o cadastro com uma lista inventada.
4. **Que outros dados da ficha de cadastro da MDCA são usados de fato?** (CPF/NIS, escola e série, sexo, observações.) Nenhum entra sem uso declarado — é exatamente a minimização da constituição. Pedir à coordenação a ficha atual e, para cada campo, para que ele serve. Os que forem específicos de um projeto vão para a US-14 (Fase 2).
5. **Família pode ser desativada?** As histórias não dizem. Hoje: família nunca é excluída, mas também não tem estado ativo/inativo.
6. **Uma criança pode trocar de família** (guarda transferida, acolhimento)? Esta spec permite editar `familia_id`, com auditoria. Se a MDCA precisar do histórico de guarda como dado próprio, é outra modelagem.
7. **Transferência internacional (LGPD art. 33, `CONTEXTO_MDCA.md` §15)**: esta é a primeira tabela com dado de criança. Com dados fictícios, o desenvolvimento segue; **antes de qualquer dado real**, a justificativa precisa estar registrada.

## Emenda proposta (2026-11-05) — foto e página de perfil

> Vem do protótipo de telas e das notas de pendências. **Proposta para revisão do time**, não decisão. Nada disto altera o que já está implementado.

**Foto da criança.** A administração (`admin`/`coordenacao`) pode enviar e remover uma foto; a criança não tem login e não escolhe. É dado pessoal de menor (LGPD art. 14), então:
- armazenamento **privado** (R2), chave opaca `criancas/{id}/{uuid}.{ext}`; no banco só `crianca.foto_chave` (nullable), nunca URL;
- backend valida o tipo **pelo conteúdo**, o tamanho e reencoda a imagem (remove EXIF/GPS); entrega só por URL assinada de curta duração;
- auditoria registra "foto trocada/removida", sem chave nem nome de arquivo;
- remover a foto é **remoção do arquivo no bucket, não do registro**: `foto_chave` volta a `null`, a auditoria registra a ação e o cadastro da criança segue intacto (RN01). Não abre precedente de exclusão de pessoa.
- **Quem vê a foto:** só quem já pode ver a criança. O que o `educador` vê depende da pergunta 1 desta spec; até lá ele não vê a foto (403 junto com o cadastro).

**Página de perfil** (`/criancas/:id`): foto, dados, família e responsáveis ativos, matrículas (spec 005) e fichas (spec 008). É só leitura agregada; não cria dado novo.

**Perguntas novas:** (0) o **psicólogo é transversal** a todos os ciclos? Se for, ele lê todas as crianças e a tabela de permissões desta spec muda (ver pergunta equivalente na spec 010); (a) gravar foto exige consentimento de uso de imagem separado (RN10, EP-09)? (b) tamanho/formatos máximos e retenção da foto após desativação.

**Sobre a pergunta 4 desta spec (campos da ficha):** o protótipo traz a ficha "Cadastro de Educandos" com escola, CPF/NIS, situação socioeconômica e motivo de ingresso. Esses campos **não** entram em `crianca` por esta emenda. A spec 008 trata a ficha como complemento preenchido depois do cadastro; só o que a MDCA declarar de uso migra para cá.
