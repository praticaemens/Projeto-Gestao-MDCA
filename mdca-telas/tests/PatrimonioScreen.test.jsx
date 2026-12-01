import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PatrimonioScreen } from "../src/features/financeiro/PatrimonioScreen.jsx";
import { baixarRelatorioPatrimonio, consultarPatrimonio } from "../src/api/patrimonio.js";

jest.mock("../src/api/patrimonio.js", () => ({
  consultarPatrimonio: jest.fn(), baixarRelatorioPatrimonio: jest.fn(),
}));

const relatorio = {
  referencia: "2026-06-30", geradoEm: "2026-07-01T10:00:00-03:00", saldoContas: 600,
  valorItensPermanentesAquisicao: 600, patrimonioTotal: 1200,
  itens: [{ id: 10, nome: "Mesa", categoria: "Móveis", quantidade: 2, dataAquisicao: "2026-06-01", valorTotal: 600 }],
  saldos: [{ contaId: 2, conta: "Conta do projeto", saldo: 600 }],
};

beforeEach(() => {
  jest.clearAllMocks();
  consultarPatrimonio.mockResolvedValue(relatorio);
  baixarRelatorioPatrimonio.mockResolvedValue(new Blob(["arquivo"]));
});

test("consulta por referência, mostra valor de aquisição e permite baixar PDF/XLSX", async () => {
  const user = userEvent.setup();
  const clique = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const originalCreateObjectUrl = URL.createObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:patrimonio");
  render(<PatrimonioScreen projetos={[{ id: 9, nome: "Projeto A" }]} />);
  await screen.findByText("Mesa");
  expect(screen.getAllByText(/600,00/).length).toBeGreaterThan(0);
  expect(screen.getByText(/1\.200,00/)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Projeto do patrimônio"), "9");
  await waitFor(() => expect(consultarPatrimonio).toHaveBeenLastCalledWith(expect.objectContaining({ projeto: "9" })));
  await user.click(screen.getByRole("button", { name: "PDF" }));
  await waitFor(() => expect(baixarRelatorioPatrimonio).toHaveBeenCalledWith("pdf", expect.objectContaining({ projeto: "9" })));
  await user.click(screen.getByRole("button", { name: "XLSX" }));
  await waitFor(() => expect(baixarRelatorioPatrimonio).toHaveBeenCalledWith("xlsx", expect.objectContaining({ projeto: "9" })));
  expect(clique).toHaveBeenCalledTimes(2);
  URL.createObjectURL = originalCreateObjectUrl;
  clique.mockRestore();
});

test("403 remove valores anteriores da consulta patrimonial", async () => {
  consultarPatrimonio.mockResolvedValueOnce(relatorio).mockRejectedValueOnce(Object.assign(new Error("Acesso negado"), { status: 403 }));
  render(<PatrimonioScreen projetos={[{ id: 9, nome: "Projeto A" }]} />);
  await screen.findByText("Mesa");
  fireEvent.change(screen.getByLabelText("Projeto do patrimônio"), { target: { value: "9" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso a esse projeto.");
  expect(screen.queryByText("Mesa")).not.toBeInTheDocument();
  expect(screen.queryByText(/1\.200,00/)).not.toBeInTheDocument();
});
