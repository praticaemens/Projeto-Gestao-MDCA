import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TransparenciaPublica } from "../src/features/financeiro/TransparenciaPublica.jsx";
import { listarCategorias } from "../src/api/financeiro.js";
import { listarMapeamentosPublicos, obterTransparenciaPublica, publicarTransparenciaAgora, removerMapeamentoPublico, salvarMapeamentoPublico } from "../src/api/transparencia.js";

jest.mock("../src/api/financeiro.js", () => ({ listarCategorias: jest.fn() }));
jest.mock("../src/api/transparencia.js", () => ({
  obterTransparenciaPublica: jest.fn(),
  listarMapeamentosPublicos: jest.fn(),
  salvarMapeamentoPublico: jest.fn(),
  removerMapeamentoPublico: jest.fn(),
  publicarTransparenciaAgora: jest.fn(),
}));

const snapshot = { meses: [{
  mes: "2026-11-01", geradoEm: "2026-11-29T09:00:00Z", entradas: 1000, saidas: 400, saldo: 600,
  categorias: [{ rotuloPublico: "Doações recebidas", entradas: 1000, saidas: 0 }, { rotuloPublico: "Despesas operacionais", entradas: 0, saidas: 400 }],
}] };

beforeEach(() => {
  obterTransparenciaPublica.mockResolvedValue(snapshot);
  listarCategorias.mockResolvedValue([{ id: 1, tipo: "entrada", nome: "Nome Interno", ativa: true }]);
  listarMapeamentosPublicos.mockResolvedValue([]);
  salvarMapeamentoPublico.mockResolvedValue({});
  removerMapeamentoPublico.mockResolvedValue(undefined);
  publicarTransparenciaAgora.mockResolvedValue({});
});

test("página pública mostra somente rótulos aprovados e totais do snapshot", async () => {
  render(<TransparenciaPublica />);
  expect(await screen.findByText("Doações recebidas")).toBeInTheDocument();
  expect(screen.getByText("Despesas operacionais")).toBeInTheDocument();
  expect(screen.getByText(/Entradas recebidas e despesas pagas/)).toBeInTheDocument();
  const tituloMes = screen.getByRole("heading", { level: 2 });
  expect(tituloMes).toHaveStyle({ color: "var(--c-n900)" });
  expect(screen.getByText((_, element) => element.tagName === "P" && element.textContent.includes("600,00"))).toBeInTheDocument();
  expect(screen.queryByText("Nome Interno")).not.toBeInTheDocument();
  expect(listarMapeamentosPublicos).not.toHaveBeenCalled();
});

test("Admin pode cadastrar rótulo público e reprocessar publicação", async () => {
  render(<TransparenciaPublica podeAdministrar />);
  await screen.findByRole("heading", { name: "Rótulos públicos por categoria" });
  await waitFor(() => expect(listarCategorias).toHaveBeenCalled());
  fireEvent.change(screen.getByLabelText("Categoria financeira"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Rótulo público"), { target: { value: "Receitas públicas" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar rótulo" }));
  await waitFor(() => expect(salvarMapeamentoPublico).toHaveBeenCalledWith("1", "Receitas públicas"));
  fireEvent.click(screen.getByRole("button", { name: "Reprocessar publicação" }));
  await waitFor(() => expect(publicarTransparenciaAgora).toHaveBeenCalledTimes(1));
});

test("falha na origem pública não inventa valores nem esconde erro", async () => {
  obterTransparenciaPublica.mockRejectedValueOnce(new Error("offline"));
  render(<TransparenciaPublica />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os dados públicos");
  expect(screen.queryByText("R$ 600,00")).not.toBeInTheDocument();
});
