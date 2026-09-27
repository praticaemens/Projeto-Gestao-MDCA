import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RotaProtegida } from "@/auth/RotaProtegida";

/**
 * Mapa de rotas — ponto único. Tela nova = uma entrada aqui + uma pasta
 * em src/pages/. Ver docs/GUIA_FRONTEND.md, "Adicionando uma tela nova".
 *
 * `lazy` mantém o bundle inicial pequeno: quem só usa presença não baixa
 * o código do psicossocial.
 */
const LoginPage = lazy(() => import("@/pages/login/LoginPage"));
const PainelPage = lazy(() => import("@/pages/painel/PainelPage"));

const rotas = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RotaProtegida />,
    children: [
      { path: "/", element: <PainelPage /> },
      // Exemplo de rota restrita por papel (a autorização real é do backend):
      // {
      //   element: <RotaProtegida papeis={["psicologo"]} />,
      //   children: [{ path: "/atendimentos", element: <AtendimentosPage /> }],
      // },
    ],
  },
  { path: "*", element: <p className="p-6">Página não encontrada.</p> },
]);

export function Rotas() {
  return (
    <Suspense fallback={<p className="p-6 text-neutro-500">Carregando…</p>}>
      <RouterProvider router={rotas} />
    </Suspense>
  );
}
