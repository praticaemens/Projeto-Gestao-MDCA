import { aoExpirarSessao, definirToken, ErroDaApi, mensagemDeErro } from "../src/api/cliente.js";
import * as api from "../src/api/financeiro.js";

const FIN = "http://financeiro.test/api/v1";
const PES = "http://pessoas.test/api/v1";
const json = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, blob: async () => new Blob() });

const EU = { id: 2, nome: "Carlos", email: "c@x.test", papeis: ["admin"], papelFinanceiro: null, permissoes: { ver: true, lancar: true, prestacaoContas: true, administrar: true } };
const NOVO = { valor: -150.5, dataISO: "2026-07-03", descricao: "Kit", rubrica: "Serviços", status: "Pago", projetoId: 1, contaFinanceiraId: 3, fonteRecurso: "Doações", formaPagamento: "PIX", contato: "", observacoes: "" };

function rotas(mapa) {
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    const chave = `${opcoes.method ?? "GET"} ${url.split("?")[0]}`;
    if (!(chave in mapa)) throw new Error(`rota inesperada: ${chave}`);
    const resposta = mapa[chave];
    return typeof resposta === "function" ? resposta(url, opcoes) : resposta;
  });
}

afterEach(() => { definirToken(null); aoExpirarSessao(null); });

test("login usa pessoas, e o resto vai ao financeiro com o token", async () => {
  rotas({
    [`POST ${PES}/auth/login`]: json({ token: "abc", usuario: {} }),
    [`GET ${FIN}/auth/eu`]: json(EU),
    [`GET ${FIN}/projetos`]: json([{ id: 1, nome: "P", tipo: "x", ativo: true }]),
    [`GET ${FIN}/contas-financeiras`]: json([{ id: 3, projetoId: 1, nome: "Caixa", ativa: true }]),
    [`GET ${FIN}/lancamentos`]: json({ itens: [{ id: 9 }], total: 1, pagina: 1, tamanho: 500 }),
  });
  const carga = await api.entrar(" c@x.test ", "s");

  const [, login] = fetch.mock.calls[0];
  expect(login.headers.Authorization).toBeUndefined();
  expect(JSON.parse(login.body).email).toBe("c@x.test");
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer abc");
  expect(carga.usuario).toMatchObject({ id: 2, acessos: ["financeiro"], projetos: [1] });
  expect(carga.projetos[0]).toMatchObject({ status: "Em andamento", coordenador: "—" });
  expect(carga.lancamentos).toEqual([{ id: 9 }]);
});

test("busca todas as páginas de lançamentos", async () => {
  const paginas = [];
  rotas({
    [`POST ${PES}/auth/login`]: json({ token: "abc" }),
    [`GET ${FIN}/auth/eu`]: json(EU),
    [`GET ${FIN}/projetos`]: json([]),
    [`GET ${FIN}/contas-financeiras`]: json([]),
    [`GET ${FIN}/lancamentos`]: (url) => {
      const pagina = Number(new URL(url).searchParams.get("pagina"));
      paginas.push(pagina);
      return json({ itens: pagina === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }], total: 3, pagina, tamanho: 2 });
    },
  });
  const carga = await api.entrar("c@x.test", "s");
  expect(paginas).toEqual([1, 2]);
  expect(carga.lancamentos.map((l) => l.id)).toEqual([1, 2, 3]);
});

test("conta sem acesso ao portal não entra e não fica com token", async () => {
  rotas({
    [`POST ${PES}/auth/login`]: json({ token: "abc" }),
    [`GET ${FIN}/auth/eu`]: json({ ...EU, permissoes: { ...EU.permissoes, ver: false } }),
  });
  await expect(api.entrar("c@x.test", "s")).rejects.toMatchObject({ status: 403 });
  rotas({ [`POST ${FIN}/lancamentos`]: json({ id: 1 }, 201) });
  await api.criarLancamento(NOVO);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

test("erro do servidor chega com o motivo do campo", async () => {
  rotas({
    [`POST ${FIN}/lancamentos`]: json({ erro: { codigo: "dados_invalidos", mensagem: "Confira", detalhes: [{ campo: "contaFinanceiraId", erro: "Selecione uma conta vinculada ao projeto." }] } }, 422),
  });
  const erro = await api.criarLancamento(NOVO).catch((e) => e);
  expect(erro).toBeInstanceOf(ErroDaApi);
  expect(erro.codigo).toBe("dados_invalidos");
  expect(mensagemDeErro(erro)).toBe("Selecione uma conta vinculada ao projeto.");
});

test("401 derruba a sessão", async () => {
  const perdeu = jest.fn();
  aoExpirarSessao(perdeu);
  definirToken("velho");
  rotas({ [`DELETE ${FIN}/lancamentos/1`]: json({ erro: { codigo: "nao_autenticado", mensagem: "Faca login" } }, 401) });
  await expect(api.excluirLancamento(1)).rejects.toMatchObject({ status: 401 });
  expect(perdeu).toHaveBeenCalled();
});

test("rede fora vira mensagem amigável", async () => {
  global.fetch = jest.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(api.excluirLancamento(1)).rejects.toMatchObject({ codigo: "rede_indisponivel" });
});

test("comprovante vai depois do lançamento; falha nele não perde o lançamento", async () => {
  const arquivo = new File(["x"], "nf.pdf", { type: "application/pdf" });
  rotas({
    [`POST ${FIN}/lancamentos`]: json({ id: 7 }, 201),
    [`PUT ${FIN}/lancamentos/7/comprovante`]: (_, opcoes) => {
      expect(opcoes.body).toBeInstanceOf(FormData);
      expect(opcoes.headers["Content-Type"]).toBeUndefined();
      return json({ erro: { codigo: "dados_invalidos", mensagem: "Arquivo ruim" } }, 422);
    },
  });
  const { lancamento, erroComprovante } = await api.criarLancamento({ ...NOVO, comprovante: arquivo });
  expect(lancamento.id).toBe(7);
  expect(erroComprovante.message).toBe("Arquivo ruim");
});

test("salvar sem comprovante remove o que estava no servidor", async () => {
  rotas({
    [`PATCH ${FIN}/lancamentos/7`]: json({ id: 7 }),
    [`DELETE ${FIN}/lancamentos/7/comprovante`]: json({ id: 7, comprovante: null }),
  });
  const { lancamento } = await api.salvarLancamento({ ...NOVO, id: 7, comprovante: null }, { id: 7, comprovante: { nome: "nf.pdf" } });
  expect(lancamento.comprovante).toBeNull();
});

test("manter o comprovante salvo não reenvia nada", async () => {
  rotas({ [`PATCH ${FIN}/lancamentos/7`]: json({ id: 7 }) });
  const meta = { nome: "nf.pdf" };
  await api.salvarLancamento({ ...NOVO, id: 7, comprovante: meta }, { id: 7, comprovante: meta });
  expect(fetch).toHaveBeenCalledTimes(1);
  const corpo = JSON.parse(fetch.mock.calls[0][1].body);
  expect(corpo.valor).toBe(-150.5);
  expect(corpo).not.toHaveProperty("comprovante");
});

test("financeiro geral sem conta ganha as duas contas padrão", async () => {
  const nomes = [];
  rotas({
    [`POST ${FIN}/contas-financeiras`]: (_, opcoes) => {
      nomes.push(JSON.parse(opcoes.body).nome);
      return json({ id: nomes.length, projetoId: null, nome: nomes.at(-1) }, 201);
    },
  });
  const contas = await api.criarContasPadrao(null);
  expect(contas).toHaveLength(2);
  expect(nomes[0]).toContain("Financeiro geral");
});
