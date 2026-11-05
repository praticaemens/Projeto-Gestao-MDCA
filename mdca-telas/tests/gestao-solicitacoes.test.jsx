import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SolicitacoesScreen, SolicitarAcessoScreen } from "../src/features/gestao/Solicitacoes.jsx";

test("coordenação pode aprovar ou recusar pedidos pendentes", async () => {
  const user = userEvent.setup();
  const onAprovar = jest.fn();
  const onRecusar = jest.fn();
  const pedido = { id: 1, data: "01/10", nome: "Camila", email: "camila@mdca.org.br", acesso: "financeiro", status: "Pendente" };
  render(<SolicitacoesScreen solicitacoes={[pedido]} onAprovar={onAprovar} onRecusar={onRecusar} onToast={() => {}} />);
  const row = screen.getByRole("row", { name: /Camila/ });
  await user.click(within(row).getByRole("button", { name: "Aprovar" }));
  await user.click(within(row).getByRole("button", { name: "Recusar" }));
  expect(onAprovar).toHaveBeenCalledWith(pedido);
  expect(onRecusar).toHaveBeenCalledWith(pedido);
});

test("pedido do usuário é enviado com acesso e justificativa escolhidos", async () => {
  const user = userEvent.setup();
  const onSolicitar = jest.fn();
  render(<SolicitarAcessoScreen usuario={{ email: "marina@mdca.org.br" }} solicitacoes={[]} onSolicitar={onSolicitar} />);
  await user.selectOptions(screen.getByRole("combobox"), "administrativo");
  await user.type(screen.getByPlaceholderText(/preciso conferir gastos/), "Revisar projeto");
  await user.click(screen.getByRole("button", { name: "Enviar solicitação" }));
  expect(onSolicitar).toHaveBeenCalledWith("administrativo", "Revisar projeto");
});
