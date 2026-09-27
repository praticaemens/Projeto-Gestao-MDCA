import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProvedorDeSessao } from "@/auth/SessaoContext";
import { Rotas } from "@/rotas";
import "@/index.css";

const cliente = new QueryClient({
  defaultOptions: {
    queries: {
      // 401 não se tenta de novo: o token já morreu.
      retry: (tentativas, erro) =>
        (erro as { status?: number }).status === 401 ? false : tentativas < 2,
      staleTime: 30_000,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <ProvedorDeSessao>
        <Rotas />
      </ProvedorDeSessao>
    </QueryClientProvider>
  </StrictMode>,
);
