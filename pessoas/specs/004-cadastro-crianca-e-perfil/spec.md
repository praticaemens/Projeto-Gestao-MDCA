# 004 — Cadastro de criança, foto e página de perfil

> **RASCUNHO para aprovação.** Cobre o épico **EP-04** do backlog. Origem: protótipo de telas (`MDCA_FRONT`, telas Crianças e Perfil) e "Notas do que fazer". Nenhum código nasce desta spec antes de aprovada (constituição §1).

## Problema

Hoje o cadastro de educandos é uma ficha de papel (modelo "Cadastro de Educandos" disponibilizado pelo parceiro). A coordenação precisa cadastrar a criança uma vez, ver tudo sobre ela numa página só (dados, projetos em que está, fichas preenchidas) e identificá-la com uma foto. O protótipo já desenhou essa página; falta definir regra, dado e permissão antes de existir tela.

## Fora de escopo

- **Fila de espera** (spec 003, RN02) — aqui a criança já tem vaga garantida.
- **Matrícula em projeto/ciclo** — spec 005.
- **Fichas preenchidas e documentos-base** — spec 008. A página de perfil apenas lista o que a 008 fornece.
- **Conteúdo psicossocial** — spec 007 (RN08). O perfil mostra no máximo o metadado.
- **Perfil de funcionário** — depende de EP-13 e da decisão do papel Administrativo/RH (`docs/PERSONAS.md`).

## Regras de negócio

- **RN01**: criança nunca é excluída; é desativada com data e motivo, e pode ser reativada. A tela **não** tem "Excluir".
- **RN09**: criar, alterar, desativar/reativar criança e trocar/remover foto geram auditoria. `detalhes_json` **não** inclui CPF, NIS, endereço nem o nome da foto/arquivo.
- **RN10**: consentimento do responsável é vinculado ao cadastro (detalhado na spec de consentimento; aqui só o vínculo).
- A criança **não** é usuária do sistema (`PERSONAS.md`).
- A foto de criança é dado pessoal de menor (LGPD art. 14): bucket **privado**, entrega por URL assinada de curta duração, nunca pública.

## Comportamento esperado

- Dada a coordenação, quando preenche o cadastro (dados pessoais, escolares, responsável, socioeconômicos, motivo de ingresso), então a criança passa a existir e aparece na lista.
- Dada uma criança existente, quando a coordenação abre a linha, então vê a página de perfil: foto, dados, projetos/ciclos em que está matriculada e as fichas dela.
- Dada a coordenação, quando envia foto (JPG/PNG, tamanho máximo a definir), então o backend valida tipo e tamanho **no servidor**, grava no armazenamento privado e a página passa a exibi-la. Remover a foto volta ao avatar de iniciais.
- Dada uma criança, quando alguém tenta desativá-la sem motivo, então o backend recusa.
- Dado um `educador`, quando abre a lista, então vê só as crianças dos ciclos aos quais está vinculado (ver pergunta 2).
- A foto da criança é escolhida **pela administração**, nunca pela própria criança (ela não tem login).

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Cadastro e edição de criança | CRUD (sem excluir) | CRUD (sem excluir) | leitura restrita aos seus ciclos | leitura |
| Foto da criança | enviar/remover | enviar/remover | só ver | só ver |
| Desativar/reativar | sim | sim | não | não |

Reproduz `CONTEXTO_MDCA.md` §10 — conferir antes de aprovar.

## Dados

```
crianca (id, nome, data_nascimento, sexo, cor_raca, nis, cpf, rg, endereco_*,
         telefones, escola, ano_escolar, turno, repetencia, foto_chave,
         data_ingresso, ativo, data_desativacao, motivo_desativacao,
         criado_em, atualizado_em)
responsavel (id, crianca_id, nome, vinculo, cpf, rg, profissao, tipo_trabalho,
             escolaridade, ...)
situacao_socioeconomica (crianca_id, renda, n_pessoas_familia, programa_transferencia, moradia)
motivo_ingresso (crianca_id, situacao)   -- multivalorado
```

Campos derivados da ficha "Cadastro de Educandos" do parceiro. **Lista de campos não é schema aprovado** — o `plano.md` fecha tipos e restrições depois das respostas abaixo. `foto_chave` guarda só a chave do objeto no bucket, nunca URL pública.

## Critérios de aceite

- [ ] Não existe rota nem botão de exclusão de criança; a role de banco da aplicação não tem `DELETE` em `crianca`.
- [ ] Desativar exige data e motivo; reativar é possível e auditado.
- [ ] Upload de foto rejeita tipo e tamanho inválidos **no backend**, independentemente do que o navegador enviar.
- [ ] A foto só é acessível por URL assinada com expiração; o bucket não é público.
- [ ] `educador` não lê criança fora dos seus ciclos (teste de RBAC negado).
- [ ] A auditoria de criança não contém CPF, NIS, endereço nem nome de arquivo.
- [ ] Nenhum dado real em seed/teste: o catálogo vai em `backend/seeds/dados.py`.

## Perguntas em aberto

1. Quais campos do cadastro são **obrigatórios**? (a ficha de papel não diz; muda validação e a fila→cadastro, RN02.)
2. `educador` vê só os ciclos a que está vinculado (como em presença) ou toda a lista? O protótipo mostra tudo a quem tem o portal Administrativo.
3. Tamanho e formatos máximos da foto, e retenção da foto após desativação.
4. Há consentimento de uso de imagem separado do consentimento geral (RN10)? Sem ele, foto de criança não deveria ser gravada.
5. Qual o modelo de responsável: um por criança, ou N (família — spec EP-04)? O protótipo grava um só.
6. CPF/NIS entram cifrados em coluna ou basta o controle de acesso? (decisão de segurança da equipe.)
