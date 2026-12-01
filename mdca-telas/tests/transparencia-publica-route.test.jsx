import { render, screen } from "@testing-library/react";
import App from "../src/App.jsx";
import { obterTransparenciaPublica } from "../src/api/transparencia.js";

jest.mock("../src/api/transparencia.js", () => ({
  obterTransparenciaPublica: jest.fn(),
  listarMapeamentosPublicos: jest.fn(),
  publicarTransparenciaAgora: jest.fn(),
  removerMapeamentoPublico: jest.fn(),
  salvarMapeamentoPublico: jest.fn(),
}));

beforeEach(() => {
  window.history.replaceState(null, "", "/#/transparencia");
  obterTransparenciaPublica.mockResolvedValue({ meses: [] });
});

test("abre a página de transparência no hash público sem exigir login", async () => {
  const { container } = render(<App />);
  expect(await screen.findByText("Transparência financeira")).toBeVisible();
  expect(screen.queryByText("Entre com a conta que a administração criou para você")).not.toBeInTheDocument();
  expect(obterTransparenciaPublica).toHaveBeenCalled();
  const root = container.querySelector(".mdca-root");
  expect(root).toHaveStyle({ color: "var(--c-n900)", background: "var(--c-secSoft)" });
});
