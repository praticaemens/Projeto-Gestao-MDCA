export const dataLocalISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const periodoInicial = (tipo = "mes") => ({ tipo, dia: dataLocalISO(), mes: dataLocalISO().slice(0, 7), ano: new Date().getFullYear(), inicio: `${dataLocalISO().slice(0, 7)}-01`, fim: dataLocalISO() });
export const intervaloPeriodo = (periodo) => {
  if (periodo.tipo === "dia") return [periodo.dia, periodo.dia];
  if (periodo.tipo === "mes") {
    const [ano, mes] = periodo.mes.split("-").map(Number);
    return [`${periodo.mes}-01`, dataLocalISO(new Date(ano, mes, 0))];
  }
  if (periodo.tipo === "ano") return [`${periodo.ano}-01-01`, `${periodo.ano}-12-31`];
  if (periodo.tipo === "personalizado") return [periodo.inicio, periodo.fim];
  return ["", ""];
};
const dataBR = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
export const resumoPeriodo = (periodo) => {
  const [inicio, fim] = intervaloPeriodo(periodo);
  if (periodo.tipo === "todos") return "Todo o período";
  if (periodo.tipo === "dia") return dataBR(inicio);
  if (periodo.tipo === "mes") {
    const [ano, mes] = periodo.mes.split("-").map(Number);
    return `${MESES[mes - 1]} de ${ano}`;
  }
  if (periodo.tipo === "ano") return `Ano de ${periodo.ano}`;
  return `${dataBR(inicio) || "início"} a ${dataBR(fim) || "hoje"}`;
};

const ANO_DADOS = 2026; // os dados de exemplo (dd/mm) não trazem ano
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const isoDeDM = (dm) => { const [d, m] = dm.split("/"); return `${ANO_DADOS}-${m}-${d}`; };
export const isoMaisDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDe(d); };
export const brDeIso = (iso) => iso.split("-").reverse().join("/");

export const hoje = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};
