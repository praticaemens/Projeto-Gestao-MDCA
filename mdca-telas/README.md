# MDCA — Telas da plataforma (protótipo em React)

Protótipo navegável das telas da plataforma MDCA (portais **Financeiro**, **Administrativo** e **Psicologia**), seguindo o documento de identidade visual e sistema de design v1.0.

Não tem backend: todos os dados (lançamentos, projetos, pessoas, solicitações de acesso) vivem em memória durante a sessão. Recarregar a página zera tudo para o estado inicial.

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

## Contas para teste

A tela de login aceita qualquer uma das contas abaixo (senha `mdca` para todas). Clicar num dos cartões em "Contas para teste" já preenche o formulário:

| E-mail | Senha | Acesso |
|---|---|---|
| `financeiro@mdca.org.br` | `mdca` | Financeiro |
| `adm@mdca.org.br` | `mdca` | Administrativo (conta ADM superior) |
| `psicologia@mdca.org.br` | `mdca` | Psicologia |

Também existe uma segunda conta de psicologia (`tiago@mdca.org.br` / `mdca`) sem acesso pelo card de atalho, útil para testar o fluxo de solicitação de acesso com duas contas diferentes.

## Roteiro rápido para testar o fluxo

1. Entre com a conta de **psicologia** → aba "Solicitar acesso" → peça acesso ao Financeiro.
2. Saia e entre com a conta **adm** → "Solicitações de acesso" → Aprovar.
3. Saia e entre de novo com a conta de psicologia: o portal Financeiro aparece na barra lateral.
4. Entre com a conta **financeiro** → Lançamentos → crie um novo lançamento vinculado a um projeto.
5. Vá em Projetos → abra um projeto → veja as abas de lançamentos, pessoas envolvidas e atendimentos.
6. No menu da conta (avatar, canto superior direito) → "Configurações" → troque a densidade da tabela, o nome de exibição ou a senha.

## Build de produção (opcional)

```bash
npm run build
npm run preview
```

## Portal financeiro e API

O portal financeiro usa dados reais; os portais administrativo e de psicologia ainda são demonstração. Conta real entra pelo login do módulo pessoas (porta 8000) e o portal fala com o backend do financeiro (porta 8001). Para outros endereços, copie `.env.example` para `.env.local`.

O token fica só em memória: recarregar a página exige novo login. Rotas em `../financeiro/docs/API.md`.
