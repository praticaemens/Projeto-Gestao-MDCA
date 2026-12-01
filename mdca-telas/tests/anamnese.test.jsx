/* Anamnese infantil (spec 018): escolher a criança, preencher com o cadastro
   já posto, e reler o que ficou salvo. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AnamneseScreen } from "../src/features/psicologia/Anamnese.jsx";
import { hojeISO, prefillDaCrianca } from "../src/features/psicologia/anamnese.js";

const CRIANCAS = [
  { id: 7, nome: "Bruna Alves", nascimento: "2016-03-04", responsavel: "Marta Alves", projetoId: 1 },
  { id: 9, nome: "Caio Lima", nascimento: "2014-09-20", responsavel: "Jonas Lima", projetoId: 1 },
];
const PROJETOS = [{ id: 1, nome: "Reforço escolar" }];

const tela = (props = {}) =>
  render(<AnamneseScreen criancas={CRIANCAS} projetos={PROJETOS} fichas={[]} onSalvar={jest.fn()} onToast={jest.fn()} {...props} />);

test("o prefill traz o que o cadastro já sabe, sem inventar o resto", () => {
  const valores = prefillDaCrianca(CRIANCAS[0], PROJETOS);
  expect(valores.nome).toBe("Bruna Alves");
  expect(valores.nascimento).toBe("2016-03-04");
  expect(valores.responsavel).toBe("Marta Alves");
  expect(valores.projeto).toBe("Reforço escolar");
  expect(valores.dataEntrevista).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // Queixa, gestação e o resto ficam vazios: é a entrevista que os preenche.
  expect(valores.queixa).toBeUndefined();
});

test("projeto que não existe não vira texto errado", () => {
  const valores = prefillDaCrianca({ ...CRIANCAS[0], projetoId: 999 }, PROJETOS);
  expect(valores.projeto).toBe("");
});

test("escolher a criança abre a anamnese já preenchida com os dados dela", async () => {
  const user = userEvent.setup();
  tela();
  await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
  await user.click(screen.getByRole("button", { name: "Nova anamnese" }));

  expect(screen.getByDisplayValue("Bruna Alves")).toBeVisible();
  expect(screen.getByDisplayValue("Marta Alves")).toBeVisible();
  expect(screen.getByDisplayValue("Reforço escolar")).toBeVisible();
  // As nove seções do roteiro estão na tela.
  for (const titulo of ["Identificação", "Queixa e encaminhamento", "Gestação, parto e primeiros meses",
    "Desenvolvimento", "Saúde", "Rotina", "Família e convivência", "Escola e aprendizagem", "Observação clínica"]) {
    expect(screen.getByRole("heading", { name: titulo })).toBeVisible();
  }
});

test("salvar manda o modelo e a criança certos", async () => {
  const user = userEvent.setup();
  const onSalvar = jest.fn();
  tela({ onSalvar });
  await user.click(screen.getByRole("button", { name: /Caio Lima/ }));
  await user.click(screen.getByRole("button", { name: "Nova anamnese" }));
  await user.type(screen.getByLabelText(/Queixa principal/), "Dificuldade para dormir.");
  await user.click(screen.getByRole("button", { name: "Salvar anamnese" }));

  expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({
    modelo: "anamnese",
    alvos: [9],
    projetoId: 1,
    valores: expect.objectContaining({ nome: "Caio Lima", queixa: "Dificuldade para dormir." }),
  }));
});

test("a lista mostra quantas anamneses cada criança já tem", () => {
  tela({ fichas: [
    { id: 1, modelo: "anamnese", alvos: [7], valores: {}, data: "01/12/2026" },
    { id: 2, modelo: "evolucao", alvos: [7], valores: {}, data: "02/12/2026" },
  ] });
  const bruna = screen.getByRole("button", { name: /Bruna Alves/ });
  // A ficha de evolução não entra na conta: é outro documento.
  // E o plural é de verdade: "1 anamnese", não "1 anamnese(s)".
  expect(within(bruna).getByText("1 anamnese")).toBeVisible();
  expect(within(screen.getByRole("button", { name: /Caio Lima/ })).getByText("nenhuma ainda")).toBeVisible();
});

const SALVA = {
  id: 1, modelo: "anamnese", alvos: [7], data: "01/12/2026",
  valores: { nome: "Bruna Alves", queixa: "Relato da mãe.", dataEntrevista: "2026-11-30" },
};

test("anamnese salva abre como documento legível, não como formulário travado", async () => {
  const user = userEvent.setup();
  const imprimir = jest.spyOn(window, "print").mockImplementation(() => {});
  try {
    tela({ fichas: [SALVA] });
    await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
    await user.click(screen.getByRole("button", { name: /Anamnese de/ }));

    // Texto corrido, selecionável — não caixa desabilitada de três linhas.
    expect(screen.getByText("Relato da mãe.")).toBeVisible();
    // Só o que foi preenchido: os ~45 campos vazios não entram na leitura.
    expect(screen.queryByText("Gestação, parto e primeiros meses")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Queixa e encaminhamento" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: /Imprimir \/ salvar em PDF/ }));
    expect(imprimir).toHaveBeenCalled();
  } finally {
    imprimir.mockRestore();
  }
});

test("o nome do arquivo do PDF leva criança e data, não o título do site", async () => {
  const user = userEvent.setup();
  const imprimir = jest.spyOn(window, "print").mockImplementation(() => {});
  document.title = "MDCA — Gestão";
  let tituloNaHoraDeImprimir;
  imprimir.mockImplementation(() => { tituloNaHoraDeImprimir = document.title; });
  try {
    tela({ fichas: [SALVA] });
    await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
    await user.click(screen.getByRole("button", { name: /Anamnese de/ }));
    await user.click(screen.getByRole("button", { name: /Imprimir \/ salvar em PDF/ }));

    expect(tituloNaHoraDeImprimir).toBe("Anamnese - Bruna Alves - 2026-11-30");
    // E volta ao normal: o título do site não pode ficar trocado depois.
    expect(document.title).toBe("MDCA — Gestão");
  } finally {
    imprimir.mockRestore();
  }
});

test("\"Nova a partir desta\" não obriga a redigitar os 45 campos", async () => {
  const user = userEvent.setup();
  tela({ fichas: [SALVA] });
  await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
  await user.click(screen.getByRole("button", { name: /Anamnese de/ }));
  await user.click(screen.getByRole("button", { name: "Nova a partir desta" }));

  // O conteúdo da anterior veio junto...
  expect(screen.getByDisplayValue("Relato da mãe.")).toBeVisible();
  // ...mas a data é a de HOJE, não a da anamnese copiada.
  expect(screen.getByLabelText("Data da entrevista")).toHaveValue(hojeISO());
  expect(screen.queryByDisplayValue("2026-11-30")).not.toBeInTheDocument();
});

test("falha ao salvar NÃO apaga o que foi digitado", async () => {
  const user = userEvent.setup();
  // `salvarFichaPreenchida` devolve false quando o servidor recusa.
  const onSalvar = jest.fn().mockResolvedValue(false);
  tela({ onSalvar });
  await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
  await user.click(screen.getByRole("button", { name: "Nova anamnese" }));
  await user.type(screen.getByLabelText(/Queixa principal/), "Quarenta minutos de conversa.");
  await user.click(screen.getByRole("button", { name: "Salvar anamnese" }));

  expect(onSalvar).toHaveBeenCalled();
  // O formulário continua aberto, com o texto. Antes isto era descartado
  // antes de saber se o servidor tinha aceitado.
  expect(screen.getByDisplayValue("Quarenta minutos de conversa.")).toBeVisible();
});

test("cancelar com texto escrito pede confirmação", async () => {
  const user = userEvent.setup();
  const confirmar = jest.spyOn(window, "confirm").mockReturnValue(false);
  try {
    tela();
    await user.click(screen.getByRole("button", { name: /Bruna Alves/ }));
    await user.click(screen.getByRole("button", { name: "Nova anamnese" }));
    await user.type(screen.getByLabelText(/Queixa principal/), "Algo importante.");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(confirmar).toHaveBeenCalled();
    // Disse que não quer descartar: o texto fica.
    expect(screen.getByDisplayValue("Algo importante.")).toBeVisible();
  } finally {
    confirmar.mockRestore();
  }
});
