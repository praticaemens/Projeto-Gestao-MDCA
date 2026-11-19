import { describe, expect, it } from "vitest";
import { isValidElement, type ReactElement } from "react";
import { CONFIG_DE_ROTAS } from "./rotas";
import { NAVEGACAO } from "./navegacao";
import type { Papel } from "@/types/sessao";

/**
 * Esconder o item no menu NÃO protege a rota: quem colar a URL continua
 * entrando. Foi o que acontecia até 2026-11-17 — uma conta de tesouraria
 * abria `/criancas`, `/calendario`, `/fichas` e `/atendimentos` e via a casca
 * da tela, com a API respondendo 403 por baixo.
 *
 * Agora a rota exige os mesmos papéis que o menu. Como são duas listas em
 * arquivos diferentes, elas vão divergir um dia — este teste é o que avisa.
 *
 * Isto é navegação, não autorização: quem recusa o dado é o backend, a cada
 * requisição.
 */

interface No {
  path?: string;
  element?: unknown;
  children?: No[];
}

/** Caminha a árvore acumulando os papéis exigidos pelas guardas no caminho. */
function papeisPorRota(nos: No[], herdados: Papel[] = []): Map<string, Papel[]> {
  const mapa = new Map<string, Papel[]>();
  for (const no of nos) {
    let exigidos = herdados;
    if (isValidElement(no.element)) {
      const props = (no.element as ReactElement<{ papeis?: Papel[] }>).props;
      if (props.papeis) exigidos = props.papeis;
    }
    if (no.path) mapa.set(no.path, exigidos);
    if (no.children) {
      for (const [rota, p] of papeisPorRota(no.children, exigidos)) mapa.set(rota, p);
    }
  }
  return mapa;
}

const MAPA = papeisPorRota(CONFIG_DE_ROTAS as No[]);
const ITENS = NAVEGACAO.flatMap((g) =>
  g.itens.map((i) => ({ ...i, exigeFinanceiro: g.exigeFinanceiro ?? false })),
);

describe("rotas × navegação", () => {
  it.each(ITENS.filter((i) => !i.exigeFinanceiro).map((i) => [i.rota, i.papeis ?? []] as const))(
    "%s exige os mesmos papéis do menu",
    (rota, papeisDoMenu) => {
      expect(MAPA.has(rota)).toBe(true);
      expect([...(MAPA.get(rota) ?? [])].sort()).toEqual([...papeisDoMenu].sort());
    },
  );

  it("toda rota do menu existe na tabela de rotas", () => {
    for (const item of ITENS) expect(MAPA.has(item.rota)).toBe(true);
  });

  it("as rotas do financeiro não usam papéis daqui — quem decide é o backend deles", () => {
    for (const item of ITENS.filter((i) => i.exigeFinanceiro)) {
      expect(MAPA.get(item.rota)).toEqual([]);
    }
  });

  it("o perfil da criança é tão restrito quanto a lista", () => {
    expect(MAPA.get("/criancas/:id")).toEqual(MAPA.get("/criancas"));
  });

  /**
   * Páginas de detalhe não aparecem no menu, então a comparação item a item
   * acima não as alcança. Elas costumam nascer no mesmo PR da listagem e ficar
   * de fora da guarda — foi o que quase aconteceu com `/pessoas/:id`, que veio
   * no PR #30 solto, enquanto `/pessoas` já exigia papel.
   */
  it("o perfil da pessoa é tão restrito quanto a lista", () => {
    expect(MAPA.get("/pessoas/:id")).toEqual(MAPA.get("/pessoas"));
  });
});
