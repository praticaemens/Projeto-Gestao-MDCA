# 008 — Fichas e documentos-base

> **RASCUNHO para aprovação.** Origem: modelos de ficha do parceiro (pasta "Documentos disponibilizados pelo parceiro") e "Notas do que fazer" ("add ficha à criança", "baixar o doc base vinculado às fichas", "abrir ou baixar os relatórios na página das pessoas"). **Depende** das specs 004 (criança) e 007 (psicossocial) para a ficha de evolução.

## Problema

A MDCA registra evolução, cadastro e admissão em fichas de papel. O protótipo modela isso como "fichas" declarativas preenchidas por pessoa. Antes de gravar qualquer ficha, é preciso decidir: o que é imutável, quem vê o quê, e o que é conteúdo psicossocial (RN08).

## Fora de escopo

- Conteúdo e permissões do atendimento psicossocial — spec 007 manda. Esta spec só diz que a **Ficha de Evolução é conteúdo psicossocial** (ver pergunta 1).
- Cadastro de funcionário (EP-13); fichas com `alvo = pessoa` ficam para depois dele.
- Geração do PDF final com identidade visual (pergunta 4).

## Regras de negócio

- **RN08**: o texto de ficha que registra atendimento só é visível ao `psicologo`. Isso vale também para auditoria (só metadado) e para qualquer **download/impressão**.
- **RN09**: preencher ficha e baixar documento gera auditoria (quem, qual modelo, de quem, quando).
- **RN07**: data da atividade e data do registro são campos distintos.
- Ficha preenchida é **imutável**; correção é nova ficha referenciando a anterior (a decidir, pergunta 3).
- Modelo `recorrente = false`: uma por pessoa; a segunda é recusada **no backend**.
- **Ajuste após ler a spec 004 do time (`004-cadastro-crianca-familia`):** a ficha "Cadastro de Educandos" **não cria** a criança. A criança nasce na spec 004 com o mínimo declarado (minimização, constituição §1); a ficha é um **complemento** preenchido depois, e só os campos com uso declarado migram para `crianca`/`familia`. O `cria = true` do protótipo não é portado.

## Comportamento esperado

- Dado o papel autorizado, quando abre o perfil da criança e escolhe "Preencher ficha", então o dono já vem fixo e o modelo é validado pelo servidor.
- Dado um modelo não recorrente já preenchido, quando se tenta preencher outra vez, então erro `ficha_ja_preenchida`.
- Dado um modelo, quando o usuário pede o **documento-base** (formulário em branco do parceiro), então baixa o arquivo vinculado ao modelo.
- Dada uma ficha preenchida, quando o usuário autorizado a abre, então vê os valores; quando pede PDF, o backend gera e registra a saída.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Cadastro de Educandos | preencher/ver | preencher/ver | não | não |
| Ficha de Evolução (conteúdo) | **não** | **não (só metadado)** | não | preencher/ver |
| Documento-base em branco | baixar | baixar | baixar | baixar |

O protótipo permite ao portal Administrativo ver a evolução — **isso contradiz a RN08** e não deve ser portado (pergunta 1).

## Dados

```
modelo_ficha    (codigo, titulo, alvo, recorrente, documento_base_chave, versao)
ficha           (id, modelo, crianca_id, valores_json, data_atividade,
                 registrado_em, autor_id)   -- pessoa_id entra com o EP-13
```

Os campos de cada modelo vivem no backend (versionados), não em constante do frontend. `valores_json` de ficha psicossocial é protegido como `atendimento_conteudo`. Documentos-base ficam em armazenamento privado.

## Critérios de aceite

- [ ] `admin` e `coordenacao` recebem 403 ao ler o conteúdo de uma ficha de evolução.
- [ ] Auditoria de ficha psicossocial nunca contém `valores_json`.
- [ ] Segunda ficha de modelo não recorrente é recusada pelo backend.
- [ ] Ficha preenchida não tem rota de edição nem de exclusão.
- [ ] Download de documento-base e de PDF de ficha gera entrada de auditoria.
- [ ] Modelo e versão ficam gravados com a ficha (mudar o modelo não reescreve o histórico).

## Perguntas em aberto

1. **Assumido até o cliente confirmar** (o responsável pelo protótipo não soube responder em 2026-11-05): vale a RN08 como escrita — conteúdo só para `psicologo`, metadado para coordenação. Pergunta original: Ficha de Evolução é "conteúdo de atendimento" (RN08, só psicólogo)? Se a MDCA quer que a coordenação veja, isso muda a RN08 e é decisão do cliente.
2. Os documentos-base do parceiro podem ser versionados no repositório? Têm dado real?
3. Correção de ficha: nova ficha ligada à anterior, ou campo de retificação com motivo?
4. "Relatório" nas notas = a ficha preenchida em PDF, ou um relatório agregado? São coisas diferentes.
5. Quem preenche a ficha de cadastro, hoje: coordenação ou "Administrativo/RH" (papel que não existe)?
