/* Regressões apontadas na revisão do PR #13: categorias fora da lista fixa,
   datas de lançamento pendente e prestação de contas pela API. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovoLancamentoModal } from "../src/features/financeiro/NovoLancamentoModal.jsx";
import { SidePanelLancamento } from "../src/features/financeiro/SidePanelLancamento.jsx";
import { LancamentosScreen } from "../src/features/financeiro/LancamentosScreen.jsx";
import { PrestacaoContasScreen } from "../src/features/financeiro/PrestacaoContasScreen.jsx";

const CATEGORIAS_DO_BANCO = { saida: ["Alimentação", "Serviços"], entrada: ["Doação PF"] };
const projetos = [{ id: 1, nome: "Projeto A" }];
const contasFinanceiras = [{ id: 11, projetoId: 1, nome: "Conta A" }];

// ------------------------------------------------------------------ categorias
test("formulário de lançamento oferece as categorias do banco", () => {
  render(<NovoLancamentoModal projetos={projetos} contasFinanceiras={contasFinanceiras} categorias={CATEGORIAS_DO_BANCO} onCancel={() => {}} onCreate={() => {}} />);
  const select = screen.getByRole("combobox", { name: "Categoria do lançamento" });
  expect(within(select).getByRole("option", { name: "Alimentação" })).toBeInTheDocument();
  expect(within(select).queryByRole("option", { name: "Material didático" })).not.toBeInTheDocument();
});

test("filtro de categoria tem as do banco e as históricas dos lançamentos", async () => {
  const user = userEvent.setup();
  const lancamentos = [
    { id: 1, dataISO: "2026-07-10", data: "10/07", descricao: "Antiga", projetoId: 1, contaFinanceiraId: 11, valor: -10, status: "Pago", rubrica: "Categoria inativada" },
  ];
  render(<LancamentosScreen lancamentos={lancamentos} projetos={projetos} contasFinanceiras={contasFinanceiras} categorias={CATEGORIAS_DO_BANCO} onOpen={() => {}} onNovo={() => {}} />);
  await user.click(screen.getByRole("button", { name: "Alterar filtros" }));
  const categoria = within(screen.getByRole("dialog", { name: "Filtrar lançamentos" })).getByLabelText("Categoria");
  for (const nome of ["Alimentação", "Doação PF", "Categoria inativada"]) {
    expect(within(categoria).getByRole("option", { name: nome })).toBeInTheDocument();
  }
});

// ------------------------------------------------------------------ datas
const pendente = {
  id: 7, dataISO: "2026-07-01", data: "01/07", vencimentoISO: "2026-08-15", descricao: "Conta de luz",
  projetoId: 1, contaFinanceiraId: 11, valor: -90, status: "A pagar",
  rubrica: "Serviços", fonteRecurso: "Doações", formaPagamento: "PIX",
};

test("editar só a descrição de um pendente preserva registro e vencimento", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(<SidePanelLancamento record={pendente} projetos={projetos} contasFinanceiras={contasFinanceiras} categorias={CATEGORIAS_DO_BANCO} podeEditar onSave={onSave} onClose={() => {}} onRequestDelete={() => {}} />);
  const descricao = screen.getByDisplayValue("Conta de luz");
  await user.clear(descricao);
  await user.type(descricao, "Conta de luz — julho");
  await user.click(screen.getByRole("button", { name: "Salvar alteração" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dataISO: "2026-07-01", vencimentoISO: "2026-08-15", data: "01/07" }));
});

test("mudar só o vencimento não mexe na data do registro", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(<SidePanelLancamento record={pendente} projetos={projetos} contasFinanceiras={contasFinanceiras} categorias={CATEGORIAS_DO_BANCO} podeEditar onSave={onSave} onClose={() => {}} onRequestDelete={() => {}} />);
  const data = screen.getByLabelText("Data do lançamento");
  expect(data).toHaveValue("2026-08-15");
  await user.clear(data);
  await user.type(data, "2026-09-20");
  await user.click(screen.getByRole("button", { name: "Salvar alteração" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dataISO: "2026-07-01", vencimentoISO: "2026-09-20" }));
});

// ------------------------------------------------------------------ prestação
test("demonstração agrupa também categoria fora da lista fixa", () => {
  const lancamentos = [{ id: 1, rubrica: "Alimentação", valor: -40 }, { id: 2, rubrica: "Alimentação", valor: -10 }];
  render(<PrestacaoContasScreen lancamentos={lancamentos} permitido onToast={() => {}} />);
  const linha = screen.getByRole("row", { name: /Alimentação/ });
  expect(within(linha).getByText("2")).toBeInTheDocument();
  expect(within(linha).getByText(/50,00/)).toBeInTheDocument();
});

test("sessão integrada mostra o relatório do servidor, não a conta local", () => {
  const relatorio = { itens: [{ rubrica: "Alimentação", tipo: "saida", registros: 3, total: -75 }], totalEntradas: 0, totalSaidas: 75, resultado: -75 };
  render(<PrestacaoContasScreen lancamentos={[{ id: 9, rubrica: "Doação PF", valor: 999 }]} relatorio={relatorio} permitido onToast={() => {}} />);
  expect(screen.getByRole("row", { name: /Alimentação/ })).toBeInTheDocument();
  expect(screen.queryByText("Doação PF")).not.toBeInTheDocument();
});

test("erro ao carregar a prestação oferece tentar de novo", async () => {
  const user = userEvent.setup();
  const onTentarNovamente = jest.fn();
  render(<PrestacaoContasScreen lancamentos={[]} relatorio={{ itens: [] }} estado="erro" onTentarNovamente={onTentarNovamente} permitido />);
  expect(screen.getByText("Não foi possível carregar a prestação de contas.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /tentar novamente/i }));
  expect(onTentarNovamente).toHaveBeenCalled();
});

test("sem acesso na sessão integrada: orienta, sem simular pedido", () => {
  render(<PrestacaoContasScreen lancamentos={[]} permitido={false} textoSemAcesso="Fale com quem administra o portal financeiro." />);
  expect(screen.getByText("Fale com quem administra o portal financeiro.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /solicitar acesso/i })).not.toBeInTheDocument();
});
