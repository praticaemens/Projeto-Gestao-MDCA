import type { Crianca } from "@/types/crianca";
import type { Projeto } from "@/types/projeto";

/** Data de hoje como AAAA-MM-DD no fuso do navegador (para validar "não futura"). */
export function hojeIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Idade em anos completos a partir de `AAAA-MM-DD`; `null` se a data for inválida ou futura. */
export function idadeEmAnos(nascimento: string): number | null {
  const [a, m, d] = nascimento.slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade -= 1;
  return idade >= 0 ? idade : null;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return (primeira + ultima).toUpperCase();
}

export const SEM_PROJETO = "Sem projeto";

export function nomeDoProjeto(crianca: Crianca, projetos: Projeto[]): string {
  if (crianca.projetoId === null) return SEM_PROJETO;
  return projetos.find((p) => p.id === crianca.projetoId)?.nome ?? `Projeto ${crianca.projetoId}`;
}
