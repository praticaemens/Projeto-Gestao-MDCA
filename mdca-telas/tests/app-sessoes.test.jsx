/* O App inteiro contra as duas APIs (falsas): cada papel abre o portal certo,
   não existe mais conta de demonstração, e uma resposta atrasada da sessão que
   saiu não afeta a que entrou. */
import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.jsx";

const FIN = "http://financeiro.test/api/v1";
const PES = "http://pessoas.test/api/v1";
const json = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
const pagina = (itens) => json({ itens, total: itens.length, pagina: 1, tamanho: 200 });

const PERMISSOES = {
  admin: { administrar: true, gerir: true, verEquipe: true, verCriancas: true, preencherFichas: true, atender: false, portais: ["administrativo", "financeiro"] },
  tesouraria: { administrar: false, gerir: false, verEquipe: false, verCriancas: false, preencherFichas: false, atender: false, portais: ["financeiro"] },
  psicologo: { administrar: false, gerir: false, verEquipe: false, verCriancas: true, preencherFichas: true, atender: true, portais: ["psicologia"] },
  nenhum: { administrar: false, gerir: false, verEquipe: false, verCriancas: false, preencherFichas: false, atender: false, portais: [] },
};
const CONTAS = {
  "ana@seed.test": { id: 101, nome: "Ana Real", papel: "admin", descricao: "Lançamento da Ana" },
  "bia@seed.test": { id: 102, nome: "Bia Real", papel: "tesouraria", descricao: "Lançamento da Bia" },
  "caio@seed.test": { id: 103, nome: "Caio Real", papel: "tesouraria", descricao: "Lançamento do Caio" },
  "marina@seed.test": { id: 104, nome: "Marina Real", papel: "psicologo", descricao: "" },
  "sem@seed.test": { id: 105, nome: "Sem Papel", papel: "nenhum", descricao: "" },
  "admin-pessoas@seed.test": { id: 106, nome: "Admin de Pessoas", papel: "admin", adminFinanceiro: false, descricao: "" },
};
let deleteAtrasado;
let responderAuditoria;
let responderCategorias;
let responderOpcoes;
let rubricaDoLancamento;
let acessosFinanceiros;
let responderPrestacao;
let falhaPutAcesso;
let falhaDeleteAcesso;
let avaliacaoOrcamentaria;
let lancamentoCriado;
let falhaCriarProjeto;
let fotosNoServidor;

function apiFalsa() {
  const porToken = {};
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    const caminho = url.split("?")[0];
    const metodo = opcoes.method ?? "GET";
    if (metodo === "POST" && caminho === `${PES}/auth/login`) {
      const { email, senha } = JSON.parse(opcoes.body);
      const conta = CONTAS[email];
      if (!conta || senha !== "senha-certa-longa") return json({ erro: { codigo: "credenciais_invalidas", mensagem: "E-mail ou senha incorretos." } }, 401);
      porToken[`tk-${email}`] = conta;
      const papeis = conta.papel === "nenhum" ? [] : [conta.papel];
      return json({ token: `tk-${email}`, usuario: { id: conta.id, nome: conta.nome, email, papeis, permissoes: PERMISSOES[conta.papel] } });
    }
    const conta = porToken[(opcoes.headers?.Authorization || "").replace("Bearer ", "")];
    if (!conta) return json({ erro: { codigo: "nao_autenticado", mensagem: "Faça login" } }, 401);
    // ---- pessoas
    // ---- fotos (spec 017): indice sem bytes, depois a imagem
    if (caminho.startsWith(`${PES}/fotos/`)) {
      const partes = caminho.slice(`${PES}/fotos/`.length).split("/");
      const [tipo, alvo] = partes;
      if (alvo === undefined) return json({ alvos: fotosNoServidor[tipo] ?? [] });
      const id = Number(alvo);
      if (metodo === "PUT") { fotosNoServidor[tipo] = [...new Set([...(fotosNoServidor[tipo] ?? []), id])]; return json(null, 204); }
      if (metodo === "DELETE") { fotosNoServidor[tipo] = (fotosNoServidor[tipo] ?? []).filter((x) => x !== id); return json(null, 204); }
      if (!(fotosNoServidor[tipo] ?? []).includes(id)) return json({ erro: { codigo: "nao_encontrado", mensagem: "Foto nao encontrada." } }, 404);
      return { ok: true, status: 200, blob: async () => new Blob(["bytes"], { type: "image/jpeg" }) };
    }
    if (caminho === `${PES}/auth/eu`) {
      // Quem recarrega a pagina volta por aqui: mesmo formato do login, sem senha.
      const email = Object.keys(CONTAS).find((e) => CONTAS[e].id === conta.id);
      return json({
        id: conta.id, nome: conta.nome, email,
        papeis: conta.papel === "nenhum" ? [] : [conta.papel],
        permissoes: PERMISSOES[conta.papel],
      });
    }
    if (caminho === `${PES}/projetos` && metodo === "POST") {
      if (falhaCriarProjeto) return json({ erro: { codigo: "sem_permissao", mensagem: falhaCriarProjeto } }, 403);
      const corpo = JSON.parse(opcoes.body);
      const coord = Object.values(CONTAS).find((item) => item.id === corpo.coordenadorId);
      return json({ id: 99, nome: corpo.nome, tipo: "projeto_da_casa", ativo: true, criadoEm: "2026-03-01T00:00:00Z", coordenadorId: corpo.coordenadorId ?? null, coordenador: coord?.nome ?? null }, 201);
    }
    if (caminho.startsWith(`${PES}/projetos/`) && metodo === "PATCH") {
      const id = Number(caminho.split("/").at(-1));
      const corpo = JSON.parse(opcoes.body);
      const coord = Object.values(CONTAS).find((item) => item.id === corpo.coordenadorId);
      return json({ id, nome: corpo.nome ?? "Projeto Real", tipo: "projeto_da_casa", ativo: corpo.ativo ?? true, criadoEm: "2026-02-01T00:00:00Z", coordenadorId: corpo.coordenadorId ?? null, coordenador: coord?.nome ?? null });
    }
    if (caminho === `${PES}/projetos`) return pagina([
      { id: 1, nome: "Projeto Real", tipo: "projeto_da_casa", ativo: true, criadoEm: "2026-02-01T00:00:00Z", coordenadorId: 101, coordenador: "Ana Real" },
    ]);
    if (caminho === `${PES}/projetos/membros`) return json([{ projetoId: 1, usuarioId: conta.id, nome: conta.nome, email: "x", papeis: [conta.papel], papelNoProjeto: "membro", nascimento: null }]);
    if (caminho === `${PES}/eixos-de-atuacao`) return pagina([{ id: 1, codigo: "educacao", nome: "Educação" }]);
    if (caminho === `${PES}/usuarios`) return pagina(Object.values(CONTAS).filter((item) => item.papel !== "nenhum").map((item) => ({ id: item.id, nome: item.nome, email: `${item.nome.toLowerCase().replaceAll(" ", ".")}@seed.test`, ativo: true, papeis: [item.papel], nascimento: null })));
    if ([`${PES}/criancas`, `${PES}/eventos`, `${PES}/solicitacoes`, `${PES}/fichas`, `${PES}/atendimentos`].includes(caminho)) return json([]);
    // ---- financeiro
    if (caminho === `${FIN}/auth/eu`) {
      const admin = conta.adminFinanceiro ?? conta.papel === "admin";
      return json({ id: conta.id, nome: conta.nome, email: "x", papeis: [conta.papel], permissoes: { ver: true, lancar: true, prestacaoContas: admin, administrar: admin } });
    }
    const projetoFinanceiroId = conta.id === 103 ? 2 : 1;
    if (caminho === `${FIN}/projetos`) return json([{ id: projetoFinanceiroId, nome: `Projeto ${projetoFinanceiroId} autorizado`, tipo: "projeto_da_casa", ativo: true }]);
    if (caminho === `${FIN}/orcamentos`) return json([]);
    if (caminho === `${FIN}/itens`) return json({ itens: [], total: 0, pagina: 1, tamanho: 20, valorTotalFiltrado: 0 });
    if (caminho === `${FIN}/orcamentos/avaliar-lancamento` && metodo === "POST") return json(avaliacaoOrcamentaria);
    if (caminho === `${FIN}/contas-financeiras`) return json([{ id: 10 + projetoFinanceiroId, projetoId: projetoFinanceiroId, nome: "Conta Real", ativa: true }]);
    if (caminho === `${FIN}/opcoes`) return responderOpcoes(url, opcoes);
    if (caminho === `${FIN}/categorias` || caminho.startsWith(`${FIN}/categorias/`)) return responderCategorias(url, opcoes);
    if (caminho === `${FIN}/acessos` && metodo === "GET") {
      if (!(conta.adminFinanceiro ?? conta.papel === "admin")) return json({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado à gestão dos papéis financeiros." } }, 403);
      return json(acessosFinanceiros);
    }
    if (caminho.startsWith(`${FIN}/acessos/`) && metodo === "PUT") {
      const usuarioId = Number(caminho.split("/").at(-1));
      if (falhaPutAcesso) return json({ erro: { codigo: "conflito", mensagem: falhaPutAcesso.mensagem } }, falhaPutAcesso.status);
      if (usuarioId === conta.id) return json({ erro: { codigo: "proprio_acesso", mensagem: "Você não pode alterar o próprio acesso." } }, 409);
      const alvo = Object.values(CONTAS).find((item) => item.id === usuarioId);
      const salvo = { usuarioId, nome: alvo.nome, email: `${alvo.nome.toLowerCase().replaceAll(" ", ".")}@seed.test`, ativo: true, papeis: JSON.parse(opcoes.body).papeis, concedidoEm: "2026-11-28T12:00:00Z" };
      acessosFinanceiros = [...acessosFinanceiros.filter((item) => item.usuarioId !== usuarioId), salvo];
      return json(salvo);
    }
    if (caminho.startsWith(`${FIN}/acessos/`) && metodo === "DELETE") {
      const usuarioId = Number(caminho.split("/").at(-1));
      if (falhaDeleteAcesso) return json({ erro: { codigo: "conflito", mensagem: falhaDeleteAcesso.mensagem } }, falhaDeleteAcesso.status);
      if (usuarioId === conta.id) return json({ erro: { codigo: "proprio_acesso", mensagem: "Você não pode alterar o próprio acesso." } }, 409);
      acessosFinanceiros = acessosFinanceiros.filter((item) => item.usuarioId !== usuarioId);
      return { ok: true, status: 204, json: async () => null };
    }
    if (caminho === `${FIN}/auditoria`) return responderAuditoria(url, opcoes);
    if (caminho === `${FIN}/prestacao-contas`) return responderPrestacao(url, opcoes);
    if (caminho === `${FIN}/lancamentos`) {
      if (metodo === "POST") {
        lancamentoCriado = JSON.parse(opcoes.body);
        return json({ id: 999, ...lancamentoCriado }, 201);
      }
      return json({ itens: [{ id: conta.id, tipo: "saida", valor: -10, data: "01/07", dataISO: "2026-07-01", vencimentoISO: null, descricao: conta.descricao, categoriaId: 21, rubrica: rubricaDoLancamento, status: "Pago", projetoId: projetoFinanceiroId, contaFinanceiraId: 10 + projetoFinanceiroId, conta: "Conta Real", fonteRecurso: "Doações", formaPagamento: "PIX", contato: "", observacoes: "", comprovante: null }], total: 1, pagina: 1, tamanho: 500 });
    }
    // DELETE fica pendurado até o teste liberar — e ignora o cancelamento, como um servidor lento.
    if (metodo === "DELETE") return new Promise((resolve) => { deleteAtrasado = resolve; });
    throw new Error(`rota inesperada: ${metodo} ${caminho}`);
  });
}

async function entrar(user, email, senha = "senha-certa-longa") {
  await user.type(await screen.findByPlaceholderText("voce@mdca.org.br"), email);
  await user.type(screen.getByPlaceholderText("••••••••"), senha);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
}
async function sair(user) {
  await user.click(await screen.findByRole("button", { name: "Menu da conta" }));
  await user.click(screen.getByRole("button", { name: "Sair" }));
}
const portaisNoMenu = () => {
  const menu = screen.getByRole("complementary");
  return ["Financeiro", "Administrativo", "Psicologia"].filter((p) => within(menu).queryByText(p, { exact: true }));
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  responderAuditoria = jest.fn();
  responderCategorias = jest.fn(() => json([]));
  responderOpcoes = jest.fn(() => json({ categorias: { saida: ["Serviços"], entrada: ["Doação PF"] } }));
  rubricaDoLancamento = "Serviços";
  acessosFinanceiros = [];
  responderPrestacao = jest.fn(() => json({ inicio: "2026-11-01", fim: "2026-11-30", itens: [], totalEntradas: 0, totalSaidas: 0, resultado: 0, realizados: 0, previstos: 0, vencidos: 0, pendenciasNF: [] }));
  falhaPutAcesso = null;
  falhaDeleteAcesso = null;
  avaliacaoOrcamentaria = { excede: false, requerConfirmacao: false, limite: null, consumoAtual: 0, consumoProposto: 0, saldoDisponivel: null, excedente: 0 };
  lancamentoCriado = null;
  falhaCriarProjeto = null;
  fotosNoServidor = { pessoa: [], crianca: [], projeto: [] };
  apiFalsa();
});

const eventoAuditoria = {
  id: 2, ocorridoEm: "2026-11-17T15:23:45Z", usuarioNome: "Bia Real", usuarioId: 102,
  acao: "editar", entidade: "lancamento", entidadeId: 19, antes: { valor: -150 }, depois: { valor: -180 },
};
const primeiraPaginaAuditoria = Array.from({ length: 10 }, (_, i) => ({ ...eventoAuditoria, id: 12 - i }));
const segundaPaginaAuditoria = [eventoAuditoria, {
  ...eventoAuditoria, id: 1, usuarioNome: null, usuarioId: 102, acao: "criar", antes: null,
}];
const respostaAuditoria = (itens, pagina = 1, total = 12) => json({ itens, total, pagina, tamanho: 10 });
const urlAuditoria = (pagina) => `${FIN}/auditoria?pagina=${pagina}&tamanho=10`;

async function abrirAuditoria(user, email = "ana@seed.test") {
  await entrar(user, email);
  await user.click(await screen.findByRole("button", { name: "Auditoria" }));
}

test("admin pagina pela API, lê um evento e retorna à mesma página", async () => {
  const user = userEvent.setup();
  let liberarPrimeira;
  let liberarSegunda;
  responderAuditoria
    .mockImplementationOnce(() => new Promise((resolve) => { liberarPrimeira = resolve; }))
    .mockImplementationOnce(() => new Promise((resolve) => { liberarSegunda = resolve; }))
    .mockReturnValue(respostaAuditoria(primeiraPaginaAuditoria));
  render(<App />);
  await abrirAuditoria(user);
  expect(screen.getByRole("status")).toHaveTextContent("Carregando auditoria");
  expect(responderAuditoria).toHaveBeenCalledWith(urlAuditoria(1), expect.objectContaining({ headers: { Authorization: "Bearer tk-ana@seed.test" } }));
  liberarPrimeira(respostaAuditoria(primeiraPaginaAuditoria));

  const lista = await screen.findByRole("table", { name: "Eventos da auditoria financeira" });
  expect(screen.getByText("Total de eventos: 12")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Página 1 de 2");
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(within(lista).getAllByRole("button").map((b) => b.textContent)).toEqual(primeiraPaginaAuditoria.map(({ id }) => `Ver evento #${id}`));
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  expect(screen.getByRole("status")).toHaveTextContent("Carregando auditoria");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  liberarSegunda(respostaAuditoria(segundaPaginaAuditoria, 2));

  const segundaLista = await screen.findByRole("table");
  expect(screen.getByText("Total de eventos: 12")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Página 2 de 2");
  expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
  expect(within(segundaLista).getAllByRole("button").map((b) => b.textContent)).toEqual(["Ver evento #2", "Ver evento #1"]);
  const verEvento = within(segundaLista).getByRole("button", { name: "Ver evento #2" });
  await user.click(verEvento);
  const painel = screen.getByRole("region", { name: "Evento #2" });
  const detalhe = within(painel);
  expect(detalhe.getByText("Bia Real")).toBeVisible();
  expect(painel.querySelector("time")).toHaveAttribute("datetime", eventoAuditoria.ocorridoEm);
  expect(detalhe.getByText("Editado")).toBeVisible();
  expect(detalhe.getByText("lancamento #19")).toBeVisible();
  const valores = detalhe.getByRole("table", { name: "Valores anteriores e posteriores" });
  const linhaValor = within(valores).getByRole("row", { name: /Valor/ });
  expect(linhaValor).toHaveTextContent(/R\$\s*-150,00/);
  expect(linhaValor).toHaveTextContent(/R\$\s*-180,00/);
  expect(detalhe.getAllByRole("button")).toEqual([detalhe.getByRole("button", { name: "Fechar detalhe" })]);
  await user.click(detalhe.getByRole("button", { name: "Fechar detalhe" }));
  expect(screen.getByRole("status")).toHaveTextContent("Página 2 de 2");
  expect(verEvento).toHaveFocus();

  await user.click(screen.getByRole("button", { name: "Ver evento #1" }));
  const criacao = within(screen.getByRole("region", { name: "Evento #1" }));
  expect(criacao.getByText("Usuário #102")).toBeVisible();
  const valoresCriacao = criacao.getByRole("table", { name: "Valores anteriores e posteriores" });
  const linhaValorCriacao = within(valoresCriacao).getByRole("row", { name: /Valor/ });
  expect(linhaValorCriacao).toHaveTextContent("—");
  expect(linhaValorCriacao).toHaveTextContent(/R\$\s*-180,00/);
  await user.click(criacao.getByRole("button", { name: "Fechar detalhe" }));
  await user.click(screen.getByRole("button", { name: "Anterior" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Página 1 de 2");
  expect(responderAuditoria.mock.calls.map(([url]) => url)).toEqual([1, 2, 1].map(urlAuditoria));
});

test("trilha vazia exibe total zero e não permite avançar", async () => {
  const user = userEvent.setup();
  responderAuditoria.mockReturnValue(respostaAuditoria([], 1, 0));
  render(<App />);
  await abrirAuditoria(user);
  expect(await screen.findByText("Nenhum evento de auditoria financeira.")).toBeVisible();
  expect(screen.getByText("Total de eventos: 0")).toBeVisible();
  expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
});

test("tesouraria vê acesso negado sem consulta após sair da sessão administrativa", async () => {
  const user = userEvent.setup();
  responderAuditoria.mockReturnValue(respostaAuditoria(primeiraPaginaAuditoria));
  render(<App />);
  await abrirAuditoria(user);
  expect(await screen.findByRole("table")).toBeVisible();
  await sair(user);

  await abrirAuditoria(user, "bia@seed.test");
  expect(screen.getByText(/Acesso negado à auditoria financeira/)).toBeVisible();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(responderAuditoria).toHaveBeenCalledTimes(1);
});

test("403 da API retira os eventos que admin via na página anterior", async () => {
  const user = userEvent.setup();
  responderAuditoria.mockReturnValueOnce(respostaAuditoria(primeiraPaginaAuditoria)).mockReturnValue(json({}, 403));
  render(<App />);
  await abrirAuditoria(user);
  await user.click(await screen.findByRole("button", { name: "Próxima" }));
  expect(await screen.findByText(/Acesso negado à auditoria financeira/)).toBeVisible();
  expect(screen.queryByRole("table", { hidden: true })).not.toBeInTheDocument();
  expect(screen.queryByText(/Total de eventos/)).not.toBeInTheDocument();
});

test("falha de consulta pode ser repetida na mesma página", async () => {
  const user = userEvent.setup();
  responderAuditoria
    .mockReturnValueOnce(respostaAuditoria(primeiraPaginaAuditoria))
    .mockReturnValueOnce(json({}, 503))
    .mockReturnValueOnce(respostaAuditoria(segundaPaginaAuditoria, 2));
  render(<App />);
  await abrirAuditoria(user);
  await user.click(await screen.findByRole("button", { name: "Próxima" }));
  expect(await screen.findByText("Não foi possível carregar a auditoria financeira.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Página 2 de 2");
  expect(responderAuditoria.mock.calls.map(([url]) => url)).toEqual([1, 2, 2].map(urlAuditoria));
});

test("não existe conta de demonstração nem senha pronta na tela de login", async () => {
  render(<App />);
  expect(await screen.findByRole("button", { name: "Entrar" })).toBeInTheDocument();
  expect(screen.queryByText(/demonstração/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/senha mdca/i)).not.toBeInTheDocument();
  const user = userEvent.setup();
  await entrar(user, "adm@mdca.org.br", "mdca");
  expect(await screen.findByText("E-mail ou senha incorretos.")).toBeInTheDocument();
});

test("admin entra no Administrativo e também tem o Financeiro", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  expect(await screen.findByText(/Olá, Ana/)).toBeInTheDocument();
  expect(portaisNoMenu()).toEqual(["Financeiro", "Administrativo"]);
  expect(screen.getByRole("button", { name: /Solicitações de acesso/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Crianças" })).toBeInTheDocument();
});

test("tesouraria só vê o Financeiro; psicólogo só a Psicologia", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "bia@seed.test");
  expect(await screen.findByText(/Olá, Bia/)).toBeInTheDocument();
  expect(portaisNoMenu()).toEqual(["Financeiro"]);
  await sair(user);

  await entrar(user, "marina@seed.test");
  expect(await screen.findByRole("button", { name: "Atendimentos" })).toBeInTheDocument();
  expect(portaisNoMenu()).toEqual(["Psicologia"]);
  expect(screen.queryByRole("button", { name: "Lançamentos" })).not.toBeInTheDocument();
});

test("a área financeira mostra os projetos retornados pelo escopo da API e limpa o projeto da sessão anterior", async () => {
  const user = userEvent.setup();
  render(<App />);

  await entrar(user, "bia@seed.test");
  await user.click(await screen.findByRole("button", { name: "Projetos" }));
  const tabelaA = await screen.findByRole("table");
  expect(within(tabelaA).getByText("Projeto 1 autorizado")).toBeVisible();
  expect(within(tabelaA).queryByText("Projeto 2 autorizado")).not.toBeInTheDocument();
  await sair(user);

  await entrar(user, "caio@seed.test");
  await user.click(await screen.findByRole("button", { name: "Projetos" }));
  const tabelaB = await screen.findByRole("table");
  expect(within(tabelaB).getByText("Projeto 2 autorizado")).toBeVisible();
  expect(within(tabelaB).queryByText("Projeto 1 autorizado")).not.toBeInTheDocument();
});

test("Orçamento anual e Inventário estão integrados ao menu do portal Financeiro", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "bia@seed.test");

  await user.click(await screen.findByRole("button", { name: "Orçamento anual" }));
  expect(await screen.findByRole("table", { name: "Orçamento por categoria" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Inventário" }));
  expect(await screen.findByRole("table", { name: "Itens do inventário" })).toBeVisible();
});

test("conta sem nenhum papel é recusada com explicação", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "sem@seed.test");
  expect(await screen.findByText(/não tem acesso a nenhum portal/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
});

test("resposta atrasada da sessão que saiu não afeta a sessão nova", async () => {
  const user = userEvent.setup();
  render(<App />);

  await entrar(user, "bia@seed.test");
  await user.click(await screen.findByRole("button", { name: "Lançamentos" }));
  await user.click(await screen.findByText("Lançamento da Bia"));
  await user.click(screen.getByRole("button", { name: "Excluir" }));
  const confirmacao = await screen.findByRole("dialog", { name: "Excluir este lançamento?" });
  await user.click(within(confirmacao).getByRole("button", { name: "Excluir" }));
  await waitFor(() => expect(deleteAtrasado).toBeDefined());
  await user.keyboard("{Escape}");
  await sair(user);

  await entrar(user, "caio@seed.test");
  expect(await screen.findByText(/Olá, Caio/)).toBeInTheDocument();

  deleteAtrasado(json({ erro: { codigo: "nao_autenticado", mensagem: "Faça login" } }, 401));
  await new Promise((r) => setTimeout(r, 50));

  expect(screen.getByText(/Olá, Caio/)).toBeInTheDocument();
  expect(screen.queryByText("Lançamento excluído.")).not.toBeInTheDocument();
  expect(screen.queryByText("Sua sessão terminou. Entre novamente.")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Lançamentos" }));
  expect(await screen.findByText("Lançamento do Caio")).toBeInTheDocument();
  expect(screen.queryByText("Lançamento da Bia")).not.toBeInTheDocument();
}, 30000);

const CATEGORIA_SAIDA = { id: 21, nome: "Serviços", tipo: "saida", ativa: true };
const CATEGORIA_ENTRADA = { id: 22, nome: "Doação PF", tipo: "entrada", ativa: true };
const CATEGORIA_INATIVA = { id: 23, nome: "Reembolsos", tipo: "saida", ativa: false };
const URL_CATEGORIAS = `${FIN}/categorias`;
const ENDERECO_CADASTROS_FINANCEIROS = "#/administrativo/cadastros-e-padroes/financeiro";

async function abrirCategorias(user) {
  await user.click(await screen.findByRole("button", { name: "Cadastros e padrões" }));
  await user.click(screen.getByRole("link", { name: "Financeiro" }));
  await screen.findByRole("heading", { name: "Categorias" });
}

async function novaCategoria(user, nome) {
  await user.click(screen.getByRole("button", { name: "Nova categoria" }));
  const modal = within(screen.getByRole("dialog", { name: "Nova categoria" }));
  await user.type(modal.getByRole("textbox", { name: "Nome" }), nome);
  return modal;
}

async function abrirNovoLancamento(user) {
  await user.click(screen.getByRole("button", { name: "Lançamentos" }));
  await user.click(screen.getByRole("button", { name: "Novo lançamento" }));
  return within(screen.getByRole("dialog", { name: "Novo lançamento financeiro" }));
}

test("avalia excedente antes de gravar e envia confirmação explícita", async () => {
  const user = userEvent.setup();
  avaliacaoOrcamentaria = { excede: true, requerConfirmacao: true, limite: 1000, consumoAtual: 900, consumoProposto: 1100, saldoDisponivel: 100, excedente: 100 };
  responderCategorias.mockReturnValue(json([CATEGORIA_SAIDA]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  const modal = await abrirNovoLancamento(user);
  await user.type(modal.getByRole("textbox", { name: "Valor do lançamento" }), "200");
  await user.selectOptions(modal.getByRole("combobox", { name: "Categoria do lançamento" }), "Serviços");
  await user.selectOptions(modal.getByRole("combobox", { name: "Projeto do lançamento" }), "1");
  await user.selectOptions(modal.getByRole("combobox", { name: "Conta financeira do lançamento" }), "11");
  await user.selectOptions(modal.getByRole("combobox", { name: "Forma de pagamento ou recebimento" }), "PIX");
  await user.click(modal.getByRole("button", { name: "Registrar lançamento" }));

  expect(await screen.findByRole("dialog", { name: "Lançamento acima do orçamento" })).toBeVisible();
  expect(lancamentoCriado).toBeNull();
  await user.click(screen.getByRole("button", { name: "Confirmar gasto excedente" }));
  await waitFor(() => expect(lancamentoCriado).toMatchObject({ confirmarExcesso: true, projetoId: 1 }));
  expect(screen.queryByRole("dialog", { name: "Lançamento acima do orçamento" })).not.toBeInTheDocument();
});

test("admin encontra categorias em Administrativo, com o caminho completo e sem o item antigo", async () => {
  const user = userEvent.setup();
  responderCategorias.mockReturnValue(json([CATEGORIA_SAIDA, CATEGORIA_ENTRADA]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  const menu = within(await screen.findByRole("complementary"));
  expect(menu.queryByRole("button", { name: "Categorias" })).not.toBeInTheDocument();
  expect(within(menu.getByText("Administrativo", { exact: true }).parentElement).getByRole("button", { name: "Cadastros e padrões" })).toBeVisible();
  await abrirCategorias(user);
  const caminho = within(screen.getByRole("navigation", { name: "Caminho" }));
  expect(caminho.getByRole("button", { name: "Administrativo" })).toBeVisible();
  expect(caminho.getByRole("button", { name: "Cadastros e padrões" })).toBeVisible();
  expect(caminho.getByText("Financeiro")).toHaveAttribute("aria-current", "page");
  expect(window.location.hash).toBe(ENDERECO_CADASTROS_FINANCEIROS);
  expect(await screen.findByText("Serviços")).toBeVisible();
  await user.click(caminho.getByRole("button", { name: "Cadastros e padrões" }));
  expect(screen.getByRole("link", { name: "Financeiro" })).toBeVisible();
  expect(window.location.hash).toBe("");
});

test.each(["bia@seed.test", "admin-pessoas@seed.test"])("menu e abertura direta bloqueiam o acesso de %s", async (email) => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", ENDERECO_CADASTROS_FINANCEIROS);
  render(<App />);
  await entrar(user, email);
  expect(await screen.findByText(/Acesso negado à gestão de categorias/)).toBeVisible();
  const menu = within(screen.getByRole("complementary"));
  expect(menu.queryByRole("button", { name: "Cadastros e padrões" })).not.toBeInTheDocument();
  expect(menu.queryByRole("button", { name: "Categorias" })).not.toBeInTheDocument();
  expect(menu.queryByRole("button", { name: "Acessos financeiros" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Nova categoria" })).not.toBeInTheDocument();
  expect(responderCategorias).not.toHaveBeenCalled();
});

test("admin concede, substitui e revoga papéis financeiros pela tela", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Acessos financeiros" }));
  expect(await screen.findByText("Nenhuma conta ativa tem papéis financeiros.")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Conceder acesso" }));
  const editor = within(screen.getByRole("dialog", { name: "Conceder acesso financeiro" }));
  await user.selectOptions(editor.getByRole("combobox", { name: "Conta ativa" }), "102");
  await user.click(editor.getByRole("checkbox", { name: "Diretoria" }));
  await user.click(editor.getByRole("button", { name: "Salvar acesso" }));
  const linhaBia = await screen.findByRole("row", { name: /Bia Real.*Financeiro, Diretoria/ });
  expect(linhaBia).toBeVisible();
  expect(fetch.mock.calls.some(([, opcoes]) => opcoes.method === "PUT" && JSON.parse(opcoes.body).papeis.join(",") === "tesouraria,diretoria")).toBe(true);

  await user.click(within(linhaBia).getByRole("button", { name: "Alterar acesso de Bia Real" }));
  const editar = within(screen.getByRole("dialog", { name: "Acesso financeiro — Bia Real" }));
  await user.click(editar.getByRole("checkbox", { name: "Financeiro" }));
  await user.click(editar.getByRole("button", { name: "Salvar acesso" }));
  expect(await screen.findByRole("row", { name: /Bia Real.*Diretoria/ })).toBeVisible();
  expect(fetch.mock.calls.some(([, opcoes]) => opcoes.method === "PUT" && JSON.parse(opcoes.body).papeis.join(",") === "diretoria")).toBe(true);

  await user.click(screen.getByRole("button", { name: "Revogar acesso de Bia Real" }));
  const revogar = within(screen.getByRole("dialog", { name: "Revogar acesso de Bia Real?" }));
  await user.click(revogar.getByRole("button", { name: "Revogar acesso" }));
  expect(await screen.findByText("Nenhuma conta ativa tem papéis financeiros.")).toBeVisible();
  expect(fetch.mock.calls.some(([url, opcoes]) => opcoes.method === "DELETE" && url.endsWith("/acessos/102"))).toBe(true);
});

test("tesouraria sem administração não vê gestão de acessos financeiros", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "bia@seed.test");
  const menu = within(screen.getByRole("complementary"));
  expect(menu.queryByRole("button", { name: "Acessos financeiros" })).not.toBeInTheDocument();
  expect(fetch.mock.calls.some(([url]) => url.endsWith("/acessos"))).toBe(false);
});

test("a própria concessão fica desativada para impedir alteração do próprio acesso", async () => {
  const user = userEvent.setup();
  acessosFinanceiros = [{ usuarioId: 101, nome: "Ana Real", email: "ana.real@seed.test", ativo: true, papeis: ["tesouraria"], concedidoEm: "2026-11-28T12:00:00Z" }];
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Acessos financeiros" }));
  const linhaAna = await screen.findByRole("row", { name: /Ana Real.*Financeiro/ });
  expect(within(linhaAna).getByRole("button", { name: "Alterar acesso de Ana Real" })).toBeDisabled();
  expect(within(linhaAna).getByRole("button", { name: "Revogar acesso de Ana Real" })).toBeDisabled();
  expect(within(linhaAna).getByText("Seu próprio acesso não pode ser alterado.")).toBeVisible();
  expect(fetch.mock.calls.some(([, opcoes]) => ["PUT", "DELETE"].includes(opcoes.method) && opcoes.headers?.Authorization?.includes("ana@seed.test"))).toBe(false);
});

test("falhas de PUT e DELETE mantêm a concessão e exibem o erro", async () => {
  const user = userEvent.setup();
  acessosFinanceiros = [{ usuarioId: 102, nome: "Bia Real", email: "bia.real@seed.test", ativo: true, papeis: ["tesouraria"], concedidoEm: "2026-11-28T12:00:00Z" }];
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Acessos financeiros" }));
  const linhaBia = await screen.findByRole("row", { name: /Bia Real.*Financeiro/ });

  falhaPutAcesso = { status: 409, mensagem: "Conflito ao alterar o acesso." };
  await user.click(within(linhaBia).getByRole("button", { name: "Alterar acesso de Bia Real" }));
  const editor = within(screen.getByRole("dialog", { name: "Acesso financeiro — Bia Real" }));
  await user.click(editor.getByRole("checkbox", { name: "Diretoria" }));
  await user.click(editor.getByRole("button", { name: "Salvar acesso" }));
  expect(await editor.findByRole("alert")).toHaveTextContent("Conflito ao alterar o acesso.");
  expect(screen.getByRole("row", { name: /Bia Real.*Financeiro/ })).toBeVisible();
  expect(screen.queryByRole("row", { name: /Bia Real.*Diretoria/ })).not.toBeInTheDocument();
  falhaPutAcesso = null;
  await user.click(editor.getByRole("button", { name: "Cancelar" }));

  falhaDeleteAcesso = { status: 403, mensagem: "Acesso negado para revogar o papel." };
  await user.click(screen.getByRole("button", { name: "Revogar acesso de Bia Real" }));
  const confirmacao = within(screen.getByRole("dialog", { name: "Revogar acesso de Bia Real?" }));
  await user.click(confirmacao.getByRole("button", { name: "Revogar acesso" }));
  expect(await confirmacao.findByRole("alert")).toHaveTextContent("Acesso negado para revogar o papel.");
  expect(screen.getByRole("row", { name: /Bia Real.*Financeiro/ })).toBeVisible();
});

test("403 da prestação orienta a conta e retorna à Home financeira", async () => {
  const user = userEvent.setup();
  responderPrestacao.mockReturnValue(json({ erro: { codigo: "sem_permissao", mensagem: "Acesso negado." } }, 403));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Prestação de contas" }));
  expect(await screen.findByText(/não tem acesso à prestação de contas/)).toBeVisible();
  expect(await screen.findByText(/Olá, Ana/)).toBeVisible();
  expect(fetch.mock.calls.some(([url]) => url.includes("/prestacao-contas?modo=mensal&inicio=") && url.includes("&fim=") && url.includes("&projeto=todos"))).toBe(true);
});

test("categorias distinguem carregamento, falha recuperável e lista vazia", async () => {
  const user = userEvent.setup();
  let liberar;
  responderCategorias
    .mockImplementationOnce(() => new Promise((resolve) => { liberar = resolve; }))
    .mockReturnValueOnce(json([]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  expect(screen.getByRole("status")).toHaveTextContent("Carregando categorias");
  liberar(json({}, 503));
  await screen.findByText("Não foi possível carregar as categorias financeiras.");
  await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByText("Nenhuma categoria financeira.")).toBeVisible();
  expect(responderCategorias.mock.calls.map(([url]) => url)).toEqual([URL_CATEGORIAS, URL_CATEGORIAS]);
});

test("lista ativa mostra os dois tipos e aplica só a consulta do filtro mais recente", async () => {
  const user = userEvent.setup();
  let atrasada;
  const ativas = [CATEGORIA_ENTRADA, CATEGORIA_SAIDA];
  responderCategorias
    .mockReturnValueOnce(json(ativas))
    .mockReturnValueOnce(json([...ativas, CATEGORIA_INATIVA]))
    .mockImplementationOnce(() => new Promise((resolve) => { atrasada = resolve; }))
    .mockReturnValueOnce(json([...ativas, CATEGORIA_INATIVA]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  expect(await screen.findByRole("row", { name: /Doação PF Entrada Ativa/ })).toBeVisible();
  expect(screen.getByRole("row", { name: /Serviços Saída Ativa/ })).toBeVisible();
  const filtro = screen.getByRole("checkbox", { name: "Mostrar inativas" });
  expect(filtro).not.toBeChecked();
  expect(screen.queryByText("Reembolsos")).not.toBeInTheDocument();
  await user.click(filtro);
  const linha = await screen.findByRole("row", { name: /Reembolsos Saída Inativa/ });
  expect(within(linha).queryByRole("button", { name: /Inativar/ })).not.toBeInTheDocument();
  await user.click(filtro);
  expect(screen.queryByText("Reembolsos")).not.toBeInTheDocument();
  await user.click(filtro);
  expect(await screen.findByText("Reembolsos")).toBeVisible();
  await act(async () => atrasada(json(ativas)));
  expect(screen.getByText("Reembolsos")).toBeVisible();
  expect(responderCategorias.mock.calls.map(([url]) => url)).toEqual([
    URL_CATEGORIAS, `${URL_CATEGORIAS}?incluir_inativas=true`,
    URL_CATEGORIAS, `${URL_CATEGORIAS}?incluir_inativas=true`,
  ]);
});

test.each(["GET", "POST"])("403 em %s oculta lista e ações da gestão", async (metodo) => {
  const user = userEvent.setup();
  responderCategorias.mockImplementation((_, opcoes) => opcoes.method === metodo ? json({}, 403) : json([CATEGORIA_SAIDA]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  if (metodo === "POST") {
    await screen.findByText("Serviços");
    const modal = await novaCategoria(user, "Materiais");
    await user.click(modal.getByRole("button", { name: "Salvar categoria" }));
  }
  expect(await screen.findByText(/Acesso negado à gestão de categorias/)).toBeVisible();
  expect(screen.queryByText("Serviços")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Nova categoria" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test.each(["POST", "PATCH"])("409 em %s mantém lista, formulário e os valores digitados", async (metodo) => {
  const user = userEvent.setup();
  const mensagem = "Já existe uma categoria com este nome.";
  const digitado = "sERviçOS";
  const base = [CATEGORIA_SAIDA, CATEGORIA_ENTRADA];
  let salvas = base;
  const gravar = jest.fn()
    .mockReturnValueOnce(json({ erro: { codigo: "nome_repetido", mensagem } }, 409))
    .mockImplementation((dados) => {
      const salva = { ...CATEGORIA_ENTRADA, ...dados };
      salvas = [CATEGORIA_SAIDA, salva];
      return json(salva, metodo === "POST" ? 201 : 200);
    });
  responderCategorias.mockImplementation((_, opcoes) => opcoes.method === "GET" ? json(salvas) : gravar(JSON.parse(opcoes.body)));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  await screen.findByText("Serviços");
  let modal;
  if (metodo === "POST") {
    modal = await novaCategoria(user, digitado);
    await user.selectOptions(modal.getByRole("combobox", { name: "Tipo" }), "entrada");
  } else {
    await user.click(screen.getByRole("button", { name: "Renomear Doação PF" }));
    modal = within(screen.getByRole("dialog", { name: "Renomear categoria" }));
    await user.clear(modal.getByRole("textbox", { name: "Nome" }));
    await user.type(modal.getByRole("textbox", { name: "Nome" }), digitado);
  }
  const nome = modal.getByRole("textbox", { name: "Nome" });
  await user.click(modal.getByRole("button", { name: "Salvar categoria" }));
  await modal.findByText(mensagem);
  expect(nome).toHaveAccessibleDescription(mensagem);
  expect(nome).toHaveAttribute("aria-invalid", "true");
  expect(nome).toHaveValue(digitado);
  if (metodo === "POST") expect(modal.getByRole("combobox", { name: "Tipo" })).toHaveValue("entrada");
  expect(screen.getByText("Serviços")).toBeVisible();
  expect(screen.getByText("Doação PF")).toBeVisible();
  expect(responderOpcoes).toHaveBeenCalledTimes(1);
  await user.clear(nome);
  await user.type(nome, "Doações de eventos");
  expect(nome).toHaveAttribute("aria-invalid", "false");
  await user.click(modal.getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByText("Doações de eventos")).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("alterações chegam aos seletores e o lançamento mantém a categoria inativa após recarga", async () => {
  const user = userEvent.setup();
  const novo = { id: 24, nome: "Materiais", tipo: "saida", ativa: true };
  let saida = CATEGORIA_SAIDA;
  let criada;
  responderCategorias.mockImplementation((url, opcoes) => {
    if (opcoes.method === "POST") {
      criada = novo;
      return json(criada, 201);
    }
    if (opcoes.method === "PATCH") {
      saida = { ...saida, ...JSON.parse(opcoes.body) };
      rubricaDoLancamento = saida.nome;
      return json(saida);
    }
    return json([CATEGORIA_ENTRADA, saida, criada].filter((c) => c && (c.ativa || url.includes("?"))));
  });
  responderOpcoes.mockImplementation(() => json({
    categorias: { entrada: [CATEGORIA_ENTRADA.nome], saida: [saida, criada].filter((c) => c?.ativa).map((c) => c.nome) },
  }));
  const { unmount } = render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  const formulario = await novaCategoria(user, "Materiais");
  await user.click(formulario.getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByText("Materiais")).toBeVisible();
  const novoLancamento = await abrirNovoLancamento(user);
  expect(novoLancamento.getByRole("option", { name: "Materiais" })).toBeInTheDocument();
  await user.click(novoLancamento.getByRole("button", { name: "Entrada" }));
  expect(novoLancamento.queryByRole("option", { name: "Materiais" })).not.toBeInTheDocument();
  await user.click(novoLancamento.getByRole("button", { name: "Cancelar" }));

  await user.click(await screen.findByText("Lançamento da Ana"));
  const descricaoEmEdicao = screen.getByDisplayValue("Lançamento da Ana");
  await user.type(descricaoEmEdicao, " em edição");
  await abrirCategorias(user);
  await user.click(await screen.findByRole("button", { name: "Renomear Serviços" }));
  const editar = within(screen.getByRole("dialog", { name: "Renomear categoria" }));
  await user.clear(editar.getByRole("textbox", { name: "Nome" }));
  await user.type(editar.getByRole("textbox", { name: "Nome" }), "Apoio técnico");
  await user.click(editar.getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByRole("option", { name: "Apoio técnico", selected: true })).toBeInTheDocument();
  expect(descricaoEmEdicao).toHaveValue("Lançamento da Ana em edição");
  const cabecalhoDetalhe = screen.getByRole("heading", { name: "Lançamento" }).parentElement;
  await user.click(within(cabecalhoDetalhe).getByRole("button"));
  const lancamentoRenomeado = await abrirNovoLancamento(user);
  expect(lancamentoRenomeado.getByRole("option", { name: "Apoio técnico" })).toBeInTheDocument();
  expect(lancamentoRenomeado.queryByRole("option", { name: "Serviços" })).not.toBeInTheDocument();
  await user.click(lancamentoRenomeado.getByRole("button", { name: "Cancelar" }));
  expect(await screen.findByRole("row", { name: /Lançamento da Ana.*Apoio técnico/ })).toBeVisible();

  await abrirCategorias(user);
  await user.click(await screen.findByRole("button", { name: "Inativar Apoio técnico" }));
  const inativar = within(screen.getByRole("dialog", { name: "Inativar categoria" }));
  expect(responderCategorias.mock.calls.filter(([, o]) => o.method === "PATCH")).toHaveLength(1);
  await user.click(inativar.getByRole("button", { name: "Inativar" }));
  await waitFor(() => expect(screen.queryByText("Apoio técnico")).not.toBeInTheDocument());
  await user.click(screen.getByRole("checkbox", { name: "Mostrar inativas" }));
  expect(await screen.findByRole("row", { name: /Apoio técnico Saída Inativa/ })).toBeVisible();
  const lancamentoAposInativar = await abrirNovoLancamento(user);
  expect(lancamentoAposInativar.queryByRole("option", { name: "Apoio técnico" })).not.toBeInTheDocument();
  await user.click(lancamentoAposInativar.getByRole("button", { name: "Cancelar" }));
  expect(await screen.findByRole("row", { name: /Lançamento da Ana.*Apoio técnico/ })).toBeVisible();
  await user.click(screen.getByText("Lançamento da Ana"));
  expect(screen.getByRole("option", { name: "Apoio técnico", selected: true })).toBeInTheDocument();

  const gravacoes = responderCategorias.mock.calls
    .filter(([, opcoes]) => opcoes.method !== "GET")
    .map(([url, opcoes]) => [url, opcoes.method, JSON.parse(opcoes.body)]);
  expect(gravacoes).toEqual([
    [URL_CATEGORIAS, "POST", { nome: "Materiais", tipo: "saida" }],
    [`${URL_CATEGORIAS}/21`, "PATCH", { nome: "Apoio técnico" }],
    [`${URL_CATEGORIAS}/21`, "PATCH", { ativa: false }],
  ]);
  expect(responderOpcoes).toHaveBeenCalledTimes(4);

  await sair(user);
  unmount();
  window.history.replaceState(null, "", ENDERECO_CADASTROS_FINANCEIROS);
  render(<App />);
  await entrar(user, "ana@seed.test");
  await screen.findByRole("row", { name: /Materiais Saída Ativa/ });
  expect(screen.queryByText("Apoio técnico")).not.toBeInTheDocument();
  await user.click(screen.getByRole("checkbox", { name: "Mostrar inativas" }));
  expect(await screen.findByRole("row", { name: /Apoio técnico Saída Inativa/ })).toBeVisible();

  await sair(user);
  await entrar(user, "bia@seed.test");
  expect(await screen.findByText(/Acesso negado à gestão de categorias/)).toBeVisible();
  const lancamentoAposRecarga = await abrirNovoLancamento(user);
  expect(lancamentoAposRecarga.queryByRole("option", { name: "Apoio técnico" })).not.toBeInTheDocument();
  await user.click(lancamentoAposRecarga.getByRole("button", { name: "Cancelar" }));
  await user.click(await screen.findByRole("row", { name: /Lançamento da Bia.*Apoio técnico/ }));
  expect(screen.getByRole("option", { name: "Apoio técnico", selected: true })).toBeInTheDocument();
}, 30000);

test("falha em opções oferece nova leitura e ignora a resposta depois de sair", async () => {
  const user = userEvent.setup();
  const nova = { id: 24, nome: "Materiais", tipo: "saida", ativa: true };
  let liberar;
  responderCategorias
    .mockReturnValueOnce(json([CATEGORIA_SAIDA]))
    .mockReturnValueOnce(json(nova, 201))
    .mockReturnValue(json([CATEGORIA_SAIDA, nova]));
  responderOpcoes
    .mockImplementationOnce(() => json({ categorias: { entrada: [], saida: ["Serviços"] } }))
    .mockReturnValueOnce(json({}, 503))
    .mockImplementationOnce(() => new Promise((resolve) => { liberar = resolve; }));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  const modal = await novaCategoria(user, "Materiais");
  await user.click(modal.getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByText(/Categoria salva.*opções de lançamento/)).toBeVisible();
  expect(await screen.findByText("Materiais")).toBeVisible();
  const chamadasCategoria = responderCategorias.mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(responderOpcoes).toHaveBeenCalledTimes(3);
  expect(responderCategorias).toHaveBeenCalledTimes(chamadasCategoria);

  await sair(user);
  await entrar(user, "bia@seed.test");
  const lancamento = await abrirNovoLancamento(user);
  liberar(json({ categorias: { entrada: [], saida: ["Materiais"] } }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(lancamento.getByRole("option", { name: "Serviços" })).toBeInTheDocument();
  expect(lancamento.queryByRole("option", { name: "Materiais" })).not.toBeInTheDocument();
});

test("consulta anterior à gravação não sobrescreve a lista e a releitura pode ser repetida", async () => {
  const user = userEvent.setup();
  const nova = { id: 24, nome: "Materiais", tipo: "saida", ativa: true };
  let liberar;
  responderCategorias
    .mockImplementationOnce(() => new Promise((resolve) => { liberar = resolve; }))
    .mockReturnValueOnce(json(nova, 201))
    .mockReturnValueOnce(json({}, 503))
    .mockReturnValueOnce(json([CATEGORIA_SAIDA, nova]));
  render(<App />);
  await entrar(user, "ana@seed.test");
  await abrirCategorias(user);
  const modal = await novaCategoria(user, "Materiais");
  await user.click(modal.getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByText(/Categoria salva.*atualizar a lista/)).toBeVisible();
  liberar(json([CATEGORIA_SAIDA]));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(screen.getByText("Materiais")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByText("Serviços")).toBeVisible();
  expect(screen.getByText("Materiais")).toBeVisible();
  expect(responderCategorias.mock.calls.map(([, opcoes]) => opcoes.method)).toEqual(["GET", "POST", "GET", "GET"]);
});

test("Financeiro -> Projetos mescla coordenação/status e sincroniza criação e edição", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Projetos" }));

  const linhaInicial = await screen.findByRole("row", { name: /Projeto 1 autorizado/ });
  expect(within(linhaInicial).getByText("Ana Real")).toBeVisible();
  expect(within(linhaInicial).getByText("Em andamento")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Novo projeto" }));
  const modalNovo = within(screen.getByRole("dialog", { name: "Novo projeto" }));
  await user.type(modalNovo.getAllByRole("textbox")[0], "Projeto Novo Financeiro");
  const [eixo, coord] = modalNovo.getAllByRole("combobox");
  await user.selectOptions(eixo, "1");
  await user.selectOptions(coord, "102");
  await user.click(modalNovo.getByRole("button", { name: "Criar projeto" }));

  const linhaNova = await screen.findByRole("row", { name: /Projeto Novo Financeiro/ });
  expect(within(linhaNova).getByText("Bia Real")).toBeVisible();
  expect(within(linhaNova).getByText("Em andamento")).toBeVisible();

  await user.click(linhaInicial);
  await user.click(await screen.findByRole("button", { name: "Configurações do projeto" }));
  const modalEditar = within(screen.getByRole("dialog", { name: "Configurações do projeto" }));
  const selectsEditar = modalEditar.getAllByRole("combobox");
  await user.selectOptions(selectsEditar[1], "Encerrado");
  await user.click(modalEditar.getByRole("button", { name: "Salvar alterações" }));
  await user.click(await screen.findByRole("button", { name: "← Voltar para projetos" }));

  const linhaEditada = await screen.findByRole("row", { name: /Projeto Real|Projeto 1 autorizado/ });
  expect(within(linhaEditada).getByText("Encerrado")).toBeVisible();
});



test("403 de pessoas não apaga os dados do portal financeiro", async () => {
  // Regressao: o tratamento de 403 morava dentro de `executar()`, cujos 17
  // chamadores sao todos `apiPessoas.*`. Uma recusa de pessoas esvaziava
  // lancamentos, contas, projetos e prestacao do portal financeiro — que a
  // conta pode ver — e so voltava com novo login. A recusa de um modulo nao
  // pode derrubar a tela do outro.
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await user.click(await screen.findByRole("button", { name: "Lançamentos" }));
  expect(await screen.findByText("Lançamento da Ana")).toBeVisible();

  await user.click(await screen.findByRole("button", { name: "Projetos" }));
  await screen.findByRole("row", { name: /Projeto 1 autorizado/ });
  falhaCriarProjeto = "Seu perfil não pode criar projetos.";
  await user.click(screen.getByRole("button", { name: "Novo projeto" }));
  const modalNovo = within(screen.getByRole("dialog", { name: "Novo projeto" }));
  await user.type(modalNovo.getAllByRole("textbox")[0], "Projeto Recusado");
  const [eixo, coord] = modalNovo.getAllByRole("combobox");
  await user.selectOptions(eixo, "1");
  await user.selectOptions(coord, "102");
  await user.click(modalNovo.getByRole("button", { name: "Criar projeto" }));
  expect(await screen.findByText("Seu perfil não pode criar projetos.")).toBeVisible();

  // O que a recusa de pessoas nao pode ter levado junto.
  await user.click(await screen.findByRole("button", { name: "Lançamentos" }));
  expect(await screen.findByText("Lançamento da Ana")).toBeVisible();
  expect(screen.getByRole("row", { name: /Projeto 1 autorizado/ })).toBeTruthy();
});

/* ----------------------------------------------- sessão sobrevive ao F5 */
const CHAVE = "mdca-sessao";

test("o token entra no sessionStorage ao entrar e sai ao sair", async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(sessionStorage.getItem(CHAVE)).toBeNull();
  await entrar(user, "ana@seed.test");
  await screen.findByText(/Olá, Ana/);
  expect(sessionStorage.getItem(CHAVE)).toBe("tk-ana@seed.test");

  await sair(user);
  await screen.findByPlaceholderText("voce@mdca.org.br");
  // Sair tem de limpar: senão o próximo F5 ressuscitaria a conta que saiu.
  expect(sessionStorage.getItem(CHAVE)).toBeNull();
});

/* Recarregar a pagina: o App adota o token guardado e reconstroi a sessao pelo
   servidor. Nao uso `jest.resetModules()` aqui — ele daria ao App uma instancia
   de React diferente da que o `render` usa, e os hooks quebram. */

test("recarregar a página mantém a sessão, sem pedir senha de novo", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await entrar(user, "ana@seed.test");
  await screen.findByText(/Olá, Ana/);
  unmount();

  render(<App />);
  expect(await screen.findByText(/Olá, Ana/)).toBeVisible();
  expect(screen.queryByPlaceholderText("voce@mdca.org.br")).not.toBeInTheDocument();
  // Os dados da conta vieram do servidor, nao do navegador.
  expect(fetch.mock.calls.some(([url]) => url === `${PES}/auth/eu`)).toBe(true);
});

test("sem token guardado, vai direto para o login sem chamar o servidor", async () => {
  render(<App />);
  expect(await screen.findByPlaceholderText("voce@mdca.org.br")).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test("token inválido cai no login em silêncio, sem erro na tela", async () => {
  sessionStorage.setItem(CHAVE, "tk-que-nao-existe-mais");
  render(<App />);
  expect(await screen.findByPlaceholderText("voce@mdca.org.br")).toBeVisible();
  // Sessao que expirou nao e erro: nada de alarme vermelho para quem so voltou.
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(sessionStorage.getItem(CHAVE)).toBeNull();
});

test("só o token vai para o armazenamento do navegador", async () => {
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await screen.findByText(/Olá, Ana/);

  expect(Object.keys(sessionStorage)).toEqual([CHAVE]);
  // Nome da conta, dado financeiro e papeis ficam de fora — se um dia alguem
  // guardar o objeto do usuario "para acelerar o boot", este teste cai.
  const guardado = JSON.stringify({ ...sessionStorage, ...localStorage });
  for (const vazamento of ["Ana Real", "Lançamento da Ana", "administrar", "portais"]) {
    expect(guardado).not.toContain(vazamento);
  }
  // O e-mail nao entra nesta lista porque o token FALSO deste arquivo e
  // `tk-<email>`; o token real e um JWT e nao carrega e-mail em claro.
});

/* ------------------------------------------------- olho da senha no login */
const campoSenha = () => screen.getByPlaceholderText("••••••••");

test("o olho mostra e esconde a senha digitada", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByPlaceholderText("voce@mdca.org.br"), "ana@seed.test");
  await user.type(campoSenha(), "senha-certa-longa");

  // Escondida por padrão: mostrar é escolha de quem digita, a cada vez.
  expect(campoSenha()).toHaveAttribute("type", "password");

  await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
  expect(campoSenha()).toHaveAttribute("type", "text");
  expect(campoSenha()).toHaveValue("senha-certa-longa");

  await user.click(screen.getByRole("button", { name: "Ocultar senha" }));
  expect(campoSenha()).toHaveAttribute("type", "password");
});

test("clicar no olho não tenta entrar", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByPlaceholderText("voce@mdca.org.br"), "ana@seed.test");
  await user.type(campoSenha(), "senha-certa-longa");
  await user.click(screen.getByRole("button", { name: "Mostrar senha" }));

  // Dentro de um <form>, botão sem `type="button"` é submit por padrão —
  // o olho mandaria o login. Nenhuma chamada pode ter saído.
  expect(fetch.mock.calls.some(([url]) => url === `${PES}/auth/login`)).toBe(false);
  expect(campoSenha()).toBeVisible();
});

/* ------------------------------------------------- fotos vindas do servidor */
/* jsdom nao implementa object URL. Stub que ainda permite CONTAR revogacoes —
   e a revogacao que importa: sem ela o navegador segura a foto da conta que
   saiu pelo resto da sessao. */
function stubDeObjectURL() {
  const criadas = [];
  const revogadas = [];
  let n = 0;
  URL.createObjectURL = jest.fn(() => { const u = `blob:foto-${++n}`; criadas.push(u); return u; });
  URL.revokeObjectURL = jest.fn((u) => revogadas.push(u));
  return { criadas, revogadas };
}

test("foto de perfil vem do servidor e é revogada no logout", async () => {
  const urls = stubDeObjectURL();
  fotosNoServidor.pessoa = [101]; // Ana
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await screen.findByText(/Olá, Ana/);

  // O indice vem no login; os bytes so quando alguma tela pede a imagem.
  await waitFor(() => expect(fetch.mock.calls.some(([u]) => u === `${PES}/fotos/pessoa`)).toBe(true));
  await waitFor(() => expect(urls.criadas.length).toBeGreaterThan(0));

  await sair(user);
  await screen.findByPlaceholderText("voce@mdca.org.br");
  // Toda imagem criada tem de ter sido devolvida.
  expect(urls.revogadas.sort()).toEqual(urls.criadas.sort());
});

test("conta sem foto não busca imagem nenhuma", async () => {
  stubDeObjectURL();
  const user = userEvent.setup();
  render(<App />);
  await entrar(user, "ana@seed.test");
  await screen.findByText(/Olá, Ana/);
  await waitFor(() => expect(fetch.mock.calls.some(([u]) => u === `${PES}/fotos/pessoa`)).toBe(true));
  // O indice veio vazio: pedir a imagem daria 404 a cada render.
  expect(fetch.mock.calls.some(([u]) => String(u).startsWith(`${PES}/fotos/pessoa/`))).toBe(false);
});

test("fotos antigas do localStorage são apagadas no primeiro carregamento", async () => {
  // Como ficavam antes: perfis e galeria no mesmo registro.
  localStorage.setItem("mdca-fotos", JSON.stringify({
    perfis: { "crianca:7": "data:image/jpeg;base64,AAAA", "pessoa:101": "data:image/jpeg;base64,BBBB" },
    galeria: [{ id: "f1", projetoId: 1, src: "data:image/jpeg;base64,CCCC" }],
  }));
  stubDeObjectURL();
  render(<App />);
  await screen.findByPlaceholderText("voce@mdca.org.br");

  const guardado = JSON.parse(localStorage.getItem("mdca-fotos"));
  // Foto de crianca nao pode sobrar no navegador para a proxima pessoa.
  expect(guardado.perfis).toBeUndefined();
  expect(JSON.stringify(guardado)).not.toContain("AAAA");
  // A galeria ainda nao foi migrada: e outra estrutura, e continua aqui.
  expect(guardado.galeria).toHaveLength(1);
});
