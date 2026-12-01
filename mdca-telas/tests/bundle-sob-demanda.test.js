/* Trava do carregamento sob demanda.

   O `PainelFinanceiro` é a única tela que importa `recharts`, que com o `d3`
   junto pesa 476 KB — era quase metade do que o site baixava. Ele sai do
   barril `features/financeiro/index.js` de propósito, e o App o carrega com
   `lazy()`.

   O erro fácil é alguém reexportar de volta no barril "para ficar igual aos
   outros". Isso não quebra nada visível: o site continua funcionando, os
   testes continuam passando, e o primeiro carregamento volta a 1 MB sem
   ninguém notar. Daí este teste. */
import fs from "node:fs";
import path from "node:path";
import * as barril from "../src/features/financeiro/index.js";

test("o barril do financeiro não reexporta o PainelFinanceiro", () => {
  expect(Object.keys(barril)).not.toContain("PainelFinanceiro");
  // As outras telas continuam saindo daqui — a exceção é só a pesada.
  expect(Object.keys(barril)).toEqual(
    expect.arrayContaining(["LancamentosScreen", "PrestacaoContasScreen", "AuditoriaScreen"]),
  );
});

test("só o PainelFinanceiro importa recharts", () => {
  // `import.meta` não existe no CommonJS do Jest (ver jest.config.cjs); o
  // Jest roda a partir da raiz do pacote, então `process.cwd()` basta.
  const dir = path.join(process.cwd(), "src/features/financeiro/");
  const culpados = fs.readdirSync(dir)
    .filter((f) => f.endsWith(".jsx"))
    .filter((f) => /from ["']recharts["']/.test(fs.readFileSync(dir + f, "utf8")));
  // Se outra tela passar a usar gráficos, ela também precisa entrar no
  // `lazy()` — senão arrasta os 476 KB de volta para o carregamento inicial.
  expect(culpados).toEqual(["PainelFinanceiro.jsx"]);
});
