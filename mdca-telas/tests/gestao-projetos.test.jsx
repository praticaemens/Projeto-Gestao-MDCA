import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjetosScreen } from "../src/features/gestao/ProjetosScreen.jsx";
import { ProjetoDetalhe } from "../src/features/gestao/ProjetoDetalhe.jsx";
import { NovoProjetoModal, AdicionarAoProjetoModal } from "../src/features/gestao/ProjetosFormularios.jsx";

const projeto = { id: 1, nome: "Projeto Aurora", coordenador: "Camila", status: "Em andamento", inicio: "01/02" };
const lancamento = { id: 10, projetoId: 1, data: "05/02", descricao: "Doação", rubrica: "Doação PF", valor: 120, status: "Recebido" };

test("lista projetos com ganhos, gastos, saldo e equipe calculados dos dados recebidos", () => {
  render(<ProjetosScreen projetos={[projeto]} lancamentos={[lancamento, { ...lancamento, id: 11, valor: -30, descricao: "Material" }]} pessoas={[{ id: 1, projetos: [1] }]} onAbrir={() => {}} onToast={() => {}} podeCriar={false} />);
  const row = screen.getByRole("row", { name: /Projeto Aurora/ });
  expect(within(row).getByText("1")).toBeInTheDocument();
  expect(within(row).getByText(/120,00/)).toBeInTheDocument();
  expect(within(row).getByText(/30,00/)).toBeInTheDocument();
  expect(within(row).getByText(/90,00/)).toBeInTheDocument();
});

test("detalhe do projeto preserva as abas e abre um lançamento", async () => {
  const user = userEvent.setup();
  const onAbrirLancamento = jest.fn();
  render(<ProjetoDetalhe projeto={projeto} lancamentos={[lancamento]} contasFinanceiras={[]} pessoas={[]} atendimentos={[]} criancas={[]} eventos={[]} onVoltar={() => {}} onAbrirLancamento={onAbrirLancamento} onNovoLancamento={() => {}} onToast={() => {}} podeLancar={false} />);
  await user.click(screen.getByRole("row", { name: /Doação/ }));
  expect(onAbrirLancamento).toHaveBeenCalledWith(expect.objectContaining(lancamento));
  await user.click(screen.getByRole("button", { name: "Pessoas envolvidas (0)" }));
  expect(screen.getByText("Nenhuma pessoa vinculada a este projeto ainda.")).toBeInTheDocument();
});

test("novo projeto exige nome e manda eixo e coordenação escolhidos", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  const eixos = [{ id: 4, nome: "Educação" }, { id: 5, nome: "Cultura" }];
  const pessoas = [{ id: 9, nome: "Camila" }];
  render(<NovoProjetoModal eixos={eixos} pessoas={pessoas} onCancel={() => {}} onCreate={onCreate} />);
  await user.click(screen.getByRole("button", { name: "Criar projeto" }));
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByText("Informe o nome.")).toBeInTheDocument();
  await user.type(screen.getAllByRole("textbox")[0], "Novo projeto");
  const [eixo, coordenacao] = screen.getAllByRole("combobox");
  await user.selectOptions(eixo, "5");
  await user.selectOptions(coordenacao, "9");
  await user.click(screen.getByRole("button", { name: "Criar projeto" }));
  expect(onCreate).toHaveBeenCalledWith({ nome: "Novo projeto", eixoAtuacaoId: 5, coordenadorId: 9 });
});

test("vincular pessoas exige seleção e retorna os ids escolhidos", async () => {
  const user = userEvent.setup();
  const onConfirm = jest.fn();
  render(<AdicionarAoProjetoModal titulo="Adicionar funcionários" itens={[{ id: 7, nome: "Joana" }]} vazio="Sem pessoas" rotuloCriar="Cadastrar" onCriarNovo={() => {}} onCancel={() => {}} onConfirm={onConfirm} />);
  await user.click(screen.getByRole("button", { name: "Adicionar" }));
  expect(onConfirm).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Adicionar" }));
  expect(onConfirm).toHaveBeenCalledWith([7]);
});

test("detalhe do projeto avisa qual aba foi aberta, para o caminho do topo", async () => {
  const user = userEvent.setup();
  const onMudarAba = jest.fn();
  render(<ProjetoDetalhe projeto={projeto} lancamentos={[]} contasFinanceiras={[]} pessoas={[]} atendimentos={[]} criancas={[]} eventos={[]} onMudarAba={onMudarAba} onVoltar={() => {}} onAbrirLancamento={() => {}} onNovoLancamento={() => {}} onToast={() => {}} podeLancar={false} />);
  await user.click(screen.getByRole("button", { name: "Eventos (0)" }));
  expect(onMudarAba).toHaveBeenCalledWith("eventos");
});

test("filtra projetos por Em andamento e Encerrado e exporta CSV com Coordenação e Status", async () => {
  const user = userEvent.setup();
  let conteudoCsv = "";
  const originalBlob = global.Blob;
  global.Blob = class extends originalBlob {
    constructor(parts, opts) { super(parts, opts); conteudoCsv = parts.join(""); }
  };
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:test");
  URL.revokeObjectURL = jest.fn();
  const clique = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

  try {
    const encerrado = { id: 2, nome: "Projeto Encerrado", coordenador: "A definir", status: "Encerrado", inicio: "01/01" };
    render(
      <ProjetosScreen
        projetos={[projeto, encerrado]}
        lancamentos={[{ ...lancamento, id: 12, projetoId: 2, valor: -45 }]}
        pessoas={[]}
        onAbrir={() => {}}
        onToast={() => {}}
        podeCriar={false}
      />,
    );

    expect(screen.getByText("Projeto Aurora")).toBeInTheDocument();
    expect(screen.getByText("Projeto Encerrado")).toBeInTheDocument();
    expect(screen.getByText("R$ -45,00")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Status" })[0]);
    await user.click(screen.getByRole("checkbox", { name: "Em andamento" }));
    expect(screen.getByText("Projeto Aurora")).toBeInTheDocument();
    expect(screen.queryByText("Projeto Encerrado")).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Em andamento" }));
    await user.click(screen.getByRole("checkbox", { name: "Encerrado" }));
    expect(screen.queryByText("Projeto Aurora")).not.toBeInTheDocument();
    expect(screen.getByText("Projeto Encerrado")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Encerrado" }));
    await user.click(screen.getByRole("button", { name: /Exportar/i }));
    expect(conteudoCsv).toContain('"Coordenação";"Status"');
    expect(conteudoCsv).toContain('"Projeto Aurora";"Camila";"Em andamento"');
    expect(conteudoCsv).toContain('"Projeto Encerrado";"A definir";"Encerrado"');
  } finally {
    clique.mockRestore();
    global.Blob = originalBlob;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});

