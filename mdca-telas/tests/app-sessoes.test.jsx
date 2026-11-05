/* O App inteiro, nos dois pontos da revisão do PR #13 que só aparecem com
   troca de conta: a demonstração preserva pedidos e acessos, e uma resposta
   atrasada da sessão que saiu não afeta a que entrou. */
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.jsx";

const FIN = "http://financeiro.test/api/v1";
const PES = "http://pessoas.test/api/v1";
const json = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });

const CONTAS_REAIS = {
  "ana@seed.test": { id: 101, nome: "Ana Real", descricao: "Lançamento da Ana" },
  "bia@seed.test": { id: 102, nome: "Bia Real", descricao: "Lançamento da Bia" },
};
let deleteAtrasado;

function apiFalsa() {
  const porToken = {};
  global.fetch = jest.fn(async (url, opcoes = {}) => {
    const caminho = url.split("?")[0];
    const metodo = opcoes.method ?? "GET";
    if (metodo === "POST" && caminho === `${PES}/auth/login`) {
      const { email } = JSON.parse(opcoes.body);
      porToken[`tk-${email}`] = CONTAS_REAIS[email];
      return json({ token: `tk-${email}` });
    }
    const conta = porToken[(opcoes.headers?.Authorization || "").replace("Bearer ", "")];
    if (!conta) return json({ erro: { codigo: "nao_autenticado", mensagem: "Faça login" } }, 401);
    if (caminho === `${FIN}/auth/eu`) {
      return json({ id: conta.id, nome: conta.nome, email: "x", papeis: ["admin"], permissoes: { ver: true, lancar: true, prestacaoContas: true, administrar: true } });
    }
    if (caminho === `${FIN}/projetos`) return json([{ id: 1, nome: "Projeto Real", tipo: "projeto_da_casa", ativo: true }]);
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

async function entrar(user, email, senha) {
  await user.type(await screen.findByPlaceholderText("voce@mdca.org.br"), email);
  await user.type(screen.getByPlaceholderText("••••••••"), senha);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
}
async function sair(user) {
  await user.click(await screen.findByRole("button", { name: "Menu da conta" }));
  await user.click(screen.getByRole("button", { name: "Sair" }));
}

beforeEach(() => { apiFalsa(); });

test("demonstração: Psicologia pede, Administrativo aprova, e o acesso sobrevive a uma sessão real no meio", async () => {
  const user = userEvent.setup();
  render(<App />);

  await entrar(user, "psicologia@mdca.org.br", "mdca");
  await user.click(await screen.findByRole("button", { name: "Solicitar acesso" }));
  await user.click(screen.getByRole("button", { name: "Enviar solicitação" }));
  await sair(user);

  await entrar(user, "adm@mdca.org.br", "mdca");
  await user.click(await screen.findByRole("button", { name: /Solicitações de acesso/ }));
  await user.click(await screen.findByRole("button", { name: "Aprovar" }));
  await sair(user);

  // Conta real entra e sai: não pode levar nem apagar o que é da demonstração.
  await entrar(user, "ana@seed.test", "qualquer");
  expect(await screen.findByText(/Olá, Ana/)).toBeInTheDocument();
  await sair(user);

  await entrar(user, "psicologia@mdca.org.br", "mdca");
  expect(await screen.findByRole("button", { name: "Prestação de contas" })).toBeInTheDocument();
}, 30000);

test("resposta atrasada da sessão que saiu não afeta a sessão nova", async () => {
  const user = userEvent.setup();
  render(<App />);

  await entrar(user, "ana@seed.test", "qualquer");
  await user.click(await screen.findByRole("button", { name: "Lançamentos" }));
  await user.click(await screen.findByText("Lançamento da Ana"));
  await user.click(screen.getByRole("button", { name: "Excluir" }));
  const confirmacao = await screen.findByRole("dialog", { name: "Excluir este lançamento?" });
  await user.click(within(confirmacao).getByRole("button", { name: "Excluir" }));
  await waitFor(() => expect(deleteAtrasado).toBeDefined());
  await user.keyboard("{Escape}");
  await sair(user);

  await entrar(user, "bia@seed.test", "qualquer");
  expect(await screen.findByText(/Olá, Bia/)).toBeInTheDocument();

  deleteAtrasado(json({ erro: { codigo: "nao_autenticado", mensagem: "Faça login" } }, 401));
  await new Promise((r) => setTimeout(r, 50));

  expect(screen.getByText(/Olá, Bia/)).toBeInTheDocument();
  expect(screen.queryByText("Lançamento excluído.")).not.toBeInTheDocument();
  expect(screen.queryByText("Sua sessão terminou. Entre novamente.")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Lançamentos" }));
  expect(await screen.findByText("Lançamento da Bia")).toBeInTheDocument();
  expect(screen.queryByText("Lançamento da Ana")).not.toBeInTheDocument();
}, 30000);
