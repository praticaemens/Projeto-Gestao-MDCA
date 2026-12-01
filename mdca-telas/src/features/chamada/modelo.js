import { lerLocal } from "../../lib/armazenamentoLocal.js";
import { isoDe, brDeIso } from "../../lib/datas.js";
import { montarCSV } from "../../lib/csv.js";

export const CHAMADAS_KEY = "mdca-chamadas";

export const chamadasIniciais = () => {
  const salvo = lerLocal(CHAMADAS_KEY, []);
  return Array.isArray(salvo) ? salvo : [];
};

/** O "documento" da chamada: quem estava e quem faltou, congelado com os nomes da hora. */
export function montarChamada({ projeto, criancas, presentesIds, feitaPor, agora = new Date() }) {
  const presentes = criancas.filter((c) => presentesIds.includes(c.id)).map((c) => ({ id: c.id, nome: c.nome }));
  const ausentes = criancas.filter((c) => !presentesIds.includes(c.id)).map((c) => ({ id: c.id, nome: c.nome }));
  return {
    id: `ch${agora.getTime()}`,
    projetoId: projeto.id, projetoNome: projeto.nome,
    dataISO: isoDe(agora), hora: agora.toTimeString().slice(0, 5),
    feitaPor, presentes, ausentes,
  };
}

export const resumoDaChamada = (c) => `${c.presentes.length} presentes · ${c.ausentes.length} ausentes`;

export function chamadaEmCSV(c) {
  const linhas = [...c.presentes.map((x) => ({ nome: x.nome, situacao: "Presente" })), ...c.ausentes.map((x) => ({ nome: x.nome, situacao: "Ausente" }))];
  return montarCSV(linhas, [{ key: "nome", label: "Criança" }, { key: "situacao", label: "Situação" }]);
}

export function baixarChamada(c) {
  const blob = new Blob([chamadaEmCSV(c)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `chamada-${c.projetoNome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${c.dataISO}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

/** Abre o documento numa janela própria, pronto para imprimir ou salvar em PDF. */
export function imprimirChamada(c) {
  const lista = (itens) => (itens.length ? `<ul>${itens.map((x) => `<li>${esc(x.nome)}</li>`).join("")}</ul>` : "<p>Ninguém.</p>");
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Chamada — ${esc(c.projetoNome)}</title>
<style>body{font-family:sans-serif;margin:32px;color:#141715}h1{font-size:20px}h2{font-size:16px;margin-top:24px}</style></head><body>
<h1>Chamada — ${esc(c.projetoNome)}</h1>
<p>${brDeIso(c.dataISO)} às ${esc(c.hora)} · feita por ${esc(c.feitaPor)}</p>
<h2>Presentes (${c.presentes.length})</h2>${lista(c.presentes)}
<h2>Ausentes (${c.ausentes.length})</h2>${lista(c.ausentes)}
</body></html>`);
  w.document.close(); w.focus(); w.print();
  return true;
}
