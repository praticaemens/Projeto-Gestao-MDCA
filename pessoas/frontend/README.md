# Frontend — módulo Pessoas

React + TypeScript + Vite. Esqueleto pronto: rotas, sessão, cliente de API, tokens de design e a tela de login. As telas de domínio entram a partir daqui.

## Rodar

```bash
cd pessoas/frontend
npm install
cp .env.example .env.local     # aponte VITE_API_URL para o backend
npm run dev                    # http://localhost:5173
```

O backend ainda não tem as rotas de autenticação (Fase 3 da spec 001), então o login responde erro de rede até elas existirem. O esqueleto, o roteamento e os testes funcionam sem ele.

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Checagem de tipos + build de produção em `dist/` |
| `npm test` | Vitest |
| `npm run lint` | ESLint (inclui as regras de segurança do projeto) |
| `npm run format` | Prettier |

## Para trabalhar aqui

- **[`../docs/GUIA_FRONTEND.md`](../docs/GUIA_FRONTEND.md)** — onde cada arquivo mora e como adicionar uma tela nova, com exemplo completo. Comece por aqui.
- [`CLAUDE.md`](./CLAUDE.md) — as mesmas regras em formato curto; é o que os agentes de codificação leem.
- [`../docs/PADROES_TECNICOS.md`](../docs/PADROES_TECNICOS.md) — stack, contrato de API, git/PR, CI.
