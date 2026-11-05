# 004 — Plano técnico: cadastro de criança, foto e perfil

> Herda de `../001-cadastro-usuario-acesso/plano.md` §1 (PK identity, `VARCHAR`+`CHECK`, `TIMESTAMPTZ`, trigger de `atualizado_em`, privilégio por coluna, auditoria na mesma transação). Só o que é próprio desta spec está aqui. **Itens marcados ⏳ dependem das perguntas em aberto da `spec.md` e não são decididos neste plano.**

## 1. Modelo de dados (migration `0008`, a numerar)

- `pessoas.crianca`: campos da spec; `ativo BOOLEAN DEFAULT TRUE`, `data_desativacao`, `motivo_desativacao`, com `CHECK` de que desativada exige as duas. `foto_chave VARCHAR(255) NULL`. `GRANT` por coluna a `pessoas_app`; **sem `DELETE`**.
- `pessoas.responsavel` (⏳ 1 ou N por criança, pergunta 5), `situacao_socioeconomica`, `motivo_ingresso` (multivalorado, `CHECK` contra lista fechada em tabela de vocabulário, como `eixo_atuacao`).
- Obrigatoriedade de colunas ⏳ (pergunta 1): nasce só `nome` e `data_nascimento` `NOT NULL`; o restante nullable. Apertar depois é migration; afrouxar também, mas não se perde dado.
- CPF/NIS ⏳ (pergunta 6): por ora texto simples com acesso restrito por RBAC; cifragem é decisão de segurança da equipe.

## 2. Foto

- Armazenamento: bucket **privado** no R2, chave `criancas/{id}/{uuid}.{ext}`; nunca o nome original. Só `foto_chave` no banco.
- `PUT /api/v1/criancas/{id}/foto` (multipart): backend valida tipo pelo **conteúdo** (não pelo `Content-Type`), tamanho (⏳ pergunta 3) e reencoda a imagem (remove EXIF/GPS). `DELETE` da foto é exceção justificada: remove o arquivo, não a pessoa.
- Leitura: `GET .../foto` devolve URL assinada com expiração curta; a resposta nunca contém URL permanente.
- Auditoria registra "foto trocada/removida", sem chave nem nome de arquivo.
- ⏳ Gravar foto só com consentimento de imagem (pergunta 4).

## 3. API

`GET/POST /criancas`, `GET/PATCH /criancas/{id}`, `POST /criancas/{id}/desativar` e `/reativar` (corpo com motivo), `PUT/DELETE /criancas/{id}/foto`. Lista paginada com filtros `ativo`, `busca`. Sem `DELETE /criancas`.

## 4. Autorização

`PodeEscrever` (admin, coordenacao) para escrita. Leitura de `educador` filtrada por vínculo com ciclo ⏳ (pergunta 2; depende de spec 005). Todo teste de RBAC negado é obrigatório.

## 5. Frontend

`types/crianca.ts` → `api/criancas.ts` (hooks TanStack) → `pages/criancas/CriancasPage.tsx` (lista) e `CriancaPerfilPage.tsx` (rota `/criancas/:id`) → registro em `rotas.tsx` e `navegacao.ts`. Componentes do protótipo a portar (um por PR): `Avatar`, `NomeComFoto`, `PerfilPagina`. Formulário com react-hook-form + Zod. Seção "Fichas" do perfil é preenchida pela spec 008; "Projetos" pela 005.

## 6. Seed

Acrescentar ~12 crianças **fictícias** em `backend/seeds/dados.py` (inclusive 1 desativada e 1 em dois projetos depois da 005). Fotos fictícias geradas, nunca as imagens reais da pasta do projeto.
