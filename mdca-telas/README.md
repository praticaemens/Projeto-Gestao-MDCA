# MDCA — Telas da plataforma (protótipo em React)

Protótipo navegável das telas da plataforma MDCA (portais **Financeiro**, **Administrativo** e **Psicologia**), seguindo o documento de identidade visual e sistema de design v1.0.

O app tem duas formas de uso, que não se misturam:

- **Portal Financeiro — integrado.** Login real pelo módulo pessoas e dados do banco pela API do financeiro. O que você grava fica no PostgreSQL.
- **Portais Administrativo e Psicologia — demonstração.** Dados em memória, com as contas de teste abaixo. Recarregar a página volta ao estado inicial. Sair de uma conta de demonstração e entrar em outra preserva pedidos e acessos concedidos.

## Pré-requisitos

- [Node.js](https://nodejs.org/) 20.19.x ou 22.12+ (inclui o `npm`)

## Como rodar

1. Entre na pasta do frontend e instale as dependências:

   ```bash
   cd mdca-telas
   npm ci
   ```

2. Rode o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

3. Abra o endereço mostrado no terminal (normalmente `http://localhost:5173`).

## Testes automatizados

Rode os testes com `npm test`. A suíte usa Jest e verifica datas, busca, filtro e ordenação da tabela, ações do modal e navegação. Rode também `npm run lint` e `npm run build` antes de enviar mudanças.

## Como entrar no Financeiro (integrado)

Precisa de três serviços no ar: o PostgreSQL local, o backend de pessoas (porta 8000, onde fica o login) e o backend do financeiro (porta 8001). Os passos estão em `../financeiro/README.md`, seção "Como rodar localmente".

1. Rode `npm run dev` e abra `http://localhost:5173`.
2. Entre com uma conta cadastrada no módulo pessoas que tenha acesso ao financeiro. No banco local, as contas criadas por `pessoas/backend/seeds/dados_ficticios.py` servem; um `admin` dessas contas tem acesso total. A senha é a definida ao rodar o seed com `--senha`.
3. Contas sem acesso ao portal veem a mensagem "Sua conta não tem acesso ao portal financeiro". Quem administra concede pela API (`PUT /api/v1/acessos/{usuarioId}`, ver `../financeiro/docs/API.md`).

O token fica só em memória: recarregar a página exige novo login. Para outros endereços das APIs, copie `.env.example` para `.env.local`.

"Esqueci minha senha" ainda não envia link: a tela orienta a pedir a redefinição a quem administra o sistema.

## Contas da demonstração

Senha `mdca` para todas. Os cartões em "Portais de demonstração" preenchem o formulário.

| E-mail | Acesso |
|---|---|
| `adm@mdca.org.br` | Administrativo (conta ADM superior) |
| `psicologia@mdca.org.br` | Psicologia |
| `tiago@mdca.org.br` | Psicologia (sem cartão de atalho; útil para testar solicitação com duas contas) |

`financeiro@mdca.org.br` não existe mais: o portal Financeiro só aceita conta real.

## Roteiro rápido para testar

Demonstração:

1. Entre com **psicologia** → "Solicitar acesso" → peça acesso ao Financeiro.
2. Saia e entre com **adm** → "Solicitações de acesso" → Aprovar.
3. Saia e entre de novo com **psicologia**: o portal Financeiro aparece na barra lateral, com os dados de demonstração.

Financeiro integrado:

1. Entre com uma conta real → Lançamentos → crie um lançamento com comprovante.
2. Abra o lançamento, edite, baixe o comprovante, exclua e use "Desfazer".
3. Recarregue a página, entre de novo e confira que o lançamento e o comprovante continuam lá.
4. Prestação de contas mostra o total por rubrica calculado pelo servidor, inclusive categorias criadas depois.

## Build de produção (opcional)

```bash
npm run build
npm run preview
```
