import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable } from "../src/components/DataTable.jsx";

const rows = [
  { id: 1, nome: "Ana", perfil: "financeiro", valor: 200 },
  { id: 2, nome: "Bruno", perfil: "administrativo", valor: 50 },
  { id: 3, nome: "Carla", perfil: "financeiro", valor: 125 },
];
const columns = [
  { key: "nome", label: "Nome" },
  { key: "valor", label: "Valor" },
];

test("combina busca e filtro e permite limpar o resultado", async () => {
  const user = userEvent.setup();
  render(<DataTable rows={rows} columns={columns} searchPlaceholder="Buscar pessoa" searchKeys={["nome"]}
    filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo"], valor: (row) => row.perfil }} />);

  await user.click(screen.getByRole("button", { name: "Perfil" }));
  await user.click(screen.getByRole("checkbox", { name: "financeiro" }));
  expect(screen.getByText("Ana")).toBeInTheDocument();
  expect(screen.getByText("Carla")).toBeInTheDocument();
  expect(screen.queryByText("Bruno")).not.toBeInTheDocument();

  await user.type(screen.getByPlaceholderText("Buscar pessoa"), "inexistente");
  expect(screen.getByText("Nada corresponde a estes filtros.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getByText("Bruno")).toBeInTheDocument();
});

test("ordena números em ordem crescente e decrescente", async () => {
  const user = userEvent.setup();
  render(<DataTable rows={rows} columns={columns} />);

  await user.click(screen.getByRole("button", { name: "Valor" }));
  expect(screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent))
    .toEqual(["Bruno", "Carla", "Ana"]);

  await user.click(screen.getByRole("button", { name: "Valor" }));
  expect(screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent))
    .toEqual(["Ana", "Carla", "Bruno"]);
});
