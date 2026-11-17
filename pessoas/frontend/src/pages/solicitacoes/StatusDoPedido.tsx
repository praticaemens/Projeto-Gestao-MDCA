import { Tag, type TomDeTag } from "@/components/ui";
import type { StatusDaSolicitacao } from "@/types/solicitacao";

const TOM: Record<StatusDaSolicitacao, TomDeTag> = {
  Pendente: "warning",
  Aprovado: "success",
  Recusado: "neutral",
};

export function StatusDoPedido({ status }: { status: StatusDaSolicitacao }) {
  return <Tag label={status} tone={TOM[status] ?? "neutral"} />;
}
