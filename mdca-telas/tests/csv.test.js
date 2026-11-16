import { celulaSegura, montarCSV } from "../src/lib/csv.js";

test("texto que começa como fórmula sai como texto", () => {
  for (const perigoso of ["=1+1", "+SOMA(A1)", "-2+3", "@cmd", "\t=1", "=HYPERLINK(\"x\")"]) {
    expect(celulaSegura(perigoso)).toBe(`'${perigoso}`);
  }
});

test("valor monetário negativo continua número", () => {
  expect(celulaSegura("-150,50")).toBe("-150,50");
  expect(celulaSegura("-500.00")).toBe("-500.00");
  expect(celulaSegura("1200")).toBe("1200");
});

test("o arquivo inteiro passa pela proteção, inclusive nomes de categoria", () => {
  const columns = [
    { key: "rubrica", label: "Rubrica" },
    { key: "total", label: "Total", csv: (r) => r.total.toFixed(2) },
  ];
  const csv = montarCSV([{ rubrica: "=1+1", total: -12.5 }, { rubrica: "Ação \"x\"", total: 3 }], columns);
  const linhas = csv.replace("﻿", "").split("\n");
  expect(linhas[0]).toBe('"Rubrica";"Total"');
  expect(linhas[1]).toBe(`"'=1+1";"-12.50"`);
  expect(linhas[2]).toBe('"Ação ""x""";"3.00"');
});
