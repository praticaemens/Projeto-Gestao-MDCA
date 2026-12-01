import { definirToken } from "../src/api/cliente.js";
import { listarMapeamentosPublicos, obterTransparenciaPublica, publicarTransparenciaAgora, removerMapeamentoPublico, salvarMapeamentoPublico } from "../src/api/transparencia.js";

const BASE = "http://financeiro.test/api/v1/transparencia";
const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
afterEach(() => { definirToken(null); jest.restoreAllMocks(); });

test("origem pública é consultada sem incluir bearer token", async () => {
  definirToken("token-privado");
  global.fetch = jest.fn().mockResolvedValue(resposta({ meses: [] }));
  await obterTransparenciaPublica();
  expect(fetch.mock.calls[0][0]).toBe(`${BASE}/publica`);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

test("gestão de mapeamentos usa operações autenticadas e rótulo aprovado", async () => {
  definirToken("token-admin");
  global.fetch = jest.fn()
    .mockResolvedValueOnce(resposta([]))
    .mockResolvedValueOnce(resposta({ categoriaId: 8, rotuloPublico: "Despesas" }))
    .mockResolvedValueOnce(resposta(null, 204))
    .mockResolvedValueOnce(resposta({ mesesProcessados: 3 }));
  await listarMapeamentosPublicos();
  await salvarMapeamentoPublico(8, "Despesas");
  await removerMapeamentoPublico(8);
  await publicarTransparenciaAgora();
  expect(fetch.mock.calls.map(([url, options = {}]) => [url, options.method ?? "GET"])).toEqual([
    [`${BASE}/categorias`, "GET"],
    [`${BASE}/categorias/8`, "PUT"],
    [`${BASE}/categorias/8`, "DELETE"],
    [`${BASE}/publicar`, "POST"],
  ]);
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer token-admin");
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ rotuloPublico: "Despesas" });
});
