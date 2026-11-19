import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { ProvedorDeSessao } from "@/auth/SessaoContext";
import { useSessao } from "@/auth/useSessao";
import { pagina, USUARIO_DE_TESTE } from "@/testes/render";
import type { Crianca } from "@/types/crianca";
import type { Papel, Permissoes } from "@/types/sessao";
import CriancasPage from "./CriancasPage";
import CriancaPerfilPage from "./CriancaPerfilPage";

afterEach(() => vi.restoreAllMocks());

const GERIR: Permissoes = {
  administrar: false,
  gerir: true,
  verEquipe: true,
  verCriancas: true,
  preencherFichas: true,
  atender: false,
  portais: [],
};
const LEITURA: Permissoes = { ...GERIR, gerir: false };

const ANA: Crianca = {
  id: 7,
  nome: "Ana de Teste",
  nascimento: "2016-03-10",
  responsavel: "Responsável Fictício",
  projetoId: 1,
  ativo: true,
};
const PROJETO = {
  id: 1,
  nome: "Reforço de Teste",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

function Autenticar({ papel, permissoes, children }: { papel: Papel; permissoes: Permissoes; children: ReactNode }) {
  const { entrar } = useSessao();
  useEffect(() => {
    entrar({ token: "t", usuario: { ...USUARIO_DE_TESTE, papeis: [papel], permissoes } });
  }, [entrar, papel, permissoes]);
  return children;
}

function montar(rota: string, permissoes: Permissoes, papel: Papel = "coordenacao") {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <ProvedorDeSessao>
        <MemoryRouter initialEntries={[rota]}>
          <Autenticar papel={papel} permissoes={permissoes}>
            <Routes>
              <Route path="/criancas" element={<CriancasPage />} />
              <Route path="/criancas/:id" element={<CriancaPerfilPage />} />
            </Routes>
          </Autenticar>
        </MemoryRouter>
      </ProvedorDeSessao>
    </QueryClientProvider>,
  );
}

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

/** Responde por rota; guarda as chamadas para conferir o PATCH. */
function api(criancas: Crianca[] | { status: number; corpo: unknown }) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    if (url.includes("/projetos")) return Promise.resolve(json(200, pagina([PROJETO])));
    if (url.includes("/criancas") && init?.method === "PATCH") return Promise.resolve(json(200, { ...ANA, ativo: false }));
    if (url.includes("/criancas")) {
      return Promise.resolve(Array.isArray(criancas) ? json(200, criancas) : json(criancas.status, criancas.corpo));
    }
    return Promise.resolve(json(404, { erro: { codigo: "nao_encontrado", mensagem: "x" } }));
  });
}

describe("CriancasPage", () => {
  it("mostra as crianças e o nome do projeto vindos da API", async () => {
    api([ANA]);
    montar("/criancas", GERIR);
    expect(await screen.findByText("Ana de Teste")).toBeInTheDocument();
    expect(await screen.findByText("Reforço de Teste")).toBeInTheDocument();
    expect(screen.getByText("Responsável Fictício")).toBeInTheDocument();
  });

  it("explica o 403", async () => {
    api({ status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } });
    montar("/criancas", LEITURA, "educador");
    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso");
  });

  it("desativar exige motivo e envia PATCH com ativo:false e motivo", async () => {
    const espiao = api([ANA]);
    montar("/criancas", GERIR);
    await userEvent.click(await screen.findByRole("button", { name: "Desativar Ana de Teste" }));

    await userEvent.click(await screen.findByRole("button", { name: "Desativar" }));
    expect(await screen.findByText("Informe o motivo da desativação.")).toBeInTheDocument();
    expect(espiao.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);

    await userEvent.type(screen.getByLabelText("Motivo"), "Mudou de cidade");
    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));

    await vi.waitFor(() => {
      const patch = espiao.mock.calls.find(([, init]) => init?.method === "PATCH");
      expect(patch).toBeDefined();
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ ativo: false, motivo: "Mudou de cidade" });
    });
  });

  it("educador não vê botões de escrita nem Excluir", async () => {
    api([ANA]);
    montar("/criancas", LEITURA, "educador");
    expect(await screen.findByText("Ana de Teste")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /nova criança/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /desativar|editar|mudar projeto/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /excluir|remover|apagar/i })).not.toBeInTheDocument();
  });

  it("recusa data de nascimento no futuro", async () => {
    api([ANA]);
    montar("/criancas", GERIR);
    await userEvent.click(await screen.findByRole("button", { name: "Nova criança" }));
    await userEvent.type(screen.getByLabelText("Nome"), "Bia de Teste");
    await userEvent.type(screen.getByLabelText("Responsável"), "Fulano");
    await userEvent.type(screen.getByLabelText("Data de nascimento"), "2999-01-01");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("A data de nascimento não pode ser no futuro.")).toBeInTheDocument();
  });
});

describe("CriancaPerfilPage", () => {
  it("mostra a criança e o link para as fichas", async () => {
    api([ANA]);
    montar("/criancas/7", GERIR);
    expect(await screen.findByRole("heading", { name: "Ana de Teste" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ver todas as fichas/i })).toHaveAttribute("href", "/fichas?crianca=7");
  });

  it("trata id inválido", async () => {
    api([ANA]);
    montar("/criancas/abc", GERIR);
    expect(await screen.findByText("Identificador de criança inválido.")).toBeInTheDocument();
    expect(screen.queryByText("Ana de Teste")).not.toBeInTheDocument();
  });

  it("avisa quando a criança não existe", async () => {
    api([ANA]);
    montar("/criancas/99", GERIR);
    expect(await screen.findByText("Criança não encontrada.")).toBeInTheDocument();
  });
});
