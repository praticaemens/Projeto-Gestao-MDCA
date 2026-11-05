import { dataLocalISO, intervaloPeriodo, resumoPeriodo } from "../src/lib/datas.js";

describe("períodos", () => {
  test("fecha fevereiro no último dia, inclusive em ano bissexto", () => {
    expect(intervaloPeriodo({ tipo: "mes", mes: "2024-02" })).toEqual(["2024-02-01", "2024-02-29"]);
    expect(intervaloPeriodo({ tipo: "mes", mes: "2025-02" })).toEqual(["2025-02-01", "2025-02-28"]);
  });

  test("preserva os limites escolhidos para um intervalo personalizado", () => {
    const periodo = { tipo: "personalizado", inicio: "2026-01-15", fim: "2026-02-03" };
    expect(intervaloPeriodo(periodo)).toEqual(["2026-01-15", "2026-02-03"]);
    expect(resumoPeriodo(periodo)).toBe("15/01/2026 a 03/02/2026");
  });

  test("formata a data local sem deslocá-la para o fuso UTC", () => {
    expect(dataLocalISO(new Date(2026, 9, 14, 23, 30))).toBe("2026-10-14");
  });
});
