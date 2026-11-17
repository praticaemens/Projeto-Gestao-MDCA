/**
 * Formatação local das telas do financeiro. Fica aqui, e não em
 * `src/types/`, porque só estas três telas usam — a regra da pasta é promover
 * para `components/` quando uma segunda área precisar.
 */

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const emReais = (valor: number) => MOEDA.format(valor ?? 0);

/**
 * Datas chegam em ISO (UTC) e são exibidas no fuso de quem olha — é trabalho
 * desta camada, não do backend (PADROES_TECNICOS §2).
 *
 * `dataISO` do lançamento é dia, sem hora. Partir a string evita o clássico
 * `new Date("2026-01-10")` virar 09/01 em fuso negativo, que foi um dos
 * defeitos apontados na revisão do PR #13.
 */
export function emDataBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const partes = iso.split("T")[0]?.split("-") ?? [];
  const [ano, mes, dia] = partes;
  if (!ano || !mes || !dia) return iso;
  return `${dia}/${mes}/${ano}`;
}
