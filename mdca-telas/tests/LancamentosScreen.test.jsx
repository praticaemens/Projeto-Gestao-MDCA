import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LancamentosScreen } from "../src/features/financeiro/LancamentosScreen.jsx";

const lancamentos = [
  { id: 1, dataISO: "2026-07-10", data: "10/07", descricao: "Compra de material", projetoId: 1, contaFinanceiraId: 11, valor: -100, status: "Pago", rubrica: "Material didático" },
  { id: 2, dataISO: "2026-07-11", data: "11/07", descricao: "Doação recebida", projetoId: 1, contaFinanceiraId: 11, valor: 200, status: "Recebido", rubrica: "Doação PF" },
];

test("aplica o filtro de tipo à lista de lançamentos", async () => {
  const user = userEvent.setup();
  render(<LancamentosScreen lancamentos={lancamentos} projetos={[{ id: 1, nome: "Projeto A" }]}
    contasFinanceiras={[{ id: 11, projetoId: 1, nome: "Conta A" }]} onOpen={() => {}} onNovo={() => {}} onToast={() => {}} />);

  expect(await screen.findByText("Compra de material")).toBeInTheDocument();
  expect(screen.getByText("Doação recebida")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Alterar filtros" }));
  const modal = within(screen.getByRole("dialog", { name: "Filtrar lançamentos" }));
  await user.selectOptions(modal.getByLabelText("Tipo"), "saida");
  await user.click(modal.getByRole("button", { name: "Aplicar filtros" }));

  expect(screen.getByText("Compra de material")).toBeInTheDocument();
  expect(screen.queryByText("Doação recebida")).not.toBeInTheDocument();
});

test("exibe valores negativos com sinal após R$ e sem espaço duplicado", async () => {
  render(<LancamentosScreen lancamentos={lancamentos} projetos={[{ id: 1, nome: "Projeto A" }]}
    contasFinanceiras={[{ id: 11, projetoId: 1, nome: "Conta A" }]} onOpen={() => {}} onNovo={() => {}} onToast={() => {}} />);

  expect(await screen.findByText("R$ -100,00")).toBeInTheDocument();
  expect(screen.getByText("R$ +200,00")).toBeInTheDocument();
});

