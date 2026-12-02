import { Tag, type TomDeTag } from "@/components/ui";
import type { PedidoVerba, StatusPedidoVerba } from "@/types/financeiro";
import { emDataBR, emReais } from "@/pages/financeiro/formatar";

/**
 * Peças das duas telas de verba (pedir e aprovar). Ficam nesta pasta porque
 * só elas usam. A cor reforça, o texto sempre está lá.
 */
const STATUS: Record<StatusPedidoVerba, { label: string; tone: TomDeTag }> = {
  pendente: { label: "Aguardando o financeiro", tone: "warning" },
  aprovado: { label: "Aprovado", tone: "success" },
  rejeitado: { label: "Rejeitado", tone: "danger" },
  cancelado: { label: "Cancelado", tone: "neutral" },
};

export function StatusDaVerba({ pedido }: { pedido: PedidoVerba }) {
  const s = STATUS[pedido.status];
  return (
    <span className="verba__status">
      <Tag tone={s.tone} label={s.label} />
      {pedido.situacaoPagamento && (
        <Tag tone={pedido.situacaoPagamento === "Pago" ? "success" : "info"} label={pedido.situacaoPagamento} />
      )}
    </span>
  );
}

/** O que o pedido é: valor, projeto, categoria, quem pediu, quando precisa. */
export function ResumoDoPedido({ pedido }: { pedido: PedidoVerba }) {
  const aprovadoDiferente = pedido.valorAprovado !== null && pedido.valorAprovado !== pedido.valor;
  return (
    <div className="solicitacao__dados">
      <strong>{pedido.descricao}</strong> <span className="mono">{emReais(pedido.valor)}</span>
      {aprovadoDiferente && <span className="ds-caption"> (aprovado: {emReais(pedido.valorAprovado!)})</span>}
      <div className="ds-caption">
        {pedido.projeto} · {pedido.categoria} · pedido por {pedido.solicitante} em {emDataBR(pedido.criadoEm)}
        {pedido.necessarioAte ? ` · precisa até ${emDataBR(pedido.necessarioAte)}` : ""}
        {pedido.fornecedor ? ` · ${pedido.fornecedor}` : ""}
      </div>
      {pedido.justificativa && <p className="ds-text-secondary">{pedido.justificativa}</p>}
      {pedido.decididoPor && pedido.status !== "pendente" && (
        <div className="ds-caption">
          {pedido.status === "cancelado" ? "Cancelado" : "Decidido"} por {pedido.decididoPor} em{" "}
          {emDataBR(pedido.decididoEm)}
          {pedido.motivoDecisao ? ` — ${pedido.motivoDecisao}` : ""}
        </div>
      )}
    </div>
  );
}
