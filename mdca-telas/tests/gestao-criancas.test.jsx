import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NovaCriancaModal } from "../src/features/gestao/Criancas.jsx";
import { idadeDe } from "../src/lib/idade.js";

test("idade considera se o aniversário já ocorreu no ano", () => {
  expect(idadeDe("2010-11-20", new Date(2026, 9, 15))).toBe(15);
  expect(idadeDe("2010-10-15", new Date(2026, 9, 15))).toBe(16);
  expect(idadeDe("", new Date(2026, 9, 15))).toBeNull();
});

test("cadastro de criança exige dados e vincula o projeto selecionado", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  const { container } = render(<NovaCriancaModal projetos={[{ id: 3, nome: "Projeto Aurora" }]} onCancel={() => {}} onSave={onSave} />);
  await user.click(screen.getByRole("button", { name: "Cadastrar criança" }));
  expect(onSave).not.toHaveBeenCalled();
  const caixas = screen.getAllByRole("textbox");
  await user.type(caixas[0], "Ana");
  await user.type(caixas[1], "Maria");
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: "2015-01-01" } });
  await user.selectOptions(screen.getByRole("combobox"), "3");
  await user.click(screen.getByRole("button", { name: "Cadastrar criança" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nome: "Ana", nascimento: "2015-01-01", responsavel: "Maria", projetoId: 3 }));
});
