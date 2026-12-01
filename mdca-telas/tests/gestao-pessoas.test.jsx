import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovaPessoaModal, EquipeScreen } from "../src/features/gestao/Pessoas.jsx";

const PAPEIS = ["admin", "coordenacao", "educador", "psicologo", "tesouraria", "diretoria"];
const ROTULOS = { admin: "Administração", coordenacao: "Coordenação", educador: "Educador", psicologo: "Psicólogo", tesouraria: "Financeiro", diretoria: "Diretoria" };

test("cadastro de pessoa exige nome, e-mail e senha inicial e manda o papel escolhido", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(<NovaPessoaModal projetos={[]} pessoa={{ papel: "educador" }} papeis={PAPEIS} rotuloPapel={ROTULOS} onCancel={() => {}} onSave={onSave} />);
  await user.click(screen.getByRole("button", { name: "Cadastrar pessoa" }));
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByText("Informe o nome.")).toBeInTheDocument();
  expect(screen.getByText("Informe o e-mail.")).toBeInTheDocument();
  expect(screen.getByText(/ao menos 12 caracteres/)).toBeInTheDocument();
  const caixas = screen.getAllByRole("textbox");
  await user.type(caixas[0], "Ana");
  await user.type(caixas[1], "ana@mdca.org.br");
  await user.type(screen.getByLabelText("Senha inicial"), "senha-inicial-longa");
  await user.selectOptions(screen.getByRole("combobox"), "tesouraria");
  await user.click(screen.getByRole("button", { name: "Cadastrar pessoa" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nome: "Ana", email: "ana@mdca.org.br", papel: "tesouraria", senha: "senha-inicial-longa" }));
});

test("editar pessoa não pede senha", () => {
  render(<NovaPessoaModal projetos={[]} pessoa={{ id: 3, nome: "Bia", email: "bia@mdca.org.br", papel: "educador", projetos: [] }} papeis={PAPEIS} rotuloPapel={ROTULOS} onCancel={() => {}} onSave={() => {}} />);
  expect(screen.queryByLabelText("Senha inicial")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Salvar pessoa" })).toBeInTheDocument();
});

test("sem permissão de editar, a equipe aparece só para leitura", () => {
  const pessoas = [{ id: 1, nome: "Camila", email: "camila@mdca.org.br", perfil: "financeiro", projetos: [] }];
  render(<EquipeScreen titulo="Funcionários" perfis={["financeiro"]} botao="Cadastrar funcionário" pessoas={pessoas} projetos={[]} onToast={() => {}} />);
  expect(screen.getByRole("row", { name: /Camila/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Cadastrar funcionário" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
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
