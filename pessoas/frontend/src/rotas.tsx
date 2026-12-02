import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RotaProtegida } from "@/auth/RotaProtegida";
import { RotaDoFinanceiro } from "@/auth/RotaDoFinanceiro";
import { Layout } from "@/components/layout/Layout";

/**
 * Mapa de rotas — ponto único. Tela nova = uma entrada aqui + uma pasta em
 * src/pages/ + o item em src/navegacao.ts. Ver docs/GUIA_FRONTEND.md.
 *
 * `lazy` mantém o bundle inicial pequeno.
 */
const LoginPage = lazy(() => import("@/pages/login/LoginPage"));
const PainelPage = lazy(() => import("@/pages/painel/PainelPage"));
const ProjetosPage = lazy(() => import("@/pages/projetos/ProjetosPage"));
const ProjetoDetalhePage = lazy(() => import("@/pages/projetos/ProjetoDetalhePage"));
const CriancasPage = lazy(() => import("@/pages/criancas/CriancasPage"));
const CriancaPerfilPage = lazy(() => import("@/pages/criancas/CriancaPerfilPage"));
const CalendarioPage = lazy(() => import("@/pages/calendario/CalendarioPage"));
const FichasPage = lazy(() => import("@/pages/fichas/FichasPage"));
const AtendimentosPage = lazy(() => import("@/pages/atendimentos/AtendimentosPage"));
const PessoaPerfilPage = lazy(() => import("@/pages/pessoas/PessoaPerfilPage"));
const SolicitacoesPage = lazy(() => import("@/pages/solicitacoes/SolicitacoesPage"));
const PessoasPage = lazy(() => import("@/pages/pessoas/PessoasPage"));
const ConfiguracoesPage = lazy(() => import("@/pages/configuracoes/ConfiguracoesPage"));
// Portal financeiro: telas deste app, API do outro time. Em `lazy` como as
// demais, então quem nunca abre o financeiro não baixa este código.
const PainelFinanceiroPage = lazy(() => import("@/pages/financeiro/PainelFinanceiroPage"));
const LancamentosPage = lazy(() => import("@/pages/financeiro/LancamentosPage"));
const PrestacaoContasPage = lazy(() => import("@/pages/financeiro/PrestacaoContasPage"));
// Pedido de verba: telas daqui, API e decisao do financeiro.
const PedidosVerbaPage = lazy(() => import("@/pages/verba/PedidosVerbaPage"));
const AprovacoesVerbaPage = lazy(() => import("@/pages/verba/AprovacoesVerbaPage"));

/**
 * A tabela, separada do router, para `rotas.test.tsx` poder conferir que cada
 * rota exige os mesmos papéis que o item correspondente em `navegacao.ts`.
 */
export const CONFIG_DE_ROTAS = [
  { path: "/login", element: <LoginPage /> },
  {
    element: <RotaProtegida />,
    children: [
      {
        element: <Layout />,
        children: [
          // Toda pessoa com acesso ao sistema.
          { path: "/", element: <PainelPage /> },
          { path: "/projetos", element: <ProjetosPage /> },
          { path: "/projetos/:id", element: <ProjetoDetalhePage /> },
          { path: "/configuracoes", element: <ConfiguracoesPage /> },
          {
            // Mesmos papéis do item em `navegacao.ts`. Esconder no menu não
            // bastava: a rota abria para quem colasse a URL, e a pessoa via a
            // casca da tela (títulos, colunas, botões) com a API respondendo
            // 403 por baixo. O dado nunca vinha, mas a tela não era dela.
            // `src/rotas.test.tsx` falha se esta lista divergir do menu.
            element: <RotaProtegida papeis={["admin", "coordenacao", "educador", "psicologo"]} />,
            children: [
              { path: "/criancas", element: <CriancasPage /> },
              { path: "/criancas/:id", element: <CriancaPerfilPage /> },
              { path: "/calendario", element: <CalendarioPage /> },
              { path: "/fichas", element: <FichasPage /> },
              { path: "/verba", element: <PedidosVerbaPage /> },
            ],
          },
          {
            element: <RotaProtegida papeis={["admin", "coordenacao", "psicologo"]} />,
            children: [{ path: "/atendimentos", element: <AtendimentosPage /> }],
          },
          {
            element: <RotaProtegida papeis={["admin", "coordenacao"]} />,
            children: [
              { path: "/pessoas", element: <PessoasPage /> },
              // Perfil da pessoa (#30) nao pode ser menos restrito que a lista.
              { path: "/pessoas/:id", element: <PessoaPerfilPage /> },
            ],
          },
          {
            // Só `admin`: o backend diz "o admin ve todos e decide"
            // (routers/solicitacoes.py) e o item no menu já era `admin`. A
            // rota aceitava `coordenacao` — divergência que o teste pegou.
            element: <RotaProtegida papeis={["admin"]} />,
            children: [{ path: "/solicitacoes", element: <SolicitacoesPage /> }],
          },
          {
            // Quem autoriza o financeiro é o backend DELES, não os papéis
            // daqui — ver RotaDoFinanceiro.
            element: <RotaDoFinanceiro />,
            children: [
              { path: "/financeiro", element: <PainelFinanceiroPage /> },
              { path: "/financeiro/lancamentos", element: <LancamentosPage /> },
              { path: "/financeiro/prestacao-contas", element: <PrestacaoContasPage /> },
              { path: "/financeiro/aprovacoes", element: <AprovacoesVerbaPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <p className="ds-page">Página não encontrada.</p> },
];

const rotas = createBrowserRouter(CONFIG_DE_ROTAS);

export function Rotas() {
  return (
    <Suspense fallback={<p className="ds-page ds-text-secondary">Carregando…</p>}>
      <RouterProvider router={rotas} />
    </Suspense>
  );
}
