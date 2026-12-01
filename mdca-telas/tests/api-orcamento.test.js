import { definirToken } from "../src/api/cliente.js";
import { avaliarExcessoOrcamento, buscarOrcamentos, criarOrcamento, editarOrcamento, listarLancamentosOrcamento, payloadAvaliacaoLancamento, valorConsumidoDoOrcamento } from "../src/api/orcamento.js";

const FIN = "http://financeiro.test/api/v1";
const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
afterEach(() => { definirToken(null); });

test("consulta comparação de projeto e ano civil", async () => {
  definirToken("token");
  global.fetch = jest.fn().mockResolvedValue(resposta([]));
  await buscarOrcamentos({ exercicio: 2026, projeto: 4 });
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/orcamentos?exercicio=2026&projeto=4`);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer token");
});

test("cria/edita limite com operações do contrato da API", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(resposta({ id: 8 }, 201)).mockResolvedValueOnce(resposta({ id: 8 }));
  const body = { projetoId: 4, exercicio: 2026, categoriaId: 9, valorPrevisto: 1000 };
  await criarOrcamento(body);
  await editarOrcamento(8, { valorPrevisto: 1200 });
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/orcamentos`);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(body);
  expect(fetch.mock.calls[1][0]).toBe(`${FIN}/orcamentos/8`);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ valorPrevisto: 1200 });
});

test("avalia excesso no servidor e normaliza dados antes do lançamento", async () => {
  const resultado = { excede: true, limite: 1000, consumoAtual: 900, consumoProposto: 1100, saldoDisponivel: 100, excedente: 100, requerConfirmacao: true };
  global.fetch = jest.fn().mockResolvedValue(resposta(resultado));
  const dados = payloadAvaliacaoLancamento({ projetoId: "4", categoriaId: "9", dataISO: "2026-03-02", valor: -200 });
  expect(dados).toEqual({ projetoId: 4, categoriaId: 9, exercicio: 2026, valor: 200 });
  expect(await avaliarExcessoOrcamento(dados)).toEqual(resultado);
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/orcamentos/avaliar-lancamento`);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(dados);
});

test("não inventa saldo para orçamento ausente e calcula 100 disponíveis de 1000/900", () => {
  expect(valorConsumidoDoOrcamento({ limite: 1000, consumo: 900 })).toBe(100);
  expect(valorConsumidoDoOrcamento({ limite: null, consumo: 0 })).toBeNull();
  expect(valorConsumidoDoOrcamento({ limite: 1000, consumo: null })).toBeNull();
});

test("drill-down recupera todas as páginas e filtra os estados elegíveis do consumo", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(resposta({ total: 2, itens: [{ id: 1, status: "Pago", valor: -900 }] })).mockResolvedValueOnce(resposta({ total: 2, itens: [{ id: 2, status: "Aguardando NF", valor: -200 }] }));
  const lancamentos = await listarLancamentosOrcamento({ projetoId: 4, categoria: "Alimentação", exercicio: 2026 });
  expect(lancamentos).toEqual([{ id: 1, status: "Pago", valor: -900 }]);
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.searchParams.get("projeto")).toBe("4");
  expect(url.searchParams.get("categoria")).toBe("Alimentação");
  expect(url.searchParams.get("inicio")).toBe("2026-01-01");
  expect(url.searchParams.get("fim")).toBe("2026-12-31");
  expect(fetch.mock.calls[1][0]).toContain("pagina=2");
});

test("erro 403 do servidor é preservado para a tela limpar dados", async () => {
  global.fetch = jest.fn().mockResolvedValue(resposta({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado" } }, 403));
  await expect(buscarOrcamentos({ exercicio: 2026, projeto: 99 })).rejects.toMatchObject({ status: 403, codigo: "sem_permissao" });
});
