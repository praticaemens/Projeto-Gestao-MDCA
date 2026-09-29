/**
 * Formatação numérica e monetária no padrão pt-BR.
 * Regra 4 do documento: R$ 1.234,56, milhar com ponto, tabular-nums.
 */

export const fmtBRL = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const fmtBRLAbbr = (v) => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (abs >= 10_000) return `R$ ${(v / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return fmtBRL(v);
};

export const fmtSigned = (v) => {
  const s = fmtBRL(Math.abs(v)).replace("R$", "R$ ");
  return `${v < 0 ? "−" : "+"}${s}`;
};

export const hoje = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * Exporta linhas como CSV pt-BR (separador ; e BOM UTF-8 para Excel abrir
 * com acento correto). Regra 12: números no padrão brasileiro.
 */
export function exportCSV(rows, columns, filename) {
  const head = columns.map((c) => c.label).join(";");
  const body = rows.map((r) =>
    columns
      .map((c) => `"${String(c.csv ? c.csv(r) : r[c.key] ?? "").replace(/"/g, '""')}"`)
      .join(";")
  );
  const blob = new Blob(["﻿" + [head, ...body].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
