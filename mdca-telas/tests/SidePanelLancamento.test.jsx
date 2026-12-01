import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SidePanelLancamento } from "../src/features/financeiro/SidePanelLancamento.jsx";

const record = {
  id: 1, dataISO: "2026-07-10", data: "10/07", descricao: "Material para oficina",
  projetoId: 1, contaFinanceiraId: 11, valor: -100, status: "Pago",
  rubrica: "Material didático", fonteRecurso: "Doações", formaPagamento: "PIX",
};
const props = {
  record, projetos: [{ id: 1, nome: "Projeto A" }],
  contasFinanceiras: [{ id: 11, projetoId: 1, nome: "Conta A" }],
  onClose: () => {}, onRequestDelete: () => {},
};

test("salva a edição mantendo o sinal de saída e os dados vinculados", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(<SidePanelLancamento {...props} podeEditar onSave={onSave} />);

  const valor = screen.getByDisplayValue("100");
  await user.clear(valor);
  await user.type(valor, "150,25");
  await user.click(screen.getByRole("button", { name: "Salvar alteração" }));

  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    id: 1, valor: -150.25, projetoId: 1, contaFinanceiraId: 11, rubrica: "Material didático",
  }));
});

test("impede a edição quando o usuário não tem permissão", () => {
  render(<SidePanelLancamento {...props} podeEditar={false} onSave={() => {}} />);
  expect(screen.getByDisplayValue("100")).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Salvar alteração" })).not.toBeInTheDocument();
});

test("o detalhe não oferece marcação manual de NF pendente", () => {
  render(<SidePanelLancamento {...props} record={{ ...record, nfPendente: true }} podeEditar onSave={() => {}} />);
  expect(screen.queryByRole("checkbox", { name: "NF pendente" })).not.toBeInTheDocument();
});
