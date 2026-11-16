// Número puro, com ou sem sinal: fica como está para a planilha somar.
const NUMERO = /^-?\d+([.,]\d+)?$/;

/* Planilha executa célula que começa com =, +, -, @, tab ou retorno — as
   aspas do CSV não impedem. Texto assim ganha um apóstrofo na frente. */
export function celulaSegura(valor) {
  const texto = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(texto) && !NUMERO.test(texto)) return `'${texto}`;
  return texto;
}

export function montarCSV(rows, columns) {
  const celula = (valor) => `"${celulaSegura(valor).replace(/"/g, '""')}"`;
  const head = columns.map((c) => celula(c.label)).join(";");
  const body = rows.map((r) => columns.map((c) => celula(c.csv ? c.csv(r) : r[c.key])).join(";"));
  return "﻿" + [head, ...body].join("\n");
}

export function exportCSV(rows, columns, filename) {
  const blob = new Blob([montarCSV(rows, columns)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
