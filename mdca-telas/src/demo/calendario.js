import { isoMaisDias } from "../lib/datas.js";

const EVENTOS_INICIAIS = [
  { id: 5, data: isoMaisDias(0), titulo: "Reunião de alinhamento da equipe", projetoId: 1, tipo: "evento" },
  { id: 1, data: isoMaisDias(2), titulo: "Reunião de equipe", projetoId: 1, tipo: "evento" },
  { id: 2, data: isoMaisDias(6), titulo: "Oficina aberta às famílias", projetoId: 2, tipo: "evento" },
  { id: 3, data: isoMaisDias(9), titulo: "Estudo de caso", projetoId: 3, tipo: "evento" },
  { id: 4, data: isoMaisDias(15), titulo: "Planejamento mensal", projetoId: 1, tipo: "evento" },
];

export { EVENTOS_INICIAIS };
