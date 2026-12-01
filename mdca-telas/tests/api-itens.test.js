import { definirToken } from "../src/api/cliente.js";
import { baixarArquivoComprovanteItem, comprovanteDeItemValido, criarItem, editarItem, enviarComprovanteItem, listarItens, obterItem } from "../src/api/itens.js";

const FIN = "http://financeiro.test/api/v1";
const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, blob: async () => new Blob(["file"]) });
afterEach(() => { definirToken(null); jest.restoreAllMocks(); });

test("consulta itens usando filtros combináveis e paginação no servidor", async () => {
  definirToken("token");
  global.fetch = jest.fn().mockResolvedValue(resposta({ itens: [], total: 31, pagina: 2, tamanho: 20, valorTotalFiltrado: 740 }));
  const pagina = await listarItens({ pagina: 2, tamanho: 20, categoriaId: 8, projeto: 12, status: "em_uso", busca: "mesa" });
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe("/api/v1/itens");
  expect(Object.fromEntries(url.searchParams)).toEqual({ pagina: "2", tamanho: "20", categoria_id: "8", projeto: "12", status: "em_uso", busca: "mesa" });
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer token");
  expect(pagina.valorTotalFiltrado).toBe(740);
});

test("cadastro e edição preservam o valor de aquisição para o total calculado pelo servidor", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(resposta({ id: 4, valorTotal: 750 }, 201)).mockResolvedValueOnce(resposta({ id: 4, quantidade: 3, valorUnitario: 250, valorTotal: 750 }));
  const corpo = { tipo: "permanente", nome: "Notebook", categoriaId: 2, projetoId: 9, quantidade: 2, valorUnitario: 250, dataAquisicao: "2026-10-01" };
  await criarItem(corpo);
  await editarItem(4, { quantidade: 3 });
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(corpo);
  expect(fetch.mock.calls[0][1].method).toBe("POST");
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ quantidade: 3 });
  expect(fetch.mock.calls[1][0]).toBe(`${FIN}/itens/4`);
});

test.each([
  ["recibo.pdf", "application/pdf"], ["foto.jpg", "image/jpeg"], ["foto.png", "image/png"],
])("aceita comprovante %s", (nome, tipo) => {
  expect(comprovanteDeItemValido(new File(["conteudo"], nome, { type: tipo }))).toBe(true);
});

test("recusa arquivo inválido, vazio ou acima do limite sem enviar ao servidor", async () => {
  const ruim = new File(["html"], "nota.html", { type: "text/html" });
  const vazio = new File([], "nota.pdf", { type: "application/pdf" });
  const grande = new File(["x"], "nota.pdf", { type: "application/pdf" });
  Object.defineProperty(grande, "size", { value: 10 * 1024 * 1024 + 1 });
  expect(comprovanteDeItemValido(ruim)).toBe(false);
  expect(comprovanteDeItemValido(vazio)).toBe(false);
  expect(comprovanteDeItemValido(grande)).toBe(false);
  global.fetch = jest.fn();
  expect(() => enviarComprovanteItem(3, ruim)).toThrow("PDF, JPG ou PNG");
  expect(fetch).not.toHaveBeenCalled();
});

test("upload multipart e nova consulta de metadados/arquivo após recarga", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(resposta({ id: 5, comprovante: { nome: "nota.pdf" } })).mockResolvedValueOnce(resposta({ id: 5, comprovante: { nome: "nota.pdf" } })).mockResolvedValueOnce(resposta(null));
  const arquivo = new File(["pdf"], "nota.pdf", { type: "application/pdf" });
  await enviarComprovanteItem(5, arquivo);
  await obterItem(5); // a tela consulta os metadados novamente antes do download
  const blob = await baixarArquivoComprovanteItem(5);
  expect(fetch.mock.calls[0][1].body).toBeInstanceOf(FormData);
  expect(fetch.mock.calls[0][1].headers["Content-Type"]).toBeUndefined();
  expect(fetch.mock.calls[1][0]).toBe(`${FIN}/itens/5`);
  expect(fetch.mock.calls[2][0]).toBe(`${FIN}/itens/5/comprovante`);
  expect(blob).toBeInstanceOf(Blob);
});

test("nega arquivo para usuário sem acesso ao projeto", async () => {
  global.fetch = jest.fn().mockResolvedValue(resposta({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado" } }, 403));
  await expect(baixarArquivoComprovanteItem(90)).rejects.toMatchObject({ status: 403, codigo: "sem_permissao" });
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/itens/90/comprovante`);
});
