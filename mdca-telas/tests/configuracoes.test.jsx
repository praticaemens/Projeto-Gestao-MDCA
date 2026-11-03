import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfiguracoesScreen } from "../src/features/configuracoes/ConfiguracoesScreen.jsx";

const props = {
  usuario: { id: 1, nome: "Joana", email: "joana@mdca.org.br", perfil: "adm" },
  aba: "perfil", onMudarAba: jest.fn(), onSalvarPerfil: jest.fn(),
  density: "padrao", onMudarDensidade: jest.fn(), tema: "light", onMudarTema: jest.fn(),
  onAlterarFoto: jest.fn(), onRemoverFoto: jest.fn(), notificacoes: true,
  onToggleNotificacoes: jest.fn(), onTrocarSenha: jest.fn(() => true),
};

test("perfil permite salvar um novo nome e abre as preferências", async () => {
  const user = userEvent.setup();
  const handlers = { ...props, onSalvarPerfil: jest.fn(), onMudarAba: jest.fn() };
  render(<ConfiguracoesScreen {...handlers} />);
  const input = screen.getByDisplayValue("Joana");
  await user.clear(input);
  await user.type(input, "Joana Silva");
  await user.click(screen.getByRole("button", { name: "Salvar perfil" }));
  expect(handlers.onSalvarPerfil).toHaveBeenCalledWith("Joana Silva");
  await user.click(screen.getByRole("button", { name: "Preferências" }));
  expect(handlers.onMudarAba).toHaveBeenCalledWith("preferencias");
});

test("preferências encaminham a mudança de tema", async () => {
  const user = userEvent.setup();
  const handlers = { ...props, aba: "preferencias", onMudarTema: jest.fn() };
  render(<ConfiguracoesScreen {...handlers} />);
  await user.click(screen.getByRole("button", { name: "Escuro" }));
  expect(handlers.onMudarTema).toHaveBeenCalledWith("dark");
});
