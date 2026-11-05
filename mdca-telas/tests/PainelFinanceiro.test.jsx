import { render, screen, within } from "@testing-library/react";
import { PainelFinanceiro } from "../src/features/financeiro/PainelFinanceiro.jsx";
import { dataLocalISO } from "../src/lib/datas.js";

test("calcula indicadores e gráfico apenas com lançamentos concluídos", () => {
  const hoje = dataLocalISO();
  const lancamentos = [
    { id: 1, projetoId: 1, dataISO: hoje, valor: 100, status: "Recebido", rubrica: "Doação PF" },
    { id: 2, projetoId: 1, dataISO: hoje, valor: -40, status: "Pago", rubrica: "Material didático" },
    { id: 3, projetoId: 1, dataISO: hoje, vencimentoISO: hoje, valor: -25, status: "A pagar", rubrica: "Logística" },
  ];
  const { container } = render(<PainelFinanceiro nome="Ana" lancamentos={lancamentos} projetos={[{ id: 1, nome: "Projeto A" }]} onVerLancamentos={() => {}} onAbrirLancamento={() => {}} />);
  const indicadores = within(container.querySelector(".financeiro-home-cards"));

  expect(indicadores.getByText(/R\$\s*60,00/)).toBeInTheDocument();
  expect(indicadores.getByText(/R\$\s*100,00/)).toBeInTheDocument();
  expect(indicadores.getByText(/R\$\s*40,00/)).toBeInTheDocument();
  expect(screen.getByText("Material didático")).toBeInTheDocument();
  expect(screen.getByRole("group", { name: /Entradas e saídas por mês/ })).toBeInTheDocument();
});
