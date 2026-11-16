import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "../src/components/navigation.jsx";

test("encaminha a navegação para o portal e a seção escolhidos", async () => {
  const user = userEvent.setup();
  const onNavigate = jest.fn();
  render(<Sidebar collapsed={false} portais={["financeiro", "administrativo"]}
    portal="financeiro" section="painel" onNavigate={onNavigate} />);

  await user.click(screen.getByRole("button", { name: "Lançamentos" }));
  expect(onNavigate).toHaveBeenLastCalledWith("financeiro", "lancamentos");

  await user.click(screen.getByRole("button", { name: "Pessoas e acessos" }));
  expect(onNavigate).toHaveBeenLastCalledWith("administrativo", "pessoas");
});
