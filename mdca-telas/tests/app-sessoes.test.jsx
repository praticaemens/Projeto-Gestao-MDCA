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

beforeEach(() => { apiFalsa(); });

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
