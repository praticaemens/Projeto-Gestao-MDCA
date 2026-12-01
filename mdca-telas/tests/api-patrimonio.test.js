import { definirToken } from "../src/api/cliente.js";
import { baixarRelatorioPatrimonio, consultarPatrimonio } from "../src/api/patrimonio.js";

const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, blob: async () => new Blob(["file"]) });
afterEach(() => { definirToken(null); jest.restoreAllMocks(); });

test("consulta o relatório com data e projeto usando autenticação", async () => {
  definirToken("token-patrimonio");
  global.fetch = jest.fn().mockResolvedValue(resposta({ patrimonioTotal: 1200 }));
  const dados = await consultarPatrimonio({ referencia: "2026-06-30", projeto: 9 });
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe("/api/v1/patrimonio/relatorio");
  expect(Object.fromEntries(url.searchParams)).toEqual({ referencia: "2026-06-30", projeto: "9" });
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer token-patrimonio");
  expect(dados.patrimonioTotal).toBe(1200);
});

test.each([["pdf", "patrimonio.pdf"], ["xlsx", "patrimonio.xlsx"]])("baixa exportação %s autenticada", async (formato) => {
  definirToken("token-patrimonio");
  global.fetch = jest.fn().mockResolvedValue(resposta(null));
  const arquivo = await baixarRelatorioPatrimonio(formato, { referencia: "2026-06-30", projeto: "todos" });
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe("/api/v1/patrimonio/exportacao");
  expect(Object.fromEntries(url.searchParams)).toEqual({ referencia: "2026-06-30", projeto: "todos", formato });
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer token-patrimonio");
  expect(arquivo).toBeInstanceOf(Blob);
});

test("propaga 403 e recusa formato inválido", async () => {
  global.fetch = jest.fn().mockResolvedValue(resposta({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado" } }, 403));
  await expect(consultarPatrimonio({ projeto: 99 })).rejects.toMatchObject({ status: 403 });
  expect(() => baixarRelatorioPatrimonio("csv", {})).toThrow("Formato de patrimônio inválido");
});
