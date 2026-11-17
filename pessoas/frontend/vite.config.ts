import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/testes/setup.ts"],
    css: false,
    /**
     * O vitest sobe um worker jsdom por arquivo de teste. Com 16 arquivos
     * cabia na maquina; com as suites do financeiro sao 22, e sem limite ele
     * abre um por CPU — a largada custa ~2,8s cada e os testes passam a
     * disputar processador. O sintoma nao e um teste errado: e um teste
     * DIFERENTE falhando a cada rodada, ora por timeout, ora por `getBy`
     * rodando antes de a tela pintar.
     *
     * Medido nesta maquina (16 CPUs), 22 arquivos, 3 rodadas cada:
     *   sem limite  18s, falha 1 ou 2 arquivos por rodada
     *   50% (8)     24s, 3/3 verdes
     *   4 workers   32s, 3/3 verdes
     *
     * Percentual, e nao numero fixo, para acompanhar a maquina de quem roda.
     */
    maxWorkers: "50%",
    /** Folga para a largada dos workers; teste quebrado falha na asserção. */
    testTimeout: 15_000,
  },
});
