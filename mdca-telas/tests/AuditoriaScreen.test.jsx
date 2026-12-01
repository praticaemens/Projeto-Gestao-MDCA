import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuditoriaScreen } from "../src/features/financeiro/AuditoriaScreen.jsx";
import { buscarAuditoria, listarTodaAuditoria } from "../src/api/financeiro.js";

jest.mock("../src/api/financeiro.js", () => ({
  buscarAuditoria: jest.fn(),
  listarTodaAuditoria: jest.fn(),
}));

const evento = (id, overrides = {}) => ({
  id,
  ocorridoEm: "2026-11-17T15:23:45Z",
  usuarioNome: "Ana Real",
  usuarioId: 101,
  acao: "editar",
  entidade: "lancamento",
  entidadeId: 19,
  antes: { valor: -150 },
  depois: { valor: -180 },
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

test("exporta CSV com todos os eventos coletados de múltiplas páginas e aciona impressão", async () => {
  const user = userEvent.setup();
  buscarAuditoria.mockResolvedValue({ itens: [evento(1)], total: 3, pagina: 1, tamanho: 10 });
  listarTodaAuditoria.mockResolvedValue([
    evento(1, { usuarioNome: "Ana Real" }),
    evento(2, { usuarioNome: "Bia Real", acao: "criar", antes: null }),
    evento(3, { usuarioNome: "Caio Real", acao: "excluir", depois: null }),
  ]);

  let conteudoCsv = "";
  const originalBlob = global.Blob;
  global.Blob = class extends originalBlob {
    constructor(parts, opts) { super(parts, opts); conteudoCsv = parts.join(""); }
  };
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:auditoria");
  URL.revokeObjectURL = jest.fn();
  const clique = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const originalPrint = window.print;
  window.print = jest.fn();

  try {
    render(<AuditoriaScreen permitido />);
    expect(await screen.findByText("Total de eventos: 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(listarTodaAuditoria).toHaveBeenCalledTimes(1));
    expect(conteudoCsv).toContain('"ID";"Data e hora";"Autor";"Ação";"Entidade";"Registro";"Alterações"');
    expect(conteudoCsv).toContain("Ana Real");
    expect(conteudoCsv).toContain("Bia Real");
    expect(conteudoCsv).toContain("Caio Real");

    await user.click(screen.getByRole("button", { name: "Imprimir" }));
    expect(window.print).toHaveBeenCalledTimes(1);
  } finally {
    clique.mockRestore();
    global.Blob = originalBlob;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    window.print = originalPrint;
  }
});

test("desabilita Exportar CSV quando não há eventos de auditoria", async () => {
  buscarAuditoria.mockResolvedValue({ itens: [], total: 0, pagina: 1, tamanho: 10 });
  render(<AuditoriaScreen permitido />);
  expect(await screen.findByText("Nenhum evento de auditoria financeira.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Exportar CSV" })).toBeDisabled();
});
