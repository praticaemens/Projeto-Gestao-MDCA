import type { Evento } from "@/types/evento";
import type { Crianca } from "@/types/crianca";

/** Camadas de aniversário. Cada camada é uma chave no conjunto de "ocultas". */
export const CAMADA_ANIV_CRIANCAS = "aniversarios:criancas";
export const CAMADA_ANIV_EQUIPE = "aniversarios:equipe";
export const camadaDoProjeto = (id: number) => `projeto:${id}`;

export type TipoDeItem = "evento" | "aniversarioCrianca" | "aniversarioEquipe";

/** O que aparece em uma célula do calendário: evento da API ou aniversário derivado. */
export interface ItemDoCalendario {
  chave: string;
  data: string;
  rotulo: string;
  tipo: TipoDeItem;
  camada: string;
  /** Só evento. */
  evento?: Evento;
  /** Aniversário de criança herda o projeto dela, só para o filtro `?projeto=`. */
  projetoId: number | null;
}

const dois = (n: number) => String(n).padStart(2, "0");

/** `Date` local -> AAAA-MM-DD (sem passar por UTC, que erraria o dia à noite). */
export function isoDe(d: Date): string {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export const hojeIso = () => isoDe(new Date());

/** Seis semanas começando no domingo, cobrindo o mês de `referencia`. */
export function celulasDoMes(referencia: Date): Date[] {
  const inicio = new Date(referencia.getFullYear(), referencia.getMonth(), 1 - referencia.getDay());
  return Array.from({ length: 42 }, (_, i) => new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i));
}

const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** Aniversário de 29/02 cai em 28/02 nos anos não bissextos. */
export function aniversarioNoAno(nascimentoIso: string, ano: number): string {
  const [, m, d] = nascimentoIso.slice(0, 10).split("-");
  const dia = m === "02" && d === "29" && !bissexto(ano) ? "28" : d;
  return `${ano}-${m}-${dia}`;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/**
 * Aniversários de criança: SÓ primeiro nome e dia/mês. Sem idade e sem
 * ligação com o perfil (decisão do produto: é dado de menor).
 */
export function aniversariosDeCriancas(criancas: Crianca[], anos: number[]): ItemDoCalendario[] {
  return anos.flatMap((ano) =>
    criancas
      .filter((c) => c.ativo && c.nascimento)
      .map((c) => ({
        chave: `ac${c.id}-${ano}`,
        data: aniversarioNoAno(c.nascimento, ano),
        rotulo: primeiroNome(c.nome),
        tipo: "aniversarioCrianca" as const,
        camada: CAMADA_ANIV_CRIANCAS,
        projetoId: c.projetoId,
      })),
  );
}

export function aniversariosDaEquipe(
  pessoas: { id: number; nome: string; ativo: boolean; nascimento?: string | null }[],
  anos: number[],
): ItemDoCalendario[] {
  return anos.flatMap((ano) =>
    pessoas
      .filter((p) => p.ativo && p.nascimento)
      .map((p) => ({
        chave: `af${p.id}-${ano}`,
        data: aniversarioNoAno(p.nascimento as string, ano),
        rotulo: primeiroNome(p.nome),
        tipo: "aniversarioEquipe" as const,
        camada: CAMADA_ANIV_EQUIPE,
        projetoId: null,
      })),
  );
}

export function itemDeEvento(e: Evento): ItemDoCalendario {
  return {
    chave: `e${e.id}`,
    data: e.data,
    rotulo: e.titulo,
    tipo: "evento",
    camada: camadaDoProjeto(e.projetoId),
    evento: e,
    projetoId: e.projetoId,
  };
}
