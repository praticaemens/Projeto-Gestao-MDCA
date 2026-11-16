import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar } from "@/testes/render";
import PessoasPage from "@/pages/pessoas/PessoasPage";
import type { Usuario } from "@/types/usuario";

afterEach(() => vi.restoreAllMocks());

const OUTRA: Usuario = {
  id: 2,
  nome: "Marina Prado Teixeira",
  email: "marina@seed.mdca.example",
  ativo: true,
  papeis: ["psicologo"],
  criadoEm: "2026-01-10T00:00:00Z",
};

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

/** GET da lista sempre responde; escritas respondem pelo `escrita`. */
function simular(escrita: (metodo: string, url: string, corpo: unknown) => Response) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const metodo = init?.method ?? "GET";
    const url = String(entrada);
    if (metodo === "GET") return Promise.resolve(json(200, pagina([OUTRA])));
    return Promise.resolve(escrita(metodo, url, init?.body ? JSON.parse(String(init.body)) : undefined));
  });
}

describe("PessoasPage — escrita", () => {
  it("cria pessoa enviando POST /usuarios e mostra o erro do backend (e-mail duplicado)", async () => {
    const espiao = simular(() =>
      json(409, { erro: { codigo: "email_ja_cadastrado", mensagem: "Ja existe usuario com este e-mail." } }),
    );
    renderizar(<PessoasPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByRole("button", { name: "Nova pessoa" }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("Mínimo de 12 caracteres");

    await userEvent.type(within(dialogo).getByLabelText("Nome"), "Beatriz Souza");
    await userEvent.type(within(dialogo).getByLabelText("E-mail"), "marina@seed.mdca.example");
    await userEvent.type(within(dialogo).getByLabelText("Senha inicial"), "uma-senha-longa-123");
    await userEvent.click(within(dialogo).getByLabelText("Educador"));
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    expect(await within(dialogo).findByText("Ja existe usuario com este e-mail.")).toBeInTheDocument();
    const post = espiao.mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(String(post[0])).toMatch(/\/usuarios$/);
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      nome: "Beatriz Souza",
      email: "marina@seed.mdca.example",
      senha: "uma-senha-longa-123",
      papeis: ["educador"],
    });
  });

  it("mostra erro de senha fraca no campo da senha", async () => {
    simular(() =>
      json(422, { erro: { codigo: "senha_invalida", mensagem: "A senha precisa ter 12 caracteres." } }),
    );
    renderizar(<PessoasPage />, { papeis: ["admin"] });
    await userEvent.click(await screen.findByRole("button", { name: "Nova pessoa" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.type(within(dialogo).getByLabelText("Nome"), "Beatriz");
    await userEvent.type(within(dialogo).getByLabelText("E-mail"), "b@seed.mdca.example");
    await userEvent.type(within(dialogo).getByLabelText("Senha inicial"), "curta");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));
    expect(await within(dialogo).findByText("A senha precisa ter 12 caracteres.")).toBeInTheDocument();
  });

  it("edita só o que mudou (PATCH) e concede papel um por vez", async () => {
    const espiao = simular(() => json(200, OUTRA));
    renderizar(<PessoasPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByRole("button", { name: "Editar pessoa" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByLabelText("Educador"));
    const conceder = espiao.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(String(conceder[0])).toMatch(/\/usuarios\/2\/papeis$/);
    expect(JSON.parse(String(conceder[1]?.body))).toEqual({ codigo: "educador" });

    const nome = within(dialogo).getByLabelText("Nome");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Marina P. Teixeira");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));
    const patch = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([, i]) => i?.method === "PATCH");
      expect(c).toBeDefined();
      return c!;
    });
    expect(JSON.parse(String(patch[1]?.body))).toEqual({ nome: "Marina P. Teixeira" });
  });

  it("coordenação só lê: não vê Nova pessoa, Editar nem Revogar", async () => {
    simular(() => json(200, {}));
    renderizar(<PessoasPage />, { papeis: ["coordenacao"] });
    expect(await screen.findByText("Marina Prado Teixeira")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nova pessoa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar pessoa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revogar acesso" })).not.toBeInTheDocument();
  });
});
