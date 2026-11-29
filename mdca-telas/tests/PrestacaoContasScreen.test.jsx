import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrestacaoContasScreen } from "../src/features/financeiro/PrestacaoContasScreen.jsx";

const lancamentos = [
  { id: 1, rubrica: "Doação PF", valor: 120 },
  { id: 2, rubrica: "Doação PF", valor: 80 },
  { id: 3, rubrica: "Material didático", valor: -50 },
];

test("bloqueia o relatório e permite solicitar acesso", async () => {
  const user = userEvent.setup();
  const onSolicitar = jest.fn();
  render(<PrestacaoContasScreen lancamentos={lancamentos} permitido={false} onSolicitar={onSolicitar} solicitado={false} />);

  expect(screen.queryByText("Doação PF")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /solicitar acesso/i }));
  expect(onSolicitar).toHaveBeenCalledTimes(1);
});

test("mostra totais agrupados por rubrica para quem tem acesso", () => {
  render(<PrestacaoContasScreen lancamentos={lancamentos} permitido onToast={() => {}} />);

  const linhaDoacao = screen.getByRole("row", { name: /Doação PF/ });
  expect(within(linhaDoacao).getByText("2")).toBeInTheDocument();
  expect(within(linhaDoacao).getByText(/200,00/)).toBeInTheDocument();
  const linhaMaterial = screen.getByRole("row", { name: /Material didático/ });
  expect(within(linhaMaterial).getByText(/50,00/)).toBeInTheDocument();
});

test("mostra prestação mensal, pendências separadas e troca de período", async () => {
  const user = userEvent.setup();
  const onMudarMes = jest.fn();
  const relatorio = {
    inicio: "2026-11-01", fim: "2026-11-30", totalEntradas: 1000, totalSaidas: -550,
    resultado: 450, realizados: 450, previstos: -200, vencidos: -50,
    itens: [
      { rubrica: "Doações", tipo: "entrada", registros: 1, realizados: 1000, previstos: 0, vencidos: 0, total: 1000 },
      { rubrica: "Materiais", tipo: "saida", registros: 2, realizados: -300, previstos: -200, vencidos: -50, total: -550 },
    ],
    pendenciasNF: [
      { id: 1, descricao: "Compra com NF pendente", rubrica: "Materiais", tipo: "saida", status: "Pago", valor: -150, nfPendente: true },
      { id: 2, descricao: "Nota antiga", rubrica: "Serviços", tipo: "saida", status: "Aguardando NF", valor: -80, nfPendente: true },
    ],
  };
  render(<PrestacaoContasScreen lancamentos={[]} relatorio={relatorio} estado="ok" permitido mes="2026-11" onMudarMes={onMudarMes} />);
  expect(screen.getAllByText(/1\.000,00/)[0]).toBeVisible();
  expect(screen.getAllByText(/550,00/)[0]).toBeVisible();
  expect(screen.getAllByText(/450,00/)[0]).toBeVisible();
  expect(screen.getByRole("table", { name: "Rubricas da prestação mensal" })).toHaveTextContent("Materiais");
  expect(screen.getByRole("table", { name: "Pendências de NF sem comprovante" })).toHaveTextContent("Aguardando NF");
  expect(screen.getByRole("heading", { name: "Pendências de NF (2)" })).toBeVisible();
  await user.clear(screen.getByRole("textbox", { name: "Buscar rubrica ou lançamento" }));
  await user.type(screen.getByRole("textbox", { name: "Buscar rubrica ou lançamento" }), "Materiais");
  expect(screen.getByRole("table", { name: "Rubricas da prestação mensal" })).toHaveTextContent("Materiais");
  expect(screen.queryByText("Doações")).not.toBeInTheDocument();
  const criarUrl = jest.fn(() => "blob:csv");
  const criarUrlOriginal = URL.createObjectURL;
  const clicarLink = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  URL.createObjectURL = criarUrl;
  const imprimir = jest.spyOn(window, "print").mockImplementation(() => {});
  await user.click(screen.getByRole("button", { name: "Exportar CSV" }));
  const leitor = new FileReader();
  const textoCsv = new Promise((resolve) => { leitor.onload = () => resolve(leitor.result); });
  leitor.readAsText(criarUrl.mock.calls[0][0]);
  expect(await textoCsv).toContain("Materiais");
  expect(await textoCsv).toContain("Entradas 1000; saídas 550; resultado 450");
  expect(await textoCsv).toContain("-550");
  expect(await textoCsv).toContain("Compra com NF pendente");
  expect(await textoCsv).not.toContain("Nota antiga");
  expect(await textoCsv).not.toContain("Doações");
  expect(clicarLink).toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Imprimir" }));
  expect(imprimir).toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Mês da prestação"), { target: { value: "2026-10" } });
  expect(onMudarMes).toHaveBeenCalledWith("2026-10");
  if (criarUrlOriginal) URL.createObjectURL = criarUrlOriginal;
  else delete URL.createObjectURL;
  clicarLink.mockRestore();
  imprimir.mockRestore();
});
