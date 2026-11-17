import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderizar } from "@/testes/render";
import { RotaDoFinanceiro } from "./RotaDoFinanceiro";

afterEach(() => vi.restoreAllMocks());

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

function euResponde(resposta: Response | Error) {
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    if (url.includes("/auth/eu")) {
      return resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta);
    }
    return Promise.resolve(json(200, []));
  });
}

const comPermissao = (ver: boolean) =>
  json(200, {
    id: 1,
    nome: "x",
    email: "x@y.z",
    papeis: [],
    papelFinanceiro: null,
    permissoes: { ver, lancar: ver, prestacaoContas: ver, administrar: false },
  });

/** Monta a guarda com uma tela-alvo e um painel para onde ela redireciona. */
function montar() {
  return renderizar(
    <Routes>
      <Route path="/" element={<p>painel</p>} />
      <Route element={<RotaDoFinanceiro />}>
        <Route path="/financeiro/lancamentos" element={<p>tela do financeiro</p>} />
      </Route>
    </Routes>,
    { rota: "/financeiro/lancamentos", papeis: ["admin"] },
  );
}

/**
 * Quem decide o acesso ao portal financeiro é o backend do OUTRO time. Os
 * papéis daqui não descrevem aquele acesso: um `admin` de pessoas não é
 * automaticamente alguém que o financeiro reconhece.
 *
 * Por isso os três casos de recusa precisam estar cobertos — e o de carregando
 * também, que é o que acontece em todo primeiro render: expulsar antes da
 * resposta tiraria do ar quem TEM acesso.
 */
describe("RotaDoFinanceiro", () => {
  it("deixa entrar quem o backend do financeiro reconhece", async () => {
    euResponde(comPermissao(true));
    montar();
    expect(await screen.findByText("tela do financeiro")).toBeInTheDocument();
  });

  it("manda para o painel quando `ver` é falso", async () => {
    euResponde(comPermissao(false));
    montar();
    expect(await screen.findByText("painel")).toBeInTheDocument();
    expect(screen.queryByText("tela do financeiro")).not.toBeInTheDocument();
  });

  it("manda para o painel no 403", async () => {
    euResponde(json(403, { erro: { codigo: "sem_permissao", mensagem: "não" } }));
    montar();
    expect(await screen.findByText("painel")).toBeInTheDocument();
  });

  it("manda para o painel se o backend do financeiro estiver fora do ar", async () => {
    euResponde(new Error("rede"));
    montar();
    expect(await screen.findByText("painel")).toBeInTheDocument();
  });

  it("enquanto a resposta não chega, não entra NEM expulsa", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    montar();
    expect(await screen.findByText("Carregando…")).toBeInTheDocument();
    expect(screen.queryByText("painel")).not.toBeInTheDocument();
    expect(screen.queryByText("tela do financeiro")).not.toBeInTheDocument();
  });
});
