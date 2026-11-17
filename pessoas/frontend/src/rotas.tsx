import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RotaProtegida } from "@/auth/RotaProtegida";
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

const rotas = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RotaProtegida />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: "/", element: <PainelPage /> },
          { path: "/projetos", element: <ProjetosPage /> },
          { path: "/projetos/:id", element: <ProjetoDetalhePage /> },
          { path: "/criancas", element: <CriancasPage /> },
          { path: "/criancas/:id", element: <CriancaPerfilPage /> },
          { path: "/calendario", element: <CalendarioPage /> },
          { path: "/fichas", element: <FichasPage /> },
          { path: "/atendimentos", element: <AtendimentosPage /> },
          { path: "/configuracoes", element: <ConfiguracoesPage /> },
          // Sem `RotaProtegida` por papel: quem autoriza o financeiro é o
          // backend deles, e os papéis daqui não descrevem aquele acesso. A
          // tela trata o 403 com ErrorBanner, e o menu já esconde o grupo.
          { path: "/financeiro", element: <PainelFinanceiroPage /> },
          { path: "/financeiro/lancamentos", element: <LancamentosPage /> },
          { path: "/financeiro/prestacao-contas", element: <PrestacaoContasPage /> },
          {
            // Esconde a navegação de quem não usaria. A autorização de
            // verdade é do backend, a cada requisição.
            element: <RotaProtegida papeis={["admin", "coordenacao"]} />,
            children: [
              { path: "/pessoas", element: <PessoasPage /> },
              { path: "/pessoas/:id", element: <PessoaPerfilPage /> },
              { path: "/solicitacoes", element: <SolicitacoesPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <p className="ds-page">Página não encontrada.</p> },
]);

export function Rotas() {
  return (
    <Suspense fallback={<p className="ds-page ds-text-secondary">Carregando…</p>}>
      <RouterProvider router={rotas} />
    </Suspense>
  );
}
