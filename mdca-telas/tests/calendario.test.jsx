import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarioScreen, NovoEventoModal } from "../src/features/calendario/CalendarioScreen.jsx";
import { eventosAniversario, chaveFiltro, filtrosIniciais, vistoInicial } from "../src/features/calendario/modelo.js";

test("aniversário em 29 de fevereiro cai em 28 nos anos não bissextos", () => {
  const criancas = [{ id: 2, nome: "Ana", nascimento: "2012-02-29", projetoId: 4 }];
  expect(eventosAniversario(criancas, [], [2025, 2028]).map((e) => e.data)).toEqual(["2025-02-28", "2028-02-29"]);
  expect(chaveFiltro({ tipo: "evento", projetoId: 4 })).toBe("projeto:4");
  expect(chaveFiltro({ tipo: "aniversarioCrianca" })).toBe("aniversarios:criancas");
});

test("preferências salvas do calendário são lidas e dados inválidos são ignorados", () => {
  localStorage.setItem("mdca-calendario-ocultos", JSON.stringify(["projeto:4", 5]));
  localStorage.setItem("mdca-calendario-visto", JSON.stringify({ 2: "evento-1" }));
  expect(filtrosIniciais()).toEqual(["projeto:4"]);
  expect(vistoInicial()).toEqual({ 2: "evento-1" });
  localStorage.setItem("mdca-calendario-ocultos", "{");
  localStorage.setItem("mdca-calendario-visto", "[]");
  expect(filtrosIniciais()).toEqual([]);
  expect(vistoInicial()).toEqual({});
  localStorage.clear();
});

test("novo evento exige título e associa o projeto escolhido", async () => {
  const user = userEvent.setup();
  const onCreate = jest.fn();
  const { container } = render(<NovoEventoModal projetos={[{ id: 4, nome: "Aurora" }]} onCancel={() => {}} onCreate={onCreate} />);
  await user.click(screen.getByRole("button", { name: "Criar evento" }));
  expect(onCreate).not.toHaveBeenCalled();
  await user.type(screen.getByRole("textbox"), "Oficina");
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: "2026-10-20" } });
  await user.click(screen.getByRole("button", { name: "Criar evento" }));
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Oficina", data: "2026-10-20", projetoId: 4, tipo: "evento" }));
});

test("filtros do calendário avisam quais itens devem ficar ocultos", async () => {
  const user = userEvent.setup();
  const onMudarOcultos = jest.fn();
  render(<CalendarioScreen eventos={[]} projetos={[{ id: 4, nome: "Aurora" }]} criancas={[]} pessoas={[]} ocultos={[]} onMudarOcultos={onMudarOcultos} onNovo={() => {}} />);
  await user.click(screen.getByRole("checkbox", { name: "Aurora" }));
  expect(onMudarOcultos).toHaveBeenCalledWith(["projeto:4"]);
});
