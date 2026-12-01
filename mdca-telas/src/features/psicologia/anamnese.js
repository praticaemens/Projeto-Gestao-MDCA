import { idadeDe } from "../../lib/idade.js";

/* Data LOCAL, nao UTC. `toISOString()` converte para UTC, e no Brasil
   (UTC-3) qualquer entrevista registrada depois das 21h sairia com a data do
   dia seguinte. */
export function hojeISO(agora = new Date()) {
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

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
