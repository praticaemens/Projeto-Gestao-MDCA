import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PainelFinanceiro } from "../src/features/financeiro/PainelFinanceiro.jsx";
import { dataLocalISO } from "../src/lib/datas.js";

test("calcula indicadores, renderiza gráfico composto e alterna granularidade", async () => {
  const user = userEvent.setup();
  const hoje = dataLocalISO();
  const lancamentos = [
    { id: 1, projetoId: 1, dataISO: hoje, valor: 100, status: "Recebido", rubrica: "Doação PF", descricao: "Doação mensal" },
    { id: 2, projetoId: 1, dataISO: hoje, valor: -40, status: "Pago", rubrica: "Material didático", descricao: "Papelaria" },
    { id: 3, projetoId: 1, dataISO: hoje, vencimentoISO: hoje, valor: -25, status: "A pagar", rubrica: "Logística", descricao: "Frete" },
  ];
  const { container } = render(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={lancamentos}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      onVerLancamentos={() => {}}
      onAbrirLancamento={() => {}}
    />
  );
  const indicadores = within(container.querySelector(".financeiro-home-cards"));

  expect(indicadores.getByText(/R\$\s*60,00/)).toBeInTheDocument();
  expect(indicadores.getByText(/R\$\s*100,00/)).toBeInTheDocument();
  expect(indicadores.getByText(/R\$\s*40,00/)).toBeInTheDocument();
  expect(screen.getByText("Material didático")).toBeInTheDocument();
  expect(screen.getByRole("group", { name: /Entradas e saídas por mês/ })).toBeInTheDocument();

  await user.selectOptions(screen.getByRole("combobox", { name: "Visualização do gráfico financeiro" }), "diaria");
  expect(screen.getByRole("group", { name: /Entradas e saídas por dia/ })).toBeInTheDocument();
});

test("exibe gráfico de rosca de gastos por categoria e estado vazio sem despesas", () => {
  const hoje = dataLocalISO();
  const { rerender } = render(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={[
        { id: 1, projetoId: 1, dataISO: hoje, valor: -300, status: "Pago", rubrica: "Alimentação", descricao: "Lanche" },
        { id: 2, projetoId: 1, dataISO: hoje, valor: -100, status: "Pago", rubrica: "Transporte", descricao: "Van" },
      ]}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      onVerLancamentos={() => {}}
      onAbrirLancamento={() => {}}
    />
  );

  expect(screen.getByRole("img", { name: /Gastos por categoria totalizando R\$\s*400,00/ })).toBeInTheDocument();
  expect(screen.getByText("Alimentação")).toBeInTheDocument();
  expect(screen.getByText(/75%/)).toBeInTheDocument();
  expect(screen.getByText("Transporte")).toBeInTheDocument();
  expect(screen.getByText(/25%/)).toBeInTheDocument();

  rerender(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={[
        { id: 1, projetoId: 1, dataISO: hoje, valor: 500, status: "Recebido", rubrica: "Doação PF", descricao: "Aporte" },
      ]}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      onVerLancamentos={() => {}}
      onAbrirLancamento={() => {}}
    />
  );

  expect(screen.getByText("Nenhum gasto concluído neste período.")).toBeInTheDocument();
});

test("alterna abas de distribuição (Projeto/Conta) e bloco operacional (Vencimentos/Sem comprovante) abrindo lançamento", async () => {
  const user = userEvent.setup();
  const hoje = dataLocalISO();
  const onAbrirLancamento = jest.fn();
  const saidaSemNF = { id: 10, projetoId: 1, dataISO: hoje, valor: -180, status: "Pago", rubrica: "Materiais", descricao: "Compra sem recibo", comprovante: null };
  const vencimento = { id: 11, projetoId: 1, dataISO: hoje, vencimentoISO: hoje, valor: -90, status: "A pagar", rubrica: "Energia", descricao: "Conta de luz", comprovante: { nome: "boleto.pdf" } };

  render(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={[
        { id: 1, projetoId: 1, dataISO: hoje, valor: 1000, status: "Recebido", rubrica: "Doação PF", descricao: "Doação" },
        saidaSemNF,
        vencimento,
      ]}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      contasFinanceiras={[{ id: 5, projetoId: 1, nome: "Conta Projeto A", ativa: true, saldo: 820 }]}
      onVerLancamentos={() => {}}
      onAbrirLancamento={onAbrirLancamento}
    />
  );

  expect(screen.getByRole("group", { name: "Distribuição financeira por projeto" })).toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Por Conta financeira" }));
  expect(screen.getByRole("group", { name: "Distribuição financeira por conta financeira" })).toBeInTheDocument();

  await user.click(screen.getByRole("tab", { name: /Sem comprovante \(1\)/ }));
  await user.click(screen.getByRole("button", { name: /Compra sem recibo/ }));
  expect(onAbrirLancamento).toHaveBeenCalledWith(saidaSemNF);
});

test("exibe card compacto de Patrimônio quando disponível e degrada graciosamente em erro/403", async () => {
  const hoje = dataLocalISO();
  const resumo = {
    saldoContas: 5000,
    valorItensConsumo: 400,
    valorItensPermanentesAquisicao: 2500,
    valorItensPermanentesContabil: 2100,
    valorInventarioAtivo: 2500,
    patrimonioTotal: 7500,
    itensAtivos: 8,
    itensBaixados: 1,
  };
  const carregarOk = jest.fn().mockResolvedValue(resumo);
  const { rerender } = render(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={[{ id: 1, projetoId: 1, dataISO: hoje, valor: 200, status: "Recebido", rubrica: "Doação PF", descricao: "Aporte" }]}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      carregarResumoPatrimonio={carregarOk}
      onVerLancamentos={() => {}}
      onAbrirLancamento={() => {}}
    />
  );

  const cardPatrimonio = await screen.findByRole("region", { name: "Resumo patrimonial" });
  expect(within(cardPatrimonio).getByText(/R\$\s*7\.500,00/)).toBeInTheDocument();
  expect(within(cardPatrimonio).getByText(/R\$\s*5\.000,00/)).toBeInTheDocument();
  expect(within(cardPatrimonio).getAllByText(/R\$\s*2\.500,00/)).toHaveLength(2);
  expect(within(cardPatrimonio).getByText(/8 itens ativos/)).toBeInTheDocument();
  expect(within(cardPatrimonio).getByText(/Consumo R\$\s*400,00/)).toBeInTheDocument();
  expect(within(cardPatrimonio).getByText(/Permanente \(valor de aquisição\) R\$\s*2\.500,00/)).toBeInTheDocument();

  const carregarErro = jest.fn().mockResolvedValue(null);
  rerender(
    <PainelFinanceiro
      nome="Ana"
      lancamentos={[{ id: 1, projetoId: 1, dataISO: hoje, valor: 200, status: "Recebido", rubrica: "Doação PF", descricao: "Aporte" }]}
      projetos={[{ id: 1, nome: "Projeto A" }]}
      carregarResumoPatrimonio={carregarErro}
      onVerLancamentos={() => {}}
      onAbrirLancamento={() => {}}
    />
  );

  await waitFor(() => {
    expect(screen.queryByRole("region", { name: "Resumo patrimonial" })).not.toBeInTheDocument();
  });
  expect(screen.getByText("Visão financeira")).toBeInTheDocument();
});
