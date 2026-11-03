
const ehBissexto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

function aniversarioNoAno(nascimentoIso, ano) {
  const [, m, d] = nascimentoIso.split("-");
  const dia = m === "02" && d === "29" && !ehBissexto(ano) ? "28" : d;
  return `${ano}-${m}-${dia}`;
}

const textoAnos = (n) => `faz ${n} ${n === 1 ? "ano" : "anos"}`;

export function eventosAniversario(criancas, pessoas, anos) {
  const lista = [];
  anos.forEach((ano) => {
    criancas.forEach((c) => {
      if (!c.nascimento) return;
      lista.push({ id: `ac${c.id}-${ano}`, data: aniversarioNoAno(c.nascimento, ano), titulo: `Aniversário — ${c.nome}`, rotulo: c.nome, detalhe: textoAnos(ano - Number(c.nascimento.slice(0, 4))), projetoId: c.projetoId, tipo: "aniversarioCrianca" });
    });
    pessoas.forEach((p) => {
      if (!p.nascimento) return;
      lista.push({ id: `af${p.id}-${ano}`, data: aniversarioNoAno(p.nascimento, ano), titulo: `Aniversário — ${p.nome}`, rotulo: p.nome, projetoId: null, tipo: "aniversarioFuncionario" });
    });
  });
  return lista;
}

export const FILTRO_ANIV_CRIANCAS = "aniversarios:criancas";

export const FILTRO_ANIV_FUNCIONARIOS = "aniversarios:funcionarios";

export const chaveFiltro = (e) =>
  e.tipo === "aniversarioCrianca" ? FILTRO_ANIV_CRIANCAS
    : e.tipo === "aniversarioFuncionario" ? FILTRO_ANIV_FUNCIONARIOS
      : `projeto:${e.projetoId}`;

export const VISTO_KEY = "mdca-calendario-visto";

export function vistoInicial() {
  try {
    const salvo = JSON.parse(localStorage.getItem(VISTO_KEY) || "{}");
    return salvo && typeof salvo === "object" && !Array.isArray(salvo) ? salvo : {};
  } catch { return {}; }
}

export const FILTROS_KEY = "mdca-calendario-ocultos";

export function filtrosIniciais() {
  try {
    const salvo = JSON.parse(localStorage.getItem(FILTROS_KEY) || "[]");
    return Array.isArray(salvo) ? salvo.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
