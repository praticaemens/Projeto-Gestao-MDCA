import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Trava contra o problema que motivou toda a portabilidade das telas:
 * dado de exemplo morando dentro do frontend.
 *
 * Os dados ficticios do sistema vivem no BANCO, criados por
 * `backend/seeds/dados_ficticios.py`. Uma tela que precise de mais um
 * caso para exercitar acrescenta no catalogo de la — nunca num `const`
 * aqui dentro.
 *
 * Este teste le os proprios arquivos do projeto. Se falhar, a correcao
 * quase nunca e mexer neste teste.
 */

// `process.cwd()` e a raiz do pacote quando o vitest roda; `import.meta.url`
// nao resolve para caminho de disco dentro do ambiente jsdom.
const RAIZ = join(process.cwd(), "src");

function arquivosDeCodigo(pasta: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) {
      saida.push(...arquivosDeCodigo(caminho));
    } else if (/\.(ts|tsx)$/.test(nome)) {
      // Barra normal sempre: no Windows o `join` devolve `api\cliente.ts`, e
      // as comparacoes abaixo (`/testes/`, `api/cliente.ts`) deixavam de
      // casar — o teste acusava o proprio cliente de API.
      saida.push(caminho.replaceAll("\\", "/"));
    }
  }
  return saida;
}

/** Arquivos de teste podem (e devem) ter dado de exemplo. */
const ehTeste = (caminho: string) =>
  caminho.includes("/testes/") || /\.test\.tsx?$/.test(caminho);

const CODIGO = arquivosDeCodigo(RAIZ).filter((c) => !ehTeste(c));

describe("nenhum dado mockado no frontend", () => {
  it("encontra arquivos para analisar", () => {
    expect(CODIGO.length).toBeGreaterThan(15);
  });

  it("não existe arquivo de seed, mock ou fixture fora dos testes", () => {
    const suspeitos = CODIGO.filter((c) => /(seed|mock|fixture|dados-?iniciais)/i.test(c));
    expect(suspeitos).toEqual([]);
  });

  it("nenhuma senha escrita no código", () => {
    // O protótipo tinha `senha: "mdca"` numa lista de contas.
    const comSenha = CODIGO.filter((c) =>
      /\bsenha\s*:\s*["'`]/.test(readFileSync(c, "utf8")),
    );
    expect(comSenha).toEqual([]);
  });

  it("nenhuma das listas fixas do protótipo foi copiada", () => {
    const proibidos = [
      "CONTAS_INICIAIS",
      "PROJETOS_INICIAIS",
      "LANCAMENTOS_INICIAIS",
      "ATENDIMENTOS_INICIAIS",
    ];
    const achados = CODIGO.flatMap((c) => {
      const texto = readFileSync(c, "utf8");
      return proibidos.filter((p) => texto.includes(p)).map((p) => `${c}: ${p}`);
    });
    expect(achados).toEqual([]);
  });

  it("nenhuma tela busca dados sem passar pelo cliente de API", () => {
    // `fetch` fora de api/cliente.ts perde Bearer, 401 e envelope de erro.
    const forasteiros = CODIGO.filter(
      (c) => !c.endsWith("api/cliente.ts") && /\bfetch\s*\(/.test(readFileSync(c, "utf8")),
    );
    expect(forasteiros).toEqual([]);
  });
});

describe(".env.production só pode ter configuração pública", () => {
  const ARQUIVO = join(process.cwd(), ".env.production");

  /**
   * Este arquivo e versionado de proposito (a URL da API publica), e e por
   * isso que ele precisa de guarda: um `.env` versionado e o lugar mais
   * natural do mundo para alguem colar um segredo sem pensar.
   */
  const linhas = () =>
    readFileSync(ARQUIVO, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));

  it("toda variável começa com VITE_", () => {
    const fora = linhas().filter((l) => !l.startsWith("VITE_"));
    expect(fora).toEqual([]);
  });

  it("nenhum valor parece segredo", () => {
    const suspeitas = linhas().filter((l) =>
      /postgres(ql)?:\/\/|[0-9a-f]{32,}|secret|senha|password|token|_key/i.test(l),
    );
    expect(suspeitas).toEqual([]);
  });
});
