import { definirToken } from "../src/api/cliente.js";
import { baixarCsvDoacoes, listarDoacoes } from "../src/api/doacoes.js";

const FIN = "/api/v1";
const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, blob: async () => new Blob(["csv"]) });

afterEach(() => { definirToken(null); jest.restoreAllMocks(); });

test("combina filtros, mantém paginação e autentica consulta", async () => {
  definirToken("sessao");
  global.fetch = jest.fn().mockResolvedValue(resposta({ itens: [], total: 28, pagina: 2, tamanho: 10, totais: { quantidade: 28, valorTotal: 3200 } }));
  const page = await listarDoacoes({ projeto: 14, inicio: "2026-01-01", fim: "2026-01-31", doador: "instituicao", valorMinimo: "25", valorMaximo: "500", pagamento: "PIX" }, { pagina: 2, tamanho: 10 });
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe("/api/v1/doacoes");
  expect(Object.fromEntries(url.searchParams)).toEqual({ projeto: "14", inicio: "2026-01-01", fim: "2026-01-31", doador: "instituicao", valor_minimo: "25", valor_maximo: "500", pagamento: "PIX", pagina: "2", tamanho: "10" });
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer sessao");
  expect(page.totais.valorTotal).toBe(3200);
});

test("exporta a seleção inteira pelos filtros ativos sem paginação", async () => {
  global.fetch = jest.fn().mockResolvedValue(resposta(null));
  const arquivo = await baixarCsvDoacoes({ doador: "anonimo", valorMinimo: 10, projeto: "todos" });
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe(`${FIN}/doacoes/exportar`);
  expect(Object.fromEntries(url.searchParams)).toEqual({ projeto: "todos", doador: "anonimo", valor_minimo: "10" });
  expect(url.searchParams.has("pagina")).toBe(false);
  expect(arquivo).toBeInstanceOf(Blob);
});

test("propaga negação de projeto fora do escopo", async () => {
  global.fetch = jest.fn().mockResolvedValue(resposta({ erro: { codigo: "projeto_sem_acesso", mensagem: "Sem acesso" } }, 403));
  await expect(listarDoacoes({ projeto: 999 })).rejects.toMatchObject({ status: 403, codigo: "projeto_sem_acesso" });
});
