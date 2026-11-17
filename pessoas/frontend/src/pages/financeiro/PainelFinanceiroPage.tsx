import { Card, ErrorBanner, IndicatorCard, PageHeader } from "@/components/ui";
import { useResumoDoPainel } from "@/api/financeiro";
import { ErroDaApi } from "@/types/api";
import { emDataBR, emReais } from "./formatar";

/**
 * Visão geral do portal financeiro, servida por `GET /painel/resumo`.
 *
 * Os números são calculados pelo backend do financeiro, não aqui: somar
 * lançamento no navegador daria um total diferente do que a prestação de
 * contas mostra, e os dois precisam bater.
 */
export default function PainelFinanceiroPage() {
  const { data, isPending, error, refetch } = useResumoDoPainel();

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Visão financeira" />
        <ErrorBanner
          message={
            semPermissao
              ? "Sua conta não tem acesso ao portal financeiro."
              : "Não foi possível carregar a visão financeira."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="Visão financeira"
        subtitle={
          data ? `Período de ${emDataBR(data.inicio)} a ${emDataBR(data.fim)}` : "Carregando…"
        }
      />

      <div className="ds-indicator-row">
        <IndicatorCard label="Saldo atual" value={isPending ? "…" : emReais(data?.saldo ?? 0)} />
        <IndicatorCard label="Entradas" value={isPending ? "…" : emReais(data?.entradas ?? 0)} />
        <IndicatorCard label="Saídas" value={isPending ? "…" : emReais(data?.saidas ?? 0)} />
        <IndicatorCard
          label="Vencimentos no período"
          value={isPending ? "…" : (data?.vencimentos.total ?? 0)}
        />
      </div>

      <Card>
        <h2 className="ds-card__titulo">Gastos por categoria</h2>
        {isPending && <p className="ds-body ds-text-secondary">Carregando…</p>}
        {!isPending && (data?.gastosPorCategoria.length ?? 0) === 0 && (
          <p className="ds-body ds-text-secondary">Nenhum gasto concluído neste período.</p>
        )}
        {!isPending && (data?.gastosPorCategoria.length ?? 0) > 0 && (
          <ul className="ds-lista-chave-valor">
            {data?.gastosPorCategoria.map((g) => (
              <li key={g.nome}>
                <span>{g.nome}</span>
                <span className="ds-mono">
                  {emReais(g.valor)} · {g.percentual}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
