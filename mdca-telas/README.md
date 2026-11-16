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

## Como entrar

Não há mais contas de demonstração: todo login é uma conta real do módulo pessoas, e os três
portais falam com as APIs. Precisa de três serviços no ar: o PostgreSQL local, o backend de
pessoas (porta 8000, onde fica o login e as telas do Administrativo e da Psicologia) e o backend
do financeiro (porta 8001). Os passos estão em `../financeiro/README.md`, seção "Como rodar localmente".

1. Rode `npm run dev` e abra `http://localhost:5173`.
2. Entre com uma conta do módulo pessoas. O primeiro admin nasce por `pessoas/backend/scripts/criar_admin.py`;
   as demais contas o admin cria em **Administrativo → Pessoas e acessos**, digitando a senha inicial.
3. O portal que abre depende do papel da conta (regra em `pessoas/backend/app/auth/permissoes.py`):

| Papel | Portais |
|---|---|
| `admin` | Administrativo (tudo) e Financeiro |
| `coordenacao` | Administrativo (sem cadastro de pessoas) e Financeiro (prestação de contas) |
| `educador` | Administrativo, só com os projetos de que é membro |
| `psicologo` | Psicologia |
| `tesouraria`, `diretoria` | Financeiro |

Conta sem papel nenhum é recusada com a mensagem "Sua conta ainda não tem acesso a nenhum portal".
O menu mostra só o que o papel usa, mas quem decide é o backend: esconder item não é controle de acesso.

O token fica só em memória: recarregar a página exige novo login. Para outros endereços das APIs, copie
`.env.example` para `.env.local`. Foto de perfil e capa de projeto ficam só no navegador (ainda não há
armazenamento de arquivo).

"Esqueci minha senha" ainda não envia link: a tela orienta a pedir a redefinição a quem administra o
sistema. A própria pessoa troca a senha em Configurações.

## Roteiro rápido para testar

1. Entre como **admin** → Psicólogos → cadastre uma pessoa com senha inicial e marque um projeto.
2. Crianças → cadastre uma criança no projeto; Calendário → crie um evento.
3. Saia e entre com a pessoa criada: só o portal Psicologia aparece; registre um atendimento.
4. Em "Solicitar acesso", peça o Financeiro; saia, entre como admin e aprove em "Solicitações de acesso".
5. Financeiro: crie um lançamento com comprovante, edite, baixe, exclua e use "Desfazer".

## Build de produção (opcional)

```bash
npm run build
npm run preview
```
