import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrestacaoContasScreen } from "../src/features/financeiro/PrestacaoContasScreen.jsx";

const lancamentos = [
  { id: 1, rubrica: "Doação PF", valor: 120 },
  { id: 2, rubrica: "Doação PF", valor: 80 },
  { id: 3, rubrica: "Material didático", valor: -50 },
];

test("bloqueia o relatório e permite solicitar acesso", async () => {
  const user = userEvent.setup();
  const onSolicitar = jest.fn();
  render(<PrestacaoContasScreen lancamentos={lancamentos} permitido={false} onSolicitar={onSolicitar} solicitado={false} />);

  expect(screen.queryByText("Doação PF")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /solicitar acesso/i }));
  expect(onSolicitar).toHaveBeenCalledTimes(1);
});

test("mostra totais agrupados por rubrica para quem tem acesso", () => {
  render(<PrestacaoContasScreen lancamentos={lancamentos} permitido onToast={() => {}} />);

  const linhaDoacao = screen.getByRole("row", { name: /Doação PF/ });
  expect(within(linhaDoacao).getByText("2")).toBeInTheDocument();
  expect(within(linhaDoacao).getByText(/200,00/)).toBeInTheDocument();
  const linhaMaterial = screen.getByRole("row", { name: /Material didático/ });
  expect(within(linhaMaterial).getByText(/50,00/)).toBeInTheDocument();
});
