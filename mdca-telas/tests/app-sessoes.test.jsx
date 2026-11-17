/* O App inteiro contra as duas APIs (falsas): cada papel abre o portal certo,
   não existe mais conta de demonstração, e uma resposta atrasada da sessão que
   saiu não afeta a que entrou. */
import { render, screen, within, waitFor } from "@testing-library/react";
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
};
let deleteAtrasado;
let responderAuditoria;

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
    if (caminho === `${PES}/projetos`) return pagina([{ id: 1, nome: "Projeto Real", tipo: "projeto_da_casa", ativo: true, criadoEm: "2026-02-01T00:00:00Z" }]);
    if (caminho === `${PES}/projetos/membros`) return json([{ projetoId: 1, usuarioId: conta.id, nome: conta.nome, email: "x", papeis: [conta.papel], papelNoProjeto: "membro", nascimento: null }]);
    if (caminho === `${PES}/eixos-de-atuacao`) return pagina([{ id: 1, codigo: "educacao", nome: "Educação" }]);
    if (caminho === `${PES}/usuarios`) return pagina([{ id: conta.id, nome: conta.nome, email: "x", ativo: true, papeis: [conta.papel], nascimento: null }]);
    if ([`${PES}/criancas`, `${PES}/eventos`, `${PES}/solicitacoes`, `${PES}/fichas`, `${PES}/atendimentos`].includes(caminho)) return json([]);
    // ---- financeiro
    if (caminho === `${FIN}/auth/eu`) {
      const admin = conta.papel === "admin";
      return json({ id: conta.id, nome: conta.nome, email: "x", papeis: [conta.papel], permissoes: { ver: true, lancar: true, prestacaoContas: admin, administrar: admin } });
    }
    if (caminho === `${FIN}/contas-financeiras`) return json([{ id: 11, projetoId: 1, nome: "Conta Real", ativa: true }]);
    if (caminho === `${FIN}/opcoes`) return json({ categorias: { saida: ["Serviços"], entrada: ["Doação PF"] } });
    if (caminho === `${FIN}/auditoria`) return responderAuditoria(url, opcoes);
    if (caminho === `${FIN}/lancamentos`) {
      return json({ itens: [{ id: conta.id, tipo: "saida", valor: -10, data: "01/07", dataISO: "2026-07-01", vencimentoISO: null, descricao: conta.descricao, rubrica: "Serviços", status: "Pago", projetoId: 1, contaFinanceiraId: 11, conta: "Conta Real", fonteRecurso: "Doações", formaPagamento: "PIX", contato: "", observacoes: "", comprovante: null }], total: 1, pagina: 1, tamanho: 500 });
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
  responderAuditoria = jest.fn();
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
  expect(screen.getByText("Página 1 de 2")).toBeVisible();
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(within(lista).getAllByRole("button").map((b) => b.textContent)).toEqual(primeiraPaginaAuditoria.map(({ id }) => `Ver evento #${id}`));
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  expect(screen.getByRole("status")).toHaveTextContent("Carregando auditoria");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  liberarSegunda(respostaAuditoria(segundaPaginaAuditoria, 2));

  const segundaLista = await screen.findByRole("table");
  expect(screen.getByText("Total de eventos: 12")).toBeVisible();
  expect(screen.getByText("Página 2 de 2")).toBeVisible();
  expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
  expect(within(segundaLista).getAllByRole("button").map((b) => b.textContent)).toEqual(["Ver evento #2", "Ver evento #1"]);
  const verEvento = within(segundaLista).getByRole("button", { name: "Ver evento #2" });
  await user.click(verEvento);
  const painel = screen.getByRole("region", { name: "Evento #2" });
  const detalhe = within(painel);
  expect(detalhe.getByText("Bia Real")).toBeVisible();
  expect(painel.querySelector("time")).toHaveAttribute("datetime", eventoAuditoria.ocorridoEm);
  expect(detalhe.getByText("editar")).toBeVisible();
  expect(detalhe.getByText("lancamento #19")).toBeVisible();
  expect(detalhe.getByRole("region", { name: "Antes" })).toHaveTextContent('"valor": -150');
  expect(detalhe.getByRole("region", { name: "Depois" })).toHaveTextContent('"valor": -180');
  expect(detalhe.getAllByRole("button")).toEqual([detalhe.getByRole("button", { name: "Fechar detalhe" })]);
  await user.click(detalhe.getByRole("button", { name: "Fechar detalhe" }));
  expect(screen.getByText("Página 2 de 2")).toBeVisible();
  expect(verEvento).toHaveFocus();

  await user.click(screen.getByRole("button", { name: "Ver evento #1" }));
  const criacao = within(screen.getByRole("region", { name: "Evento #1" }));
  expect(criacao.getByText("Usuário #102")).toBeVisible();
  expect(criacao.getByRole("region", { name: "Antes" })).toHaveTextContent("Estado indisponível.");
  await user.click(criacao.getByRole("button", { name: "Fechar detalhe" }));
  await user.click(screen.getByRole("button", { name: "Anterior" }));
  expect(await screen.findByText("Página 1 de 2")).toBeVisible();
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
  expect(await screen.findByText("Página 2 de 2")).toBeVisible();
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
