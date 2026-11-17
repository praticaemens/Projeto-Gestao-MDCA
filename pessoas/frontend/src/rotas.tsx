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
