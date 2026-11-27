import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjetoFotos } from "../src/features/fotos/ProjetoFotos.jsx";
import { fotosDaPessoa, chaveDe } from "../src/features/fotos/modelo.js";
import { ChamadaModal, ProjetoChamadas } from "../src/features/chamada/Chamada.jsx";
import { montarChamada, chamadaEmCSV } from "../src/features/chamada/modelo.js";
import { PerfilScreen } from "../src/features/perfil/PerfilScreen.jsx";
import { CriancasScreen } from "../src/features/gestao/Criancas.jsx";
import { EquipeScreen } from "../src/features/gestao/Pessoas.jsx";
import { ConfiguracoesScreen } from "../src/features/configuracoes/ConfiguracoesScreen.jsx";

const projeto = { id: 1, nome: "Projeto Aurora" };
const kids = [{ id: 7, nome: "Lia Souza" }, { id: 8, nome: "Davi Rocha" }, { id: 9, nome: "Mara Dias" }];
const opcoes = [{ chave: chaveDe("crianca", 7), nome: "Lia Souza", rotulo: "criança" }, { chave: chaveDe("pessoa", 3), nome: "Rui Lima", rotulo: "equipe" }];
const foto = (id, pessoas = []) => ({ id, projetoId: 1, src: "data:image/jpeg;base64,AAA", legenda: `Foto ${id}`, dataISO: "2026-11-10", pessoas });

test("aba de fotos mostra as fotos, filtra por pessoa e esconde o botão sem permissão", async () => {
  const user = userEvent.setup();
  const fotos = [foto("a", [chaveDe("crianca", 7)]), foto("b")];
  const { rerender } = render(<ProjetoFotos fotos={fotos} opcoesDePessoas={opcoes} podeAdicionar={false} onAdicionar={() => {}} onRemover={() => {}} onToast={() => {}} />);
  expect(screen.queryByRole("button", { name: "Adicionar fotos" })).not.toBeInTheDocument();
  expect(screen.getAllByRole("img")).toHaveLength(2);
  await user.selectOptions(screen.getByLabelText("Filtrar fotos por pessoa"), chaveDe("crianca", 7));
  expect(screen.getAllByRole("img")).toHaveLength(1);
  rerender(<ProjetoFotos fotos={[]} opcoesDePessoas={opcoes} podeAdicionar onAdicionar={() => {}} onRemover={() => {}} onToast={() => {}} />);
  expect(screen.getByText("Este projeto ainda não tem fotos.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Adicionar fotos" })).toBeInTheDocument();
});

test("fotos de uma pessoa saem só das marcadas com ela", () => {
  const galeria = [foto("a", [chaveDe("crianca", 7)]), foto("b", [chaveDe("pessoa", 7)]), foto("c")];
  expect(fotosDaPessoa(galeria, "crianca", 7).map((f) => f.id)).toEqual(["a"]);
});

test("chamada: quem não foi marcado vira ausente e o documento guarda os dois grupos", async () => {
  const user = userEvent.setup();
  const onFinalizar = jest.fn();
  render(<ChamadaModal projeto={projeto} criancas={kids} onCancel={() => {}} onFinalizar={onFinalizar} />);
  await user.click(screen.getByRole("checkbox", { name: "Lia Souza presente" }));
  await user.click(screen.getByRole("checkbox", { name: "Mara Dias presente" }));
  expect(screen.getByRole("status")).toHaveTextContent("2 de 3 presentes");
  await user.click(screen.getByRole("button", { name: "Finalizar chamada" }));
  expect(onFinalizar).toHaveBeenCalledWith([7, 9]);

  const doc = montarChamada({ projeto, criancas: kids, presentesIds: [7, 9], feitaPor: "Joana", agora: new Date(2026, 10, 12, 14, 30) });
  expect(doc).toMatchObject({ projetoId: 1, dataISO: "2026-11-12", hora: "14:30", feitaPor: "Joana" });
  expect(doc.presentes.map((c) => c.nome)).toEqual(["Lia Souza", "Mara Dias"]);
  expect(doc.ausentes.map((c) => c.nome)).toEqual(["Davi Rocha"]);
  expect(chamadaEmCSV(doc)).toContain("Davi Rocha");
});

test("aba de chamadas lista os documentos e abre o detalhe", async () => {
  const user = userEvent.setup();
  const doc = montarChamada({ projeto, criancas: kids, presentesIds: [7], feitaPor: "Joana", agora: new Date(2026, 10, 12, 9, 0) });
  render(<ProjetoChamadas chamadas={[doc]} onToast={() => {}} />);
  const linha = screen.getByRole("row", { name: /Joana/ });
  expect(within(linha).getByText("1 presentes · 2 ausentes")).toBeInTheDocument();
  await user.click(within(linha).getByRole("button", { name: "Abrir" }));
  expect(screen.getByText("Ausentes (2)")).toBeInTheDocument();
});

test("perfil da criança destaca o telefone do responsável e lista fichas e fotos", () => {
  const crianca = { id: 7, nome: "Lia Souza", nascimento: "2016-05-10", responsavel: "Marta Souza", telefoneResponsavel: "(51) 99999-0000" };
  render(<PerfilScreen tipo="crianca" dono={crianca} projetosDoDono={[projeto]} fichas={[{ id: 1, modelo: "educando", data: "10/11/2026" }]} fotos={[foto("a")]} podeTrocarFoto onTrocarFoto={() => {}} onVoltar={() => {}} voltarRotulo="Voltar" />);
  const contato = screen.getByRole("group", { name: "Contato do responsável" });
  expect(within(contato).getByRole("link", { name: "(51) 99999-0000" })).toHaveAttribute("href", "tel:51999990000");
  expect(screen.getByText("Cadastro de Educandos")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Fotos (1)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Escolher foto" })).toBeInTheDocument();
});

test("perfil sem telefone avisa em vez de inventar e sem permissão não oferece trocar a foto", () => {
  render(<PerfilScreen tipo="crianca" dono={{ id: 7, nome: "Lia Souza", responsavel: "Marta" }} onVoltar={() => {}} voltarRotulo="Voltar" />);
  expect(screen.getByText("Telefone não cadastrado")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /foto/i })).not.toBeInTheDocument();
});

test("lista de funcionários mostra quantos projetos e a foto no canto", async () => {
  const user = userEvent.setup();
  const onAbrir = jest.fn();
  const pessoas = [{ id: 3, nome: "Rui Lima", email: "rui@x.example", perfil: "administrativo", projetos: [1, 2] }];
  render(<EquipeScreen titulo="Funcionários" perfis={["administrativo"]} botao="Cadastrar" pessoas={pessoas} projetos={[{ id: 1, nome: "A" }, { id: 2, nome: "B" }]} onToast={() => {}} onAbrir={onAbrir} fotoDe={() => "data:image/jpeg;base64,AAA"} />);
  const linha = screen.getByRole("row", { name: /Rui Lima/ });
  expect(within(linha).getByText("2")).toBeInTheDocument();
  expect(within(linha).getByRole("img", { name: "Foto de Rui Lima" })).toBeInTheDocument();
  await user.click(linha);
  expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
});

test("lista de crianças mostra a foto, ou as iniciais quando não há", () => {
  render(<CriancasScreen criancas={[{ id: 7, nome: "Lia Souza", nascimento: "2016-05-10", responsavel: "Marta", projetoId: null }]} projetos={[]} onToast={() => {}} fotoDe={() => undefined} />);
  expect(screen.getByRole("row", { name: /Lia Souza/ })).toHaveTextContent("LS");
});

test("aniversário no calendário vem desligado e liga pela preferência", async () => {
  const user = userEvent.setup();
  const onToggleAniversario = jest.fn();
  render(<ConfiguracoesScreen usuario={{ id: 1, nome: "Joana", email: "j@x.example", perfil: "adm" }} aba="preferencias" onMudarAba={() => {}} onSalvarPerfil={() => {}} density="padrao" onMudarDensidade={() => {}} tema="light" onMudarTema={() => {}} onAlterarFoto={() => {}} onRemoverFoto={() => {}} notificacoes onToggleNotificacoes={() => {}} onTrocarSenha={() => true} onToggleAniversario={onToggleAniversario} />);
  const chave = screen.getAllByRole("switch")[1];
  expect(chave).toHaveAttribute("aria-checked", "false");
  await user.click(chave);
  expect(onToggleAniversario).toHaveBeenCalled();
});
