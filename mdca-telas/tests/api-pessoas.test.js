/* Cliente do backend de pessoas: login, carga conforme as permissões e as
   escritas que as telas fazem. */
import { definirToken } from "../src/api/cliente.js";
import * as api from "../src/api/pessoas.js";
import { menuDaConta } from "../src/lib/portais.js";

const PES = "http://pessoas.test/api/v1";
const json = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const pagina = (itens) => json({ itens, total: itens.length, pagina: 1, tamanho: 200 });

const PERM_ADMIN = { administrar: true, gerir: true, verEquipe: true, verCriancas: true, preencherFichas: true, atender: false, portais: ["administrativo", "financeiro"] };
const PERM_PSI = { administrar: false, gerir: false, verEquipe: false, verCriancas: true, preencherFichas: true, atender: true, portais: ["psicologia"] };

function rotas(mapa) {
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    const chave = `${opcoes.method ?? "GET"} ${url.split("?")[0]}`;
    if (!(chave in mapa)) throw new Error(`rota inesperada: ${chave}`);
    const resposta = mapa[chave];
    return typeof resposta === "function" ? resposta(url, opcoes) : resposta;
  });
}

afterEach(() => definirToken(null));

test("login guarda o token e devolve o usuário com as permissões", async () => {
  rotas({ [`POST ${PES}/auth/login`]: json({ token: "tk", usuario: { id: 1, nome: "Carlos", email: "c@x", papeis: ["admin"], permissoes: PERM_ADMIN } }) });
  const eu = await api.entrar(" c@x ", "s");
  expect(JSON.parse(fetch.mock.calls[0][1].body).email).toBe("c@x");
  expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  expect(eu.permissoes.portais).toEqual(["administrativo", "financeiro"]);
});

test("admin carrega pessoas, crianças, calendário e pedidos; projetos de cada um vêm da equipe", async () => {
  definirToken("tk");
  rotas({
    [`GET ${PES}/projetos`]: pagina([{ id: 1, nome: "Reforço", ativo: true, coordenador: "Ana", coordenadorId: 2, criadoEm: "2026-02-01T10:00:00Z" }]),
    [`GET ${PES}/projetos/membros`]: json([{ projetoId: 1, usuarioId: 2, nome: "Ana", email: "a@x", papeis: ["coordenacao"], papelNoProjeto: "coordenador", nascimento: null }]),
    [`GET ${PES}/eixos-de-atuacao`]: pagina([{ id: 4, codigo: "educacao", nome: "Educação" }]),
    [`GET ${PES}/usuarios`]: pagina([
      { id: 1, nome: "Carlos", email: "c@x", ativo: true, papeis: ["admin"], nascimento: null },
      { id: 2, nome: "Ana", email: "a@x", ativo: true, papeis: ["coordenacao"], nascimento: "1990-01-02" },
    ]),
    [`GET ${PES}/criancas`]: json([{ id: 5, nome: "Bia", nascimento: "2016-01-01", responsavel: "Maria", projetoId: 1, ativo: true }]),
    [`GET ${PES}/eventos`]: json([{ id: 7, data: "2026-12-01", titulo: "Reunião", projetoId: 1, tipo: "evento" }]),
    [`GET ${PES}/solicitacoes`]: json([]),
    [`GET ${PES}/fichas`]: json([]),
    [`GET ${PES}/atendimentos`]: json([]),
  });
  const carga = await api.carregar({ id: 1, nome: "Carlos", email: "c@x", papeis: ["admin"], permissoes: PERM_ADMIN });
  expect(carga.projetos[0]).toMatchObject({ coordenador: "Ana", status: "Em andamento", inicio: "01/02" });
  expect(carga.pessoas.find((p) => p.id === 2)).toMatchObject({ projetos: [1], papel: "coordenacao", perfil: "administrativo", nascimento: "1990-01-02" });
  expect(carga.criancas[0]).toMatchObject({ projetoId: 1, responsavel: "Maria" });
  expect(carga.eventos[0].tipo).toBe("evento");
});

test("psicólogo não pede a lista de pessoas: vê a equipe dos próprios projetos", async () => {
  definirToken("tk");
  rotas({
    [`GET ${PES}/projetos`]: pagina([]),
    [`GET ${PES}/projetos/membros`]: json([{ projetoId: 3, usuarioId: 8, nome: "Marina", email: "m@x", papeis: ["psicologo"], papelNoProjeto: "membro", nascimento: null }]),
    [`GET ${PES}/eixos-de-atuacao`]: pagina([]),
    [`GET ${PES}/criancas`]: json([]),
    [`GET ${PES}/eventos`]: json([]),
    [`GET ${PES}/solicitacoes`]: json([]),
    [`GET ${PES}/fichas`]: json([]),
    [`GET ${PES}/atendimentos`]: json([{ id: 1, data: "2026-07-10", crianca: "Ana L. S.", psicologoId: 8, psicologo: "Marina", projetoId: 3, tipo: "Individual", status: "Agendado" }]),
  });
  const carga = await api.carregar({ id: 8, nome: "Marina", email: "m@x", papeis: ["psicologo"], permissoes: PERM_PSI });
  expect(fetch.mock.calls.some(([url]) => url.includes("/usuarios"))).toBe(false);
  expect(carga.usuario.projetos).toEqual([3]);
  expect(carga.atendimentos[0]).toMatchObject({ data: "10/07", dataISO: "2026-07-10" });
});

test("editar pessoa manda só o que mudou: dados, troca de papel e projetos", async () => {
  definirToken("tk");
  const chamadas = [];
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    chamadas.push(`${opcoes.method ?? "GET"} ${url.replace(PES, "")} ${opcoes.body ?? ""}`.trim());
    if (url.endsWith("/membros") || url.includes("/membros/")) return { ok: true, status: 204, json: async () => undefined };
    return json({ id: 2, nome: "Ana B", email: "a@x", ativo: true, papeis: ["educador"], nascimento: null });
  });
  const original = { id: 2, nome: "Ana", email: "a@x", nascimento: "", papel: "coordenacao", projetos: [1, 2] };
  const salvo = await api.editarPessoa({ ...original, nome: "Ana B", papel: "educador", projetos: [2, 3] }, original);
  expect(chamadas).toEqual([
    'PATCH /usuarios/2 {"nome":"Ana B"}',
    'POST /usuarios/2/papeis {"codigo":"educador"}',
    "DELETE /usuarios/2/papeis/coordenacao",
    'POST /projetos/3/membros {"usuarioId":2,"papel":"membro"}',
    "DELETE /projetos/1/membros/2",
  ]);
  expect(salvo).toMatchObject({ nome: "Ana B", papel: "educador", projetos: [2, 3] });
});

test("menu mostra só o que a conta usa", () => {
  const menu = menuDaConta(PERM_PSI, ["psicologia"]);
  expect(Object.keys(menu)).toEqual(["psicologia"]);
  expect(menu.psicologia.items.map((i) => i.key)).toEqual(["atendimentos", "anamnese", "meusprojetos", "calendario", "fichas", "acesso"]);
  // Anamnese e conteudo psicossocial: quem nao atende nao deve nem ver a porta.
  const semAtender = menuDaConta({ ...PERM_PSI, atender: false }, ["psicologia"]);
  expect(semAtender.psicologia.items.map((i) => i.key)).not.toContain("anamnese");
  const coord = menuDaConta({ ...PERM_ADMIN, administrar: false }, ["administrativo"]);
  expect(coord.administrativo.items.map((i) => i.key)).not.toContain("solicitacoes");
});
