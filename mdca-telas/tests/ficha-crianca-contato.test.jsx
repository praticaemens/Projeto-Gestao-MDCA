import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovaCriancaModal } from "../src/features/gestao/Criancas.jsx";
import { definirToken } from "../src/api/cliente.js";
import * as api from "../src/api/pessoas.js";

const PES = "http://pessoas.test/api/v1";
const json = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
function rotas(mapa) {
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    const chave = `${opcoes.method ?? "GET"} ${url.split("?")[0]}`;
    if (!(chave in mapa)) throw new Error(`rota inesperada: ${chave}`);
    return mapa[chave];
  });
}
const corpoDe = (n) => JSON.parse(fetch.mock.calls[n][1].body);
const lia = { id: 7, nome: "Lia Souza", nascimento: "2016-03-04", responsavel: "Marta Souza", projetoId: 2 };

beforeEach(() => definirToken("tk"));
afterEach(() => definirToken(null));

describe("ficha da criança sem escolha de projeto", () => {
  test("o formulário não tem campo de projeto", async () => {
    render(<NovaCriancaModal crianca={lia} carregarContato={async () => ({ telefone: "", contatoVisivel: true })} onCancel={() => {}} onSave={() => {}} />);
    expect(screen.queryByLabelText(/projeto/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  test("editar sem mexer no telefone não manda telefone nem projeto", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    render(<NovaCriancaModal crianca={lia} carregarContato={async () => ({ telefone: "(11) 91234-5678", contatoVisivel: true })} onCancel={() => {}} onSave={onSave} />);
    await waitFor(() => expect(screen.getByLabelText("Telefone do responsável")).toHaveValue("(11) 91234-5678"));
    await user.click(screen.getByRole("button", { name: "Salvar criança" }));
    expect(onSave.mock.calls[0][0].telefone).toBeUndefined();
    expect(onSave.mock.calls[0][0].projetoId).toBeUndefined();
  });

  test("telefone já cadastrado pode ser trocado; inválido é recusado", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    render(<NovaCriancaModal crianca={lia} carregarContato={async () => ({ telefone: "(11) 91234-5678", contatoVisivel: true })} onCancel={() => {}} onSave={onSave} />);
    const campo = await screen.findByLabelText("Telefone do responsável");
    await waitFor(() => expect(campo).toBeEnabled());
    await user.clear(campo); await user.type(campo, "123");
    await user.click(screen.getByRole("button", { name: "Salvar criança" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Informe um telefone válido, com DDD.")).toBeInTheDocument();
    await user.clear(campo); await user.type(campo, "(11) 98888-7777");
    await user.click(screen.getByRole("button", { name: "Salvar criança" }));
    expect(onSave.mock.calls[0][0].telefone).toBe("(11) 98888-7777");
  });

  test("sem permissão para ver a família, o campo de telefone não aparece", async () => {
    render(<NovaCriancaModal crianca={lia} carregarContato={async () => ({ telefone: "", contatoVisivel: false })} onCancel={() => {}} onSave={() => {}} />);
    await waitFor(() => expect(screen.queryByLabelText(/Telefone do responsável/)).not.toBeInTheDocument());
  });

  test("cadastrar de dentro de um projeto já vincula; cadastrar pela lista não", async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();
    const { unmount } = render(<NovaCriancaModal projetoInicial={5} onCancel={() => {}} onSave={onSave} />);
    const preencher = async () => {
      const [nome, resp] = screen.getAllByRole("textbox");
      await user.type(nome, "Davi"); await user.type(resp, "Rita");
      await user.type(document.querySelector('input[type="date"]'), "2015-01-02");
      await user.click(screen.getByRole("button", { name: "Cadastrar criança" }));
    };
    await preencher();
    expect(onSave.mock.calls[0][0].projetoId).toBe(5);
    unmount();
    render(<NovaCriancaModal onCancel={() => {}} onSave={onSave} />);
    await preencher();
    expect(onSave.mock.calls[1][0].projetoId).toBeNull();
  });
});

describe("api: contato e projetos da criança", () => {
  test("editar não manda projetoId (mandar null tiraria a criança do projeto)", async () => {
    rotas({ [`PATCH ${PES}/criancas/7`]: json({ id: 7, nome: "Lia", nascimento: "2016-03-04", responsavel: "M", projetoId: 2, ativo: true }) });
    const r = await api.salvarCrianca({ id: 7, nome: "Lia", nascimento: "2016-03-04", responsavel: "M", projetoId: null });
    expect(corpoDe(0)).not.toHaveProperty("projetoId");
    expect(r.projetoId).toBe(2);
  });

  test("detalhe junta os projetos das matrículas ativas e o telefone do responsável", async () => {
    rotas({ [`GET ${PES}/criancas/7`]: json({
      familiaId: 3, familia: { id: 3 }, responsaveis: [{ id: 11, telefone: "(11) 91234-5678" }],
      matriculas: [{ projetoId: 2, status: "ativa" }, { projetoId: 2, status: "ativa" }, { projetoId: 4, status: "ativa" }, { projetoId: 9, status: "encerrada" }],
    }) });
    expect(await api.detalheDaCrianca(7)).toEqual({ familiaId: 3, responsavelId: 11, telefone: "(11) 91234-5678", contatoVisivel: true, projetosIds: [2, 4] });
  });

  test("detalhe sem família visível marca o contato como indisponível", async () => {
    rotas({ [`GET ${PES}/criancas/7`]: json({ familiaId: null, familia: null, responsaveis: [], matriculas: [] }) });
    expect((await api.detalheDaCrianca(7)).contatoVisivel).toBe(false);
  });

  test("com responsável, troca o telefone nele", async () => {
    rotas({ [`PATCH ${PES}/responsaveis/11`]: json({ id: 11 }) });
    await api.salvarTelefoneDoResponsavel(lia, { responsavelId: 11, familiaId: 3 }, " (11) 98888-7777 ");
    expect(corpoDe(0)).toEqual({ telefone: "(11) 98888-7777" });
  });

  test("com família sem responsável, cria o responsável com o telefone", async () => {
    rotas({ [`POST ${PES}/familias/3/responsaveis`]: json({ id: 12 }, 201) });
    await api.salvarTelefoneDoResponsavel(lia, { responsavelId: null, familiaId: 3 }, "(11) 98888-7777");
    expect(corpoDe(0)).toEqual({ nome: "Marta Souza", parentesco: "Responsável", telefone: "(11) 98888-7777" });
  });

  test("sem família, cria a família, liga a criança e cria o responsável, nessa ordem", async () => {
    rotas({
      [`POST ${PES}/familias`]: json({ id: 8 }, 201),
      [`PATCH ${PES}/criancas/7`]: json({ id: 7 }),
      [`POST ${PES}/familias/8/responsaveis`]: json({ id: 12 }, 201),
    });
    await api.salvarTelefoneDoResponsavel(lia, { responsavelId: null, familiaId: null }, "(11) 98888-7777");
    expect(fetch.mock.calls.map((c) => `${c[1].method} ${c[0].replace(PES, "")}`)).toEqual(["POST /familias", "PATCH /criancas/7", "POST /familias/8/responsaveis"]);
    expect(corpoDe(1)).toEqual({ familiaId: 8 });
  });
});
