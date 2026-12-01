import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InventarioScreen } from "../src/features/financeiro/InventarioScreen.jsx";
import { listarCategorias } from "../src/api/financeiro.js";
import { baixarArquivoComprovanteItem, baixarItem, comprovanteDeItemValido, criarItem, editarItem, enviarComprovanteItem, listarItens, obterItem } from "../src/api/itens.js";

jest.mock("../src/api/financeiro.js", () => ({ listarCategorias: jest.fn() }));
jest.mock("../src/api/itens.js", () => ({
  listarItens: jest.fn(), obterItem: jest.fn(), criarItem: jest.fn(), editarItem: jest.fn(),
  enviarComprovanteItem: jest.fn(), comprovanteDeItemValido: jest.fn(() => true), baixarArquivoComprovanteItem: jest.fn(),
  baixarItem: jest.fn(),
}));

const pagina = (itens = [], total = itens.length, numero = 1) => ({ itens, total, pagina: numero, tamanho: 20, valorTotalFiltrado: itens.reduce((s, i) => s + i.valorTotal, 0) });
const item = (id, overrides = {}) => ({ id, tipo: "permanente", nome: `Item ${id}`, categoriaId: 8, categoria: "Equipamento", projetoId: 12, quantidade: 2, valorUnitario: 125, valorTotal: 250, dataAquisicao: "2026-01-10", status: "em_uso", comprovante: null, ...overrides });

beforeEach(() => {
  jest.clearAllMocks();
  listarCategorias.mockResolvedValue([{ id: 8, nome: "Equipamento", tipo: "item", ativa: true }]);
  listarItens.mockResolvedValue(pagina([item(1)], 1));
  criarItem.mockResolvedValue(item(9));
  editarItem.mockResolvedValue(item(1));
  enviarComprovanteItem.mockResolvedValue(item(9, { comprovante: { nome: "nota.pdf" } }));
  baixarItem.mockResolvedValue(item(1, { status: "baixado", tipoBaixa: "doado", motivoBaixa: "Doação", observacaoBaixa: "Entregue à escola" }));
  comprovanteDeItemValido.mockReturnValue(true);
});

test("Admin registra baixa com motivo obrigatório, observação opcional e vê os dados após recarga", async () => {
  const atualizado = item(1, { status: "baixado", tipoBaixa: "doado", dataBaixa: "2026-11-29", motivoBaixa: "Doação para escola", observacaoBaixa: "Entregue à coordenação" });
  listarItens.mockResolvedValueOnce(pagina([item(1)])).mockResolvedValue(pagina([atualizado]));
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeAdministrar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Dar baixa" }));
  await user.click(screen.getByRole("button", { name: "Confirmar baixa" }));
  expect(screen.getByText("Informe o motivo da baixa.")).toBeInTheDocument();
  expect(baixarItem).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Motivo da baixa"), "Doação para escola");
  await user.type(screen.getByLabelText("Observação da baixa"), "Entregue à coordenação");
  await user.selectOptions(screen.getByLabelText("Tipo da baixa"), "doado");
  await user.click(screen.getByRole("button", { name: "Confirmar baixa" }));
  await waitFor(() => expect(baixarItem).toHaveBeenCalledWith(1, {
    tipoBaixa: "doado", motivoBaixa: "Doação para escola", observacaoBaixa: "Entregue à coordenação",
  }));
  expect(await screen.findByText("Motivo: Doação para escola")).toBeInTheDocument();
  expect(screen.getByText("Observação: Entregue à coordenação")).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /Item 1/ })).toHaveTextContent("doado · 29/11/2026");
});

test("omitir observação envia nulo e perfil sem administração não recebe ação de baixa", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  expect(screen.queryByRole("button", { name: "Dar baixa" })).not.toBeInTheDocument();
  rerender(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeAdministrar />);
  await user.click(await screen.findByRole("button", { name: "Dar baixa" }));
  await user.type(screen.getByLabelText("Motivo da baixa"), "Descarte");
  await user.click(screen.getByRole("button", { name: "Confirmar baixa" }));
  await waitFor(() => expect(baixarItem).toHaveBeenCalledWith(1, { tipoBaixa: "descartado", motivoBaixa: "Descarte", observacaoBaixa: null }));
});

test("baixa negada com 403 informa a recusa sem registrar sucesso", async () => {
  baixarItem.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeAdministrar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Dar baixa" }));
  await user.type(screen.getByLabelText("Motivo da baixa"), "Baixa de teste");
  await user.click(screen.getByRole("button", { name: "Confirmar baixa" }));
  expect(await screen.findByText("Você não tem permissão para baixar este item.")).toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Registrar baixa · Item 1" })).toBeInTheDocument();
});

test("combina categoria/projeto/status/busca e mantém paginação do servidor", async () => {
  listarItens.mockResolvedValue(pagina([item(2)], 21, 1));
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 2");
  await user.selectOptions(screen.getByLabelText("Filtrar por categoria"), "8");
  await user.selectOptions(screen.getByLabelText("Filtrar por projeto"), "12");
  await user.selectOptions(screen.getByLabelText("Filtrar por situação"), "em_uso");
  await user.type(screen.getByRole("textbox", { name: "Buscar item" }), "mesa");
  await waitFor(() => expect(listarItens).toHaveBeenLastCalledWith(expect.objectContaining({ categoriaId: "8", projeto: "12", status: "em_uso", busca: "mesa", pagina: 1, tamanho: 20 })));
  expect(screen.getByText(/Total filtrado/)).toHaveTextContent("250,00");
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  await waitFor(() => expect(listarItens).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 })));
});

test("cadastra com projeto permitido e mostra aquisição total calculada", async () => {
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.selectOptions(screen.getByLabelText("Projeto do item"), "12");
  await user.type(screen.getByLabelText("Nome do item"), "Monitor");
  await user.clear(screen.getByLabelText("Quantidade do item"));
  await user.type(screen.getByLabelText("Quantidade do item"), "3");
  await user.type(screen.getByLabelText("Valor unitário do item"), "125");
  expect(screen.getByText(/Valor total de aquisição/)).toHaveTextContent("375,00");
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(criarItem).toHaveBeenCalledWith(expect.objectContaining({ nome: "Monitor", categoriaId: 8, projetoId: 12, quantidade: 3, valorUnitario: 125 })));
});

test("edita item existente por PATCH", async () => {
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Editar" }));
  await user.clear(screen.getByLabelText("Nome do item"));
  await user.type(screen.getByLabelText("Nome do item"), "Item alterado");
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(editarItem).toHaveBeenCalledWith(1, expect.objectContaining({ nome: "Item alterado" })));
});

test("403 limpa a página e não deixa linhas antigas visíveis", async () => {
  listarItens.mockResolvedValueOnce(pagina([item(1)])).mockRejectedValueOnce(Object.assign(new Error("Acesso negado"), { status: 403 }));
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.selectOptions(screen.getByLabelText("Filtrar por projeto"), "12");
  expect(await screen.findByText(/Acesso negado ao inventário/)).toBeInTheDocument();
  expect(screen.queryByText("Item 1")).not.toBeInTheDocument();
});

test("envia comprovante PDF válido após gravar e recarrega a listagem", async () => {
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.type(screen.getByLabelText("Nome do item"), "Câmera");
  await user.type(screen.getByLabelText("Valor unitário do item"), "500");
  const arquivo = new File(["pdf"], "nota.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Comprovante do item"), { target: { files: [arquivo] } });
  const consultasAntesDeSalvar = listarItens.mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(enviarComprovanteItem).toHaveBeenCalledWith(9, arquivo));
  await waitFor(() => expect(listarItens.mock.calls.length).toBe(consultasAntesDeSalvar + 1));
});

test.each([
  ["nota.jpg", "image/jpeg"],
  ["nota.png", "image/png"],
])("envia comprovante de imagem válido %s pelo fluxo da tela", async (nome, tipo) => {
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.type(screen.getByLabelText("Nome do item"), "Foto do item");
  await user.type(screen.getByLabelText("Valor unitário do item"), "25");
  const arquivo = new File(["imagem"], nome, { type: tipo });
  fireEvent.change(screen.getByLabelText("Comprovante do item"), { target: { files: [arquivo] } });
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(enviarComprovanteItem).toHaveBeenCalledWith(9, arquivo));
});

test("rejeita comprovante inválido no formulário e não envia arquivo", async () => {
  const user = userEvent.setup();
  comprovanteDeItemValido.mockReturnValue(false);
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.type(screen.getByLabelText("Nome do item"), "Comprovante inválido");
  await user.type(screen.getByLabelText("Valor unitário do item"), "25");
  fireEvent.change(screen.getByLabelText("Comprovante do item"), { target: { files: [new File(["html"], "nota.html", { type: "text/html" })] } });
  expect(screen.getByText("Escolha PDF, JPG ou PNG de até 10 MB.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(criarItem).toHaveBeenCalled());
  expect(enviarComprovanteItem).not.toHaveBeenCalled();
});

test("consulta novamente o comprovante antes do download, mesmo com a tela reaberta", async () => {
  const user = userEvent.setup();
  listarItens.mockResolvedValue(pagina([item(6, { comprovante: { nome: "cupom.png" } })]));
  obterItem.mockResolvedValue(item(6, { comprovante: { nome: "cupom.png" } }));
  baixarArquivoComprovanteItem.mockResolvedValue(new Blob(["png"]));
  const criarUrlOriginal = URL.createObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:cupom");
  const clique = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} />);
  await screen.findByText("Item 6");
  await user.click(screen.getByRole("button", { name: "Abrir" }));
  await waitFor(() => expect(obterItem).toHaveBeenCalledWith(6));
  expect(baixarArquivoComprovanteItem).toHaveBeenCalledWith(6);
  expect(clique).toHaveBeenCalled();
  URL.createObjectURL = criarUrlOriginal;
  clique.mockRestore();
});

test("403 na consulta do comprovante remove os dados do projeto da tela", async () => {
  const user = userEvent.setup();
  listarItens.mockResolvedValue(pagina([item(7, { comprovante: { nome: "nota.pdf" } })]));
  obterItem.mockRejectedValue(Object.assign(new Error("Acesso negado"), { status: 403 }));
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} />);
  await screen.findByText("Item 7");
  await user.click(screen.getByRole("button", { name: "Abrir" }));
  expect(await screen.findByText(/Acesso negado ao inventário/)).toBeInTheDocument();
  expect(screen.queryByText("Item 7")).not.toBeInTheDocument();
  expect(baixarArquivoComprovanteItem).not.toHaveBeenCalled();
});

test("exibe orientação sobre saldo, permite vincular lançamento de saída do projeto e indica vínculo na tabela", async () => {
  const user = userEvent.setup();
  const lancamentos = [
    { id: 41, projetoId: 12, data: "10/01", descricao: "Compra de notebooks", valor: -1500 },
    { id: 42, projetoId: 12, data: "11/01", descricao: "Doação recebida", valor: 2000 },
    { id: 43, projetoId: 99, data: "12/01", descricao: "Saída outro projeto", valor: -300 },
  ];
  listarItens.mockResolvedValue(pagina([item(1, { lancamentoId: 41 })]));
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} lancamentos={lancamentos} podeLancar />);
  expect(await screen.findByText("Lançamento #41")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  expect(screen.getByText(/não altera o saldo das contas financeiras/i)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.selectOptions(screen.getByLabelText("Projeto do item"), "12");
  const selectLancamento = screen.getByLabelText("Lançamento vinculado");
  expect(selectLancamento).toHaveTextContent("#41");
  expect(selectLancamento).not.toHaveTextContent("#42");
  expect(selectLancamento).not.toHaveTextContent("#43");
  await user.selectOptions(selectLancamento, "41");
  await user.type(screen.getByLabelText("Nome do item"), "Notebook");
  await user.type(screen.getByLabelText("Valor unitário do item"), "1500");
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(criarItem).toHaveBeenCalledWith(expect.objectContaining({ nome: "Notebook", lancamentoId: 41 })));
});

test("cadastra item sem vínculo financeiro enviando lancamentoId nulo", async () => {
  const user = userEvent.setup();
  render(<InventarioScreen projetos={[{ id: 12, nome: "Projeto A" }]} lancamentos={[{ id: 41, projetoId: 12, data: "10/01", descricao: "Compra", valor: -100 }]} podeLancar />);
  await screen.findByText("Item 1");
  await user.click(screen.getByRole("button", { name: "Cadastrar item" }));
  await user.selectOptions(screen.getByLabelText("Categoria do item"), "8");
  await user.type(screen.getByLabelText("Nome do item"), "Mesa doada");
  await user.type(screen.getByLabelText("Valor unitário do item"), "0");
  await user.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(criarItem).toHaveBeenCalledWith(expect.objectContaining({ nome: "Mesa doada", lancamentoId: null })));
});

