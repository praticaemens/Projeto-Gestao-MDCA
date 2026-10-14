export function exportCSV(rows, columns, filename) {
  const head = columns.map((c) => c.label).join(";");
  const body = rows.map((r) => columns.map((c) => `"${String(c.csv ? c.csv(r) : r[c.key] ?? "").replace(/"/g, '""')}"`).join(";"));
  const blob = new Blob(["\uFEFF" + [head, ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
