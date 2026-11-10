# 008 — Fichas e documentos-base

> **RASCUNHO para aprovação.** Origem: modelos de ficha do parceiro (pasta "Documentos disponibilizados pelo parceiro") e "Notas do que fazer" ("add ficha à criança", "baixar o doc base vinculado às fichas", "abrir ou baixar os relatórios na página das pessoas"). **Depende** das specs 004 (criança) e 007 (psicossocial) para a ficha de evolução.

## Problema

A MDCA registra evolução, cadastro e admissão em fichas de papel. O protótipo modela isso como "fichas" declarativas preenchidas por pessoa. Antes de gravar qualquer ficha, é preciso decidir: o que é imutável, quem vê o quê, e o que é conteúdo psicossocial (RN08).

## Fora de escopo

- **A Ficha de Evolução e todo conteúdo psicossocial:** é da **spec 007** (PR #21). Aqui só vale o que a 007 define; ver "Relação com as specs 007 e 013".
- Fichas de pessoal (`alvo = pessoa`): são da **spec 013** (PR #20), que cobre as fichas de ingresso, admissão e voluntariado. Fora desta spec, e `pessoa_id` não existe em `ficha`.
- Geração do PDF final com identidade visual (pergunta 4).

## Relação com as specs 007 e 013 (conferido em 2026-11-10)

- **Spec 007, atendimento psicossocial (PR #21).** Adotada: a Ficha de Evolução é conteúdo psicossocial e **fica em `atendimento_conteudo`**, não em `ficha.valores_json`. Motivo técnico da 007: `registrar()` descarta os detalhes da auditoria *pelo nome da entidade*; uma ficha auditada como `ficha` teria o texto na trilha de auditoria e a role `pessoas_app` o leria. Consequências para esta spec:
  - `ficha` só guarda fichas **não psicossociais** (hoje: Cadastro de Educandos). `POST /criancas/{id}/fichas` com o modelo `evolucao` é **recusado**; quem atende é a rota da 007.
  - **Sem PDF da Ficha de Evolução** (nem download nem impressão) até a P-5 da 007. O critério "download de PDF gera auditoria" vale só para fichas não psicossociais.
  - **Correção de ficha:** a pergunta 3 desta spec é a mesma da P-4 da 007. A resposta deve ser **uma só**; fica na 007 e esta spec a segue.
  - Se a 007 decidir (P-3) que a Ficha de Evolução e o registro de atendimento (US-25) são a mesma coisa, o modelo `evolucao` sai do catálogo desta spec.
- **Spec 013, funcionários e voluntários (PR #20).** Funcionário e voluntário **não são usuários**; as fichas de pessoal são o cadastro de RH deles. Esta spec não modela nada disso. O papel que opera o RH é a P-1 da 013, e responde também a pergunta 5 abaixo.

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

Os campos de cada modelo vivem no backend (versionados), não em constante do frontend. `ficha.valores_json` **nunca** guarda texto psicossocial: a Ficha de Evolução vive em `atendimento_conteudo` (spec 007). Documentos-base ficam em armazenamento privado.

## Critérios de aceite

- [ ] `POST /criancas/{id}/fichas` com o modelo `evolucao` é recusado (422), e nenhum texto psicossocial chega a `ficha`. As regras de 403 e de auditoria do conteúdo de evolução são critérios da **spec 007**.
- [ ] A auditoria de ficha não psicossocial registra só o metadado (quem, modelo, de quem, quando), sem `valores_json` — por precaução, enquanto a lista `ENTIDADES_CONFIDENCIAIS` não decide o contrário.
- [ ] Segunda ficha de modelo não recorrente é recusada pelo backend.
- [ ] Ficha preenchida não tem rota de edição nem de exclusão.
- [ ] Download de documento-base e de PDF de ficha **não psicossocial** gera entrada de auditoria.
- [ ] Modelo e versão ficam gravados com a ficha (mudar o modelo não reescreve o histórico).

## Perguntas em aberto

1. **Assumido até o cliente confirmar** (o responsável pelo protótipo não soube responder em 2026-11-05): vale a RN08 como escrita — conteúdo só para `psicologo`, metadado para coordenação. Pergunta original: Ficha de Evolução é "conteúdo de atendimento" (RN08, só psicólogo)? Se a MDCA quer que a coordenação veja, isso muda a RN08 e é decisão do cliente.
1b. **Atualização (2026-11-10):** a spec 007 trata a Ficha de Evolução como conteúdo psicossocial na estrutura dela; a decisão final depende da P-3 e a de impressão/PDF da P-5 daquela spec.
2. Os documentos-base do parceiro podem ser versionados no repositório? Têm dado real?
3. Correção de ficha: nova ficha ligada à anterior, ou campo de retificação com motivo?
4. "Relatório" nas notas = a ficha preenchida em PDF, ou um relatório agregado? São coisas diferentes.
5. Quem preenche a ficha de cadastro, hoje: coordenação ou "Administrativo/RH" (papel que não existe)?
