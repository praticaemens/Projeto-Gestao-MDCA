import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovoLancamentoModal } from "../src/features/financeiro/NovoLancamentoModal.jsx";

const projetos = [{ id: 1, nome: "Projeto A" }, { id: 2, nome: "Projeto B" }];
const contasFinanceiras = [
  { id: 11, projetoId: 1, nome: "Conta A" },
  { id: 21, projetoId: 2, nome: "Conta B" },
];

test("valida os campos obrigatórios e cria uma saída com valor negativo", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  render(<NovoLancamentoModal projetos={projetos} contasFinanceiras={contasFinanceiras} onCancel={() => {}} onCreate={onCreate} />);

  await user.click(screen.getByRole("button", { name: "Registrar lançamento" }));
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByText("Informe um valor maior que zero.")).toBeInTheDocument();

  await user.type(screen.getByRole("textbox", { name: "Valor do lançamento" }), "120,50");
  await user.selectOptions(screen.getByRole("combobox", { name: "Categoria do lançamento" }), "Material didático");
  await user.selectOptions(screen.getByRole("combobox", { name: "Projeto do lançamento" }), "1");
  await user.selectOptions(screen.getByRole("combobox", { name: "Fonte de recursos" }), "Doações");
  await user.selectOptions(screen.getByRole("combobox", { name: "Conta financeira do lançamento" }), "11");
  await user.selectOptions(screen.getByRole("combobox", { name: "Forma de pagamento ou recebimento" }), "PIX");
  await user.click(screen.getByRole("button", { name: "Registrar lançamento" }));

  expect(onCreate).toHaveBeenCalledTimes(1);
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
    valor: -120.5, rubrica: "Material didático", projetoId: 1,
    contaFinanceiraId: 11, status: "Pago", fonteRecurso: "Doações", formaPagamento: "PIX",
  }));
});

test("o formulário de criação não oferece marcação manual de NF pendente", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  render(<NovoLancamentoModal projetos={projetos} contasFinanceiras={contasFinanceiras} onCancel={() => {}} onCreate={onCreate} />);
  expect(screen.queryByRole("checkbox", { name: "NF pendente" })).not.toBeInTheDocument();
  await user.type(screen.getByRole("textbox", { name: "Valor do lançamento" }), "150");
  await user.selectOptions(screen.getByRole("combobox", { name: "Categoria do lançamento" }), "Material didático");
  await user.selectOptions(screen.getByRole("combobox", { name: "Projeto do lançamento" }), "1");
  await user.selectOptions(screen.getByRole("combobox", { name: "Fonte de recursos" }), "Doações");
  await user.selectOptions(screen.getByRole("combobox", { name: "Conta financeira do lançamento" }), "11");
  await user.selectOptions(screen.getByRole("combobox", { name: "Forma de pagamento ou recebimento" }), "PIX");
  await user.click(screen.getByRole("button", { name: "Registrar lançamento" }));
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ status: "Pago" }));
  expect(onCreate.mock.calls[0][0]).not.toHaveProperty("nfPendente");
});

test("ao trocar o projeto exige selecionar uma conta vinculada ao novo projeto", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  render(<NovoLancamentoModal projetos={projetos} contasFinanceiras={contasFinanceiras} onCancel={() => {}} onCreate={onCreate} />);

  await user.type(screen.getByRole("textbox", { name: "Valor do lançamento" }), "50");
  await user.selectOptions(screen.getByRole("combobox", { name: "Categoria do lançamento" }), "Material didático");
  await user.selectOptions(screen.getByRole("combobox", { name: "Projeto do lançamento" }), "1");
  await user.selectOptions(screen.getByRole("combobox", { name: "Fonte de recursos" }), "Doações");
  await user.selectOptions(screen.getByRole("combobox", { name: "Conta financeira do lançamento" }), "11");
  await user.selectOptions(screen.getByRole("combobox", { name: "Forma de pagamento ou recebimento" }), "PIX");

  await user.selectOptions(screen.getByRole("combobox", { name: "Projeto do lançamento" }), "2");
  expect(screen.getByRole("combobox", { name: "Conta financeira do lançamento" })).toHaveValue("");
  await user.click(screen.getByRole("button", { name: "Registrar lançamento" }));
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByText("Selecione uma conta vinculada ao projeto.")).toBeInTheDocument();
});
