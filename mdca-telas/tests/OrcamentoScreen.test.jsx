import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrcamentoScreen, AlertaExcessoOrcamento } from "../src/features/financeiro/OrcamentoScreen.jsx";
import { listarCategorias } from "../src/api/financeiro.js";
import { buscarOrcamentos, criarOrcamento, editarOrcamento, listarLancamentosOrcamento } from "../src/api/orcamento.js";

jest.mock("../src/api/financeiro.js", () => ({ listarCategorias: jest.fn() }));
jest.mock("../src/api/orcamento.js", () => ({
  buscarOrcamentos: jest.fn(), criarOrcamento: jest.fn(), editarOrcamento: jest.fn(),
  avaliarExcessoOrcamento: jest.fn(), payloadAvaliacaoLancamento: jest.fn((dados) => ({ projetoId: Number(dados.projetoId), categoriaId: Number(dados.categoriaId), exercicio: Number(dados.dataISO.slice(0, 4)), valor: Math.abs(Number(dados.valor)) })),
  listarLancamentosOrcamento: jest.fn(),
}));

const itens = [
  { id: 1, projetoId: 2, projeto: "Projeto A", exercicio: 2026, categoriaId: 8, categoria: "Alimentação", limite: 1000, consumo: 900, saldoDisponivel: 100, valorExcedente: 0, estado: "normal" },
  { id: 2, projetoId: 2, projeto: "Projeto A", exercicio: 2026, categoriaId: 9, categoria: "Transporte", limite: 500, consumo: 650, saldoDisponivel: -150, valorExcedente: 150, estado: "excedido" },
  { id: null, projetoId: 2, projeto: "Projeto A", exercicio: 2026, categoriaId: 10, categoria: "Serviços", limite: null, consumo: 0, saldoDisponivel: null, valorExcedente: 0, estado: "sem_orcamento" },
  { id: 3, projetoId: 2, projeto: "Projeto A", exercicio: 2026, categoriaId: 11, categoria: "Material", limite: 100, consumo: 0, saldoDisponivel: 100, valorExcedente: 0, estado: "sem_movimento" },
];
beforeEach(() => {
  listarCategorias.mockResolvedValue([{ id: 8, nome: "Alimentação", tipo: "saida", ativa: true }, { id: 9, nome: "Transporte", tipo: "saida", ativa: true }]);
  buscarOrcamentos.mockResolvedValue(itens);
  criarOrcamento.mockResolvedValue({ id: 9 });
  editarOrcamento.mockResolvedValue({ id: 1 });
});

test("mostra estados sem orçamento/sem movimento, valores e filtra por ano/projeto", async () => {
  const user = userEvent.setup();
  render(<OrcamentoScreen projetos={[{ id: 2, nome: "Projeto A" }]} podeEditar />);
  expect(await screen.findByText("Alimentação")).toBeInTheDocument();
  expect(screen.getByText("Limite excedido")).toBeInTheDocument();
  expect(screen.getByText("Sem orçamento")).toBeInTheDocument();
  expect(screen.getByText("Sem movimento")).toBeInTheDocument();
  expect(screen.getAllByText(/100,00/).length).toBeGreaterThan(0);
  await user.selectOptions(screen.getByLabelText("Exercício do orçamento"), "2025");
  await waitFor(() => expect(buscarOrcamentos).toHaveBeenLastCalledWith({ exercicio: 2025, projeto: "2" }));
});

test("cria novo limite e atualiza limite existente por categoria", async () => {
  const user = userEvent.setup();
  render(<OrcamentoScreen projetos={[{ id: 2, nome: "Projeto A" }]} podeEditar />);
  await screen.findByText("Alimentação");
  await user.click(screen.getByRole("button", { name: "Novo limite" }));
  await user.selectOptions(screen.getByLabelText("Categoria de orçamento"), "8");
  await user.type(screen.getByLabelText("Valor do limite anual"), "1000");
  await user.click(screen.getByRole("button", { name: "Salvar limite" }));
  await waitFor(() => expect(criarOrcamento).toHaveBeenCalledWith(expect.objectContaining({ projetoId: 2, exercicio: expect.any(Number), categoriaId: 8, valorPrevisto: 1000 })));
  await user.click(screen.getAllByRole("button", { name: "Editar limite" })[0]);
  await user.clear(screen.getByLabelText("Valor do limite anual"));
  await user.type(screen.getByLabelText("Valor do limite anual"), "1200");
  await user.click(screen.getByRole("button", { name: "Salvar limite" }));
  await waitFor(() => expect(editarOrcamento).toHaveBeenCalledWith(1, { valorPrevisto: 1200 }));
});

test("detalhe da categoria concilia lançamentos filtrados com o consumo da API", async () => {
  listarLancamentosOrcamento.mockResolvedValue([{ id: 1, dataISO: "2026-05-01", descricao: "Compra", status: "Pago", valor: -900 }]);
  const user = userEvent.setup();
  render(<OrcamentoScreen projetos={[{ id: 2, nome: "Projeto A" }]} />);
  await screen.findByText("Alimentação");
  await user.click(screen.getAllByRole("button", { name: "Detalhar" })[0]);
  expect(await screen.findByRole("table", { name: "Lançamentos do orçamento" })).toHaveTextContent("Compra");
  expect(listarLancamentosOrcamento).toHaveBeenCalledWith({ projetoId: 2, categoria: "Alimentação", exercicio: expect.any(Number) });
  expect(screen.getByText(/consumo do orçamento: R\$ 900,00|consumo do orçamento: R\$ 900,00/i)).toBeInTheDocument();
});

test("modal de confirmação oferece ação explícita e cancelar não confirma", async () => {
  const avaliar = { excede: true, limite: 1000, consumoAtual: 900, consumoProposto: 1100, saldoDisponivel: 100, excedente: 100, requerConfirmacao: true };
  const confirmar = jest.fn();
  const cancelar = jest.fn();
  const user = userEvent.setup();
  render(<AlertaExcessoOrcamento avaliacao={avaliar} onCancel={cancelar} onConfirm={confirmar} />);
  expect(screen.getByRole("dialog", { name: "Lançamento acima do orçamento" })).toBeInTheDocument();
  expect(screen.getByText(/excede o saldo em R\$ 100,00|excede o saldo em R\$ 100,00/i)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(cancelar).toHaveBeenCalledTimes(1);
  expect(confirmar).not.toHaveBeenCalled();
});

test("usuário confirma excedente em botão separado", async () => {
  const user = userEvent.setup();
  const confirmar = jest.fn();
  render(<AlertaExcessoOrcamento avaliacao={{ excede: true, limite: 1000, consumoAtual: 900, excedente: 100, requerConfirmacao: true }} onCancel={() => {}} onConfirm={confirmar} />);
  await user.click(screen.getByRole("button", { name: "Confirmar gasto excedente" }));
  expect(confirmar).toHaveBeenCalledTimes(1);
});

test("resposta 403 limpa orçamento anterior", async () => {
  buscarOrcamentos.mockResolvedValueOnce(itens).mockRejectedValueOnce(Object.assign(new Error("Acesso negado"), { status: 403 }));
  const user = userEvent.setup();
  render(<OrcamentoScreen projetos={[{ id: 2, nome: "Projeto A" }]} />);
  await screen.findByText("Alimentação");
  await user.selectOptions(screen.getByLabelText("Projeto do orçamento"), "");
  expect(await screen.findByText(/Acesso negado ao orçamento/)).toBeInTheDocument();
  expect(screen.queryByText("Alimentação")).not.toBeInTheDocument();
});

test("botão Novo limite permanece visível, desabilitado e com tooltip quando filtro está em todos os projetos", async () => {
  const user = userEvent.setup();
  render(<OrcamentoScreen projetos={[{ id: 2, nome: "Projeto A" }]} podeEditar />);
  await screen.findByText("Alimentação");
  await user.selectOptions(screen.getByLabelText("Projeto do orçamento"), "");
  const botao = screen.getByRole("button", { name: "Novo limite" });
  expect(botao).toBeDisabled();
  expect(botao).toHaveAttribute("title", expect.stringMatching(/Selecione um projeto/i));
});

