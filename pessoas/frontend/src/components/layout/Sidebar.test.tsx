import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar } from "@/testes/render";
import { Sidebar } from "./Sidebar";

afterEach(() => vi.restoreAllMocks());

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

function euNoFinanceiro(resposta: Response) {
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    if (url.includes("/auth/eu")) return Promise.resolve(resposta);
    return Promise.resolve(json(200, []));
  });
}

const PERMITIDO = json(200, {
  id: 1,
  nome: "x",
  email: "x@y.z",
  papeis: [],
  papelFinanceiro: null,
  permissoes: { ver: true, lancar: true, prestacaoContas: true, administrar: false },
});

/**
 * O grupo do financeiro não depende dos papéis deste módulo: depende do que o
 * backend do OUTRO time responde. Como ele some por omissão, os três casos de
 * "não pode" precisam estar cobertos — um deles é o que acontece em todo
 * primeiro render, antes de a resposta chegar.
 */
describe("Sidebar — grupo do financeiro", () => {
  it("aparece para quem o backend do financeiro reconhece", async () => {
    euNoFinanceiro(PERMITIDO);
    renderizar(<Sidebar recolhida={false} />, { papeis: ["admin"] });

    expect(await screen.findByText("Lançamentos")).toBeInTheDocument();
    expect(screen.getByText("Prestação de contas")).toBeInTheDocument();
  });

  it("some quando o financeiro responde 403", async () => {
    euNoFinanceiro(json(403, { erro: { codigo: "sem_permissao", mensagem: "não" } }));
    renderizar(<Sidebar recolhida={false} />, { papeis: ["admin"] });

    expect(await screen.findByText("Projetos")).toBeInTheDocument();
    expect(screen.queryByText("Lançamentos")).not.toBeInTheDocument();
  });

  it("some quando o backend do financeiro está fora do ar", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("rede"));
    renderizar(<Sidebar recolhida={false} />, { papeis: ["admin"] });

    expect(await screen.findByText("Projetos")).toBeInTheDocument();
    expect(screen.queryByText("Lançamentos")).not.toBeInTheDocument();
  });

  it("some para quem tem acesso ao sistema mas `ver` é falso", async () => {
    euNoFinanceiro(
      json(200, {
        id: 1,
        nome: "x",
        email: "x@y.z",
        papeis: [],
        papelFinanceiro: null,
        permissoes: { ver: false, lancar: false, prestacaoContas: false, administrar: false },
      }),
    );
    renderizar(<Sidebar recolhida={false} />, { papeis: ["educador"] });

    expect(await screen.findByText("Crianças")).toBeInTheDocument();
    expect(screen.queryByText("Lançamentos")).not.toBeInTheDocument();
  });
});
