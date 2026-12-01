import { aoExpirarSessao, definirToken, ErroDaApi, mensagemDeErro } from "../src/api/cliente.js";
import * as api from "../src/api/financeiro.js";

const FIN = "http://financeiro.test/api/v1";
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

test("carga do financeiro usa o token do login de pessoas", async () => {
  definirToken("abc");
  rotas({
    [`GET ${FIN}/auth/eu`]: json(EU),
    [`GET ${FIN}/contas-financeiras`]: json([{ id: 3, projetoId: 1, nome: "Caixa", ativa: true }]),
    [`GET ${FIN}/lancamentos`]: json({ itens: [{ id: 9 }], total: 1, pagina: 1, tamanho: 500 }),
    [`GET ${FIN}/opcoes`]: json({ categorias: { saida: ["Alimentação"], entrada: ["Doação PF"] } }),
    [`GET ${FIN}/projetos`]: json([{ id: 1, nome: "Projeto A" }]),
  });
  const carga = await api.carregar();

  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer abc");
  expect(fetch.mock.calls.some(([url]) => url === `${FIN}/projetos?apenas_ativos=false`)).toBe(true);
  expect(carga.permissoes.lancar).toBe(true);
  expect(carga.lancamentos).toEqual([{ id: 9 }]);
  expect(carga.categorias.saida).toEqual(["Alimentação"]);
  expect(carga.projetos).toEqual([{ id: 1, nome: "Projeto A" }]);
  expect(carga.categoriasDetalhe).toBeUndefined();
});

test("busca todas as páginas de lançamentos", async () => {
  definirToken("abc");
  const paginas = [];
  rotas({
    [`GET ${FIN}/auth/eu`]: json(EU),
    [`GET ${FIN}/contas-financeiras`]: json([]),
    [`GET ${FIN}/lancamentos`]: (url) => {
      const pagina = Number(new URL(url).searchParams.get("pagina"));
      paginas.push(pagina);
      return json({ itens: pagina === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }], total: 3, pagina, tamanho: 2 });
    },
    [`GET ${FIN}/opcoes`]: json({ categorias: { saida: [], entrada: [] } }),
    [`GET ${FIN}/projetos`]: json([]),
  });
  const carga = await api.carregar();
  expect(paginas).toEqual([1, 2]);
  expect(carga.lancamentos.map((l) => l.id)).toEqual([1, 2, 3]);
});

test("conta sem acesso ao financeiro não carrega lançamento nenhum", async () => {
  definirToken("abc");
  rotas({ [`GET ${FIN}/auth/eu`]: json({ ...EU, permissoes: { ...EU.permissoes, ver: false } }) });
  const carga = await api.carregar();
  expect(carga.permissoes.ver).toBe(false);
  expect(carga.lancamentos).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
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

test("criação confirmada envia a confirmação explícita de excedente", async () => {
  rotas({ [`POST ${FIN}/lancamentos`]: json({ id: 10 }, 201) });
  await api.criarLancamento({ ...NOVO, confirmarExcesso: true });
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ confirmarExcesso: true });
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
    [`DELETE ${FIN}/lancamentos/7/comprovante`]: json({ id: 7, comprovante: null }),
  });
  const { lancamento } = await api.salvarLancamento({ ...NOVO, id: 7, comprovante: null }, { ...NOVO, id: 7, comprovante: { nome: "nf.pdf" } });
  expect(fetch.mock.calls.map(([, o]) => o.method)).toEqual(["DELETE"]); // nada mudou além do arquivo
  expect(lancamento.comprovante).toBeNull();
});

test("edição manda só os campos alterados", async () => {
  rotas({ [`PATCH ${FIN}/lancamentos/7`]: json({ id: 7 }) });
  const original = { ...NOVO, id: 7, vencimentoISO: "2026-08-01", comprovante: null };
  await api.salvarLancamento({ ...original, descricao: "Kit novo" }, original);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ descricao: "Kit novo" });
});

test("manter o comprovante salvo e nada mais não chama a API", async () => {
  rotas({});
  const meta = { nome: "nf.pdf" };
  const original = { ...NOVO, id: 7, comprovante: meta };
  const { lancamento } = await api.salvarLancamento({ ...original }, original);
  expect(fetch).not.toHaveBeenCalled();
  expect(lancamento).toBe(original);
});

test("401 atrasado da sessão anterior não derruba a sessão nova", async () => {
  const perdeu = jest.fn();
  aoExpirarSessao(perdeu);
  definirToken("sessao-a");
  let liberar;
  global.fetch = jest.fn((url) => (url.endsWith("/lancamentos/1")
    ? new Promise((resolve) => { liberar = () => resolve(json({ erro: { codigo: "nao_autenticado" } }, 401)); })
    : Promise.resolve(json({ id: 2 }, 201))));
  const antiga = api.excluirLancamento(1);
  definirToken("sessao-b"); // saiu de A, entrou com B
  liberar();
  await expect(antiga).rejects.toMatchObject({ codigo: "sessao_encerrada" });
  expect(perdeu).not.toHaveBeenCalled();
  await api.criarLancamento(NOVO);
  expect(fetch.mock.calls.at(-1)[1].headers.Authorization).toBe("Bearer sessao-b");
});

test("sair cancela as chamadas em andamento", async () => {
  definirToken("sessao-a");
  global.fetch = jest.fn((_, opcoes) => new Promise((_, reject) => {
    opcoes.signal.addEventListener("abort", () => reject(new DOMException("abortado", "AbortError")));
  }));
  const pendente = api.excluirLancamento(1);
  api.sair();
  await expect(pendente).rejects.toMatchObject({ codigo: "sessao_encerrada" });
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

test("prestação mensal envia o mês completo e preserva o filtro legado sem parâmetro", async () => {
  rotas({ [`GET ${FIN}/prestacao-contas`]: json({ itens: [], totalEntradas: 0, pendenciasNF: [] }) });
  await api.buscarPrestacaoContas("2026-02");
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/prestacao-contas?modo=mensal&inicio=2026-02-01&fim=2026-02-28&projeto=todos`);
  await api.buscarPrestacaoContas();
  expect(fetch.mock.calls[1][0]).toBe(`${FIN}/prestacao-contas`);
});

test("the pending NF indicator follows whether a proof is attached", async () => {
  const arquivo = new File(["pdf"], "recibo.pdf", { type: "application/pdf" });
  rotas({
    [`POST ${FIN}/lancamentos`]: (_, options) => {
      expect(JSON.parse(options.body)).not.toHaveProperty("nfPendente");
      return json({ id: 9, nfPendente: true }, 201);
    },
    [`PUT ${FIN}/lancamentos/9/comprovante`]: (_, options) => {
      expect(options.body).toBeInstanceOf(FormData);
      return json({ id: 9, nfPendente: false });
    },
  });
  const result = await api.criarLancamento({ ...NOVO, nfPendente: true, comprovante: arquivo });
  expect(result.lancamento.nfPendente).toBe(false);
  expect(fetch.mock.calls.map(([, options]) => options.method)).toEqual(["POST", "PUT"]);
});

test("carregarResumoPatrimonio consulta GET /patrimonio/resumo com projeto e referencia e degrada em erro/403", async () => {
  const resumoEsperado = {
    saldoContas: 5000,
    valorItensConsumo: 300,
    valorItensPermanentesAquisicao: 2000,
    valorItensPermanentesContabil: 1800,
    valorInventarioAtivo: 2100,
    patrimonioTotal: 7100,
    itensAtivos: 12,
    itensBaixados: 1,
  };
  rotas({
    [`GET ${FIN}/patrimonio/resumo`]: json(resumoEsperado),
  });
  const resultado = await api.carregarResumoPatrimonio({ projeto: "todos", referencia: "2026-11-29" });
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/patrimonio/resumo?projeto=todos&referencia=2026-11-29`);
  expect(resultado).toEqual(resumoEsperado);

  rotas({
    [`GET ${FIN}/patrimonio/resumo`]: json({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado" } }, 403),
  });
  expect(await api.carregarResumoPatrimonio({ projeto: 2 })).toBeNull();
  expect(fetch.mock.calls[0][0]).toBe(`${FIN}/patrimonio/resumo?projeto=2`);
});

test("listarTodaAuditoria percorre todas as páginas com tamanho=200", async () => {
  const paginas = [];
  rotas({
    [`GET ${FIN}/auditoria`]: (url) => {
      const params = new URL(url).searchParams;
      expect(params.get("tamanho")).toBe("200");
      const pagina = Number(params.get("pagina"));
      paginas.push(pagina);
      return json({
        itens: pagina === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }],
        total: 3,
        pagina,
        tamanho: 200,
      });
    },
  });
  const todos = await api.listarTodaAuditoria();
  expect(paginas).toEqual([1, 2]);
  expect(todos.map((e) => e.id)).toEqual([1, 2, 3]);
});

