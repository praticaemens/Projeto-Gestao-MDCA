import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DoacoesScreen } from "../src/features/financeiro/DoacoesScreen.jsx";
import { baixarCsvDoacoes, listarDoacoes } from "../src/api/doacoes.js";

jest.mock("../src/api/doacoes.js", () => ({ listarDoacoes: jest.fn(), baixarCsvDoacoes: jest.fn() }));

const dados = (itens = [], total = itens.length, pagina = 1, totais = { quantidade: total, valorTotal: 875 }) => ({ itens, total, pagina, tamanho: 50, totais });
const item = (id, extra = {}) => ({ id, data: "2026-04-05", valor: 125, descricao: `Doação ${id}`, categoria: "Doação PF", projetoId: 14, pagamento: "PIX", tipoDoador: "pessoa", nomeDoador: "Maria da Silva", documentoDoador: "123", ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  listarDoacoes.mockResolvedValue(dados([item(1)], 61, 1, { quantidade: 61, valorTotal: 8750 }));
  baixarCsvDoacoes.mockResolvedValue(new Blob(["csv"]));
});

test("mostra total da seleção e combina filtros sem confundir anonimato e não informado", async () => {
  const user = userEvent.setup();
  listarDoacoes.mockResolvedValue(dados([
    item(1), item(2, { tipoDoador: "anonimo", nomeDoador: null, documentoDoador: null }),
    item(3, { tipoDoador: "nao_informado", nomeDoador: null, documentoDoador: null }),
  ], 61, 1, { quantidade: 61, valorTotal: 8750 }));
  render(<DoacoesScreen projetos={[{ id: 14, nome: "Projeto A" }]} />);
  expect(await screen.findByText("Maria da Silva")).toBeInTheDocument();
  expect(screen.getAllByText("Anônimo").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Não informado").length).toBeGreaterThan(0);
  expect(screen.getByText(/8\.750,00/)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Filtrar por projeto"), "14");
  await user.selectOptions(screen.getByLabelText("Filtrar por doador"), "instituicao");
  await user.type(screen.getByLabelText("Data inicial"), "2026-01-01");
  await user.type(screen.getByLabelText("Data final"), "2026-12-31");
  await user.type(screen.getByLabelText("Valor mínimo"), "50");
  await user.type(screen.getByLabelText("Valor máximo"), "200");
  await user.selectOptions(screen.getByLabelText("Filtrar por pagamento"), "PIX");
  await waitFor(() => expect(listarDoacoes).toHaveBeenLastCalledWith(expect.objectContaining({ projeto: "14", doador: "instituicao", inicio: "2026-01-01", fim: "2026-12-31", valorMinimo: "50", valorMaximo: "200", pagamento: "PIX" }), { pagina: 1, tamanho: 50 }));
});

test("CSV usa filtros atuais e a paginação percorre o total de todas as páginas", async () => {
  const user = userEvent.setup();
  const clique = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const criarUrl = URL.createObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:doacoes");
  render(<DoacoesScreen />);
  await screen.findByText("Doação 1");
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  await waitFor(() => expect(listarDoacoes).toHaveBeenLastCalledWith({}, { pagina: 2, tamanho: 50 }));
  await user.click(screen.getByRole("button", { name: "Exportar doações CSV" }));
  await waitFor(() => expect(baixarCsvDoacoes).toHaveBeenCalledWith({}));
  expect(clique).toHaveBeenCalled();
  URL.createObjectURL = criarUrl;
  clique.mockRestore();
});

test("403 limpa linhas e total anteriores", async () => {
  listarDoacoes.mockResolvedValueOnce(dados([item(1)])).mockRejectedValueOnce(Object.assign(new Error("Acesso negado"), { status: 403 }));
  render(<DoacoesScreen projetos={[{ id: 14, nome: "Projeto A" }]} />);
  await screen.findByText("Maria da Silva");
  fireEvent.change(screen.getByLabelText("Filtrar por projeto"), { target: { value: "14" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso");
  expect(screen.queryByText("Maria da Silva")).not.toBeInTheDocument();
  expect(screen.getByText(/0,00/)).toBeInTheDocument();
});
