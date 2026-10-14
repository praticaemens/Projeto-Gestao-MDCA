import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "../src/components/Modal.jsx";

test("confirma a ação e fecha com Escape", async () => {
  const user = userEvent.setup();
  const onCancel = jest.fn();
  const onConfirm = jest.fn();

  render(<Modal title="Excluir registro" message="Confirme a exclusão." onCancel={onCancel} onConfirm={onConfirm} />);

  expect(screen.getByRole("dialog", { name: "Excluir registro" })).toBeInTheDocument();
  expect(screen.getByText("Confirme a exclusão.")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Confirmar" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);

  await user.keyboard("{Escape}");
  expect(onCancel).toHaveBeenCalledTimes(1);
});
