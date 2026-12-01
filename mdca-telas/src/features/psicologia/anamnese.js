import { idadeDe } from "../../lib/idade.js";

export const hojeISO = () => new Date().toISOString().slice(0, 10);

/** O que o cadastro da criança já sabe, pronto para abrir a anamnese.
    Repetir isso à mão em cada entrevista é trabalho que o sistema tem como
    poupar — e fonte de divergência quando alguém digita o nome diferente. */
export function prefillDaCrianca(crianca, projetos = []) {
  const projeto = projetos.find((p) => p.id === crianca.projetoId);
  return {
    nome: crianca.nome ?? "",
    nascimento: crianca.nascimento ?? "",
    idade: idadeDe(crianca.nascimento) ?? "",
    projeto: projeto?.nome ?? "",
    responsavel: crianca.responsavel ?? "",
    dataEntrevista: hojeISO(),
  };
}
