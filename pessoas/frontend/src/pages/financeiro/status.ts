import type { TomDeTag } from "@/components/ui";
import type { StatusLancamento } from "@/types/financeiro";

/**
 * Status de lançamento na tela. Os valores possíveis são os do enum do backend
 * (`StatusLancamento`) — a lista NÃO é inventada aqui, e o `Record` tipado
 * garante que, se o backend ganhar um status novo, o TypeScript reclama em vez
 * de a tela mostrar uma etiqueta cinza sem rótulo.
 *
 * A cor reforça, nunca carrega sozinha a informação: o texto está sempre lá.
 */
export const STATUS_DE_LANCAMENTO: Record<StatusLancamento, { label: string; tone: TomDeTag }> = {
  Pago: { label: "Pago", tone: "success" },
  Recebido: { label: "Recebido", tone: "success" },
  "A pagar": { label: "A pagar", tone: "warning" },
  "A receber": { label: "A receber", tone: "info" },
  "Aguardando NF": { label: "Aguardando NF", tone: "neutral" },
  Vencido: { label: "Vencido", tone: "danger" },
};
