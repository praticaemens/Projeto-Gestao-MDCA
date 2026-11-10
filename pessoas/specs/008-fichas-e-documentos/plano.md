# 008 — Plano técnico: fichas e documentos-base

> **⏳ = depende de pergunta em aberto.** Depende de 004 e 007. Não implementar ficha de evolução antes de a 007 definir `atendimento_conteudo`. **Aqui entram só fichas não psicossociais** (hoje, o Cadastro de Educandos): o modelo `evolucao` é recusado por `POST /criancas/{id}/fichas` e atendido pela rota da 007.

## 1. Onde vivem os modelos

No **backend**, em código versionado (`app/fichas/modelos/`), não em constante do frontend nem em tabela editável. O endpoint `GET /modelos-de-ficha` devolve a definição (seções/campos/tipos) e o frontend renderiza o formulário genericamente (os helpers `texto/data/numero/area/opcao/multi/grade` do protótipo viram o schema de campo). Validação dos valores é do backend, a partir do mesmo modelo. `versao` incrementa a cada mudança; a ficha guarda a versão com que foi preenchida.

## 2. Dados

```sql
ficha (id, modelo VARCHAR, modelo_versao INT, crianca_id BIGINT NOT NULL REFERENCES pessoas.crianca(id),
       valores_json JSONB, data_atividade DATE, registrado_em TIMESTAMPTZ DEFAULT now(), autor_id)
-- UNIQUE parcial (modelo, crianca_id) para modelos não recorrentes
-- A migration inicial NÃO cria pessoa_id nem o CHECK de "exatamente um dono": a
-- coluna e o CHECK entram em migration própria quando a tabela alvo (EP-13) existir,
-- para não nascer FK pendente nem CHECK sem sentido.
```

Sem `UPDATE` nem `DELETE` para `pessoas_app` (imutável). A Ficha de Evolução **não** é gravada em `ficha`: vai para `atendimento_conteudo` (spec 007, PR #21), porque a auditoria descarta `detalhes_json` pelo nome da entidade e `ficha.valores_json` apareceria na trilha e seria lido por `pessoas_app`. A decisão final depende da P-3 da 007; se ela aceitar uma tabela própria, o nome entra em `ENTIDADES_CONFIDENCIAIS` na mesma PR que a cria. `pessoa_id` fica fora até o EP-13 (ver nota no DDL acima).

## 3. Documentos-base

Arquivos `.doc/.docx` do parceiro ⏳ (pergunta 2: podem ser versionados?). Se não, ficam no R2 privado, chave em `modelo_ficha.documento_base_chave`. Rota `GET /modelos-de-ficha/{codigo}/documento` devolve URL assinada e audita o download.

## 4. API

`GET /modelos-de-ficha`, `POST /criancas/{id}/fichas` (corpo: modelo + valores), `GET /criancas/{id}/fichas` (lista com metadado), `GET /fichas/{id}` (conteúdo de ficha não psicossocial), `GET /fichas/{id}/pdf` (gera e audita). Nada de `PUT/PATCH/DELETE`.

## 5. Frontend

`pages/fichas/` (lista de modelos, formulário genérico), seção Fichas do perfil, botão "Baixar documento em branco" e "Baixar PDF". O formulário nunca grava rascunho em `localStorage`. Portar um componente por PR: `CampoFicha`, `FichaFormulario`, `FichasScreen`.

## 6. PDF ⏳

Geração no servidor (biblioteca a escolher em `PADROES_TECNICOS`); identidade visual do "Identidade Visual MDCA.pdf" fica para depois da pergunta 4. **Sem PDF da Ficha de Evolução** até a P-5 da 007.
