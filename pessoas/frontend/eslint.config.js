import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["dist", "coverage"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,

      // Regras do projeto, não de estilo. Estilo é assunto do Prettier
      // (PADROES_TECNICOS.md §4: "formatação não é assunto de review").

      // Nada de token/dado pessoal em armazenamento do navegador.
      // Ver frontend/CLAUDE.md, seção "Sessão e token".
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: "Proibido: ver frontend/CLAUDE.md, seção 'Sessão e token'." },
        { name: "sessionStorage", message: "Proibido: ver frontend/CLAUDE.md, seção 'Sessão e token'." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "localStorage", message: "Proibido: ver frontend/CLAUDE.md, seção 'Sessão e token'." },
        { object: "window", property: "sessionStorage", message: "Proibido: ver frontend/CLAUDE.md, seção 'Sessão e token'." },
      ],
      // console.log de objeto de resposta vaza dado de criança no DevTools
      // e em qualquer coletor de log do navegador. constituição §1.
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "src/testes/**"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
);
