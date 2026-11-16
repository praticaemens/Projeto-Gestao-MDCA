import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovoAtendimentoModal, FichaEvolucaoScreen, FichasScreen } from "../src/features/psicologia/index.js";

test("atendimento exige criança e projeto e registra os dados escolhidos", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  render(<NovoAtendimentoModal projetos={[{ id: 7, nome: "Aurora" }]} usuario={{ nome: "Joana" }} onCancel={() => {}} onCreate={onCreate} />);
  await user.click(screen.getByRole("button", { name: "Registrar atendimento" }));
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByText("Informe o primeiro nome e as iniciais.")).toBeInTheDocument();
  await user.type(screen.getByPlaceholderText("Ex.: Ana L. S."), "Ana L. S.");
  await user.selectOptions(screen.getAllByRole("combobox")[0], "7");
  await user.click(screen.getByRole("button", { name: "Registrar atendimento" }));
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ crianca: "Ana L. S.", projetoId: 7, psicologo: "Joana", status: "Agendado" }));
});

test("ficha de evolução valida campos e salva vinculada ao projeto", async () => {
  const user = userEvent.setup();
  const onSalvar = jest.fn();
  render(<FichaEvolucaoScreen projeto={{ id: 4, nome: "Aurora" }} onVoltarPainel={() => {}} onVoltarProjeto={() => {}} onSalvar={onSalvar} />);
  await user.click(screen.getByRole("button", { name: "Salvar Registro" }));
  expect(onSalvar).not.toHaveBeenCalled();
  await user.type(screen.getByPlaceholderText("Ex.: Ana Clara Souza"), "Ana Clara");
  await user.type(screen.getByPlaceholderText("Descreva o que foi observado e realizado durante o atendimento..."), "Acompanhamento realizado.");
  await user.click(screen.getByRole("button", { name: "Salvar Registro" }));
  expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({ projetoId: 4, educando: "Ana Clara", registro: "Acompanhamento realizado." }));
});

test("ficha do catálogo exige alvo e preenche os dados disponíveis ao associar criança", async () => {
  const user = userEvent.setup();
  const onSalvar = jest.fn();
  render(<FichasScreen fichas={[]} criancas={[{ id: 2, nome: "Ana", nascimento: "2015-01-01", idade: 11 }]} pessoas={[]} onSalvar={onSalvar} onToast={() => {}} />);
  await user.click(screen.getAllByRole("button", { name: "Preencher" })[1]);
  await user.click(screen.getByRole("button", { name: "Salvar ficha" }));
  expect(onSalvar).not.toHaveBeenCalled();
  expect(screen.getByText("Selecione ao menos um alvo.")).toBeInTheDocument();
  await user.click(screen.getByRole("checkbox", { name: /Ana/ }));
  await user.click(screen.getByRole("button", { name: "Salvar ficha" }));
  expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({ modelo: "educando", alvos: [2], valores: expect.objectContaining({ nome: "Ana", nascimento: "2015-01-01" }) }));
});
