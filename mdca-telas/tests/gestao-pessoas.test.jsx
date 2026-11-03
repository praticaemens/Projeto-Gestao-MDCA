import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovaPessoaModal, EquipeScreen } from "../src/features/gestao/Pessoas.jsx";

test("cadastro de pessoa exige nome e e-mail e mantém o perfil escolhido", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(<NovaPessoaModal projetos={[]} onCancel={() => {}} onSave={onSave} />);
  await user.click(screen.getByRole("button", { name: "Cadastrar pessoa" }));
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText("Informe o nome.")).toBeInTheDocument();
  expect(screen.getByText("Informe o e-mail.")).toBeInTheDocument();
  const caixas = screen.getAllByRole("textbox");
  await user.type(caixas[0], "Ana");
  await user.type(caixas[1], "ana@mdca.org.br");
  await user.selectOptions(screen.getByRole("combobox"), "financeiro");
  await user.click(screen.getByRole("button", { name: "Cadastrar pessoa" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nome: "Ana", email: "ana@mdca.org.br", perfil: "financeiro", acessos: ["financeiro"] }));
});

test("equipe mostra apenas os perfis pedidos e encaminha a edição", async () => {
  const user = userEvent.setup();
  const onEditar = jest.fn();
  const pessoas = [
    { id: 1, nome: "Camila", email: "camila@mdca.org.br", perfil: "financeiro", projetos: [1] },
    { id: 2, nome: "Marina", email: "marina@mdca.org.br", perfil: "psicologo", projetos: [1] },
  ];
  render(<EquipeScreen titulo="Funcionários" perfis={["financeiro"]} botao="Cadastrar funcionário" pessoas={pessoas} projetos={[{ id: 1, nome: "Projeto Aurora" }]} onNova={() => {}} onEditar={onEditar} onExcluir={() => {}} onToast={() => {}} />);
  expect(screen.getByRole("row", { name: /Camila/ })).toBeInTheDocument();
  expect(screen.queryByText("Marina")).not.toBeInTheDocument();
  await user.click(within(screen.getByRole("row", { name: /Camila/ })).getByRole("button", { name: "Editar" }));
  expect(onEditar).toHaveBeenCalledWith(expect.objectContaining(pessoas[0]));
});
