import { Card } from "../../design-system/Card.jsx";
import { Button } from "../../design-system/Button.jsx";
import { IndicatorCard } from "../../design-system/IndicatorCard.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { fmtBRL } from "../../lib/format.js";

/**
 * Painel Financeiro — cartões de indicador + saldo por projeto.
 *
 * Regra 11 · Visualização de dados: barras partem sempre do zero
 * (aqui usamos escala absoluta), com rótulo direto na série
 * quando houver espaço.
 */
export function PainelFinanceiro({ lancamentos, projetos, onVerLancamentos, onAbrirProjeto }) {
  const saldo = lancamentos.reduce((s, l) => s + l.valor, 0);
  const entradas = lancamentos.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidas = lancamentos.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0);
  const pendentes = lancamentos.filter((l) =>
    ["Aguardando NF", "Vencido"].includes(l.status)
  );
  const max = Math.max(
    ...projetos.map((p) =>
      Math.abs(lancamentos.filter((l) => l.projetoId === p.id).reduce((s, l) => s + l.valor, 0))
    ),
    1
  );

  return (
    <div className="ds-page">
      <PageHeader title="Painel" subtitle="Financeiro · julho de 2026">
        <Button variant="secundario" onClick={onVerLancamentos}>Ver lançamentos</Button>
      </PageHeader>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "var(--space-4)",
        }}
      >
        <IndicatorCard label="Saldo do período" value={fmtBRL(saldo)} delta="8,2% vs. junho" positive={saldo >= 0} />
        <IndicatorCard label="Entradas" value={fmtBRL(entradas)} delta="12,4% vs. junho" positive />
        <IndicatorCard label="Saídas" value={fmtBRL(Math.abs(saidas))} delta="3,1% vs. junho" positive={false} />
        <IndicatorCard
          label="Pendências"
          value={String(pendentes.length)}
          delta={`${fmtBRL(pendentes.reduce((s, l) => s + Math.abs(l.valor), 0))} em aberto`}
          positive={false}
        />
      </div>

      <Card pad>
        <h2 className="ds-t3" style={{ margin: "0 0 4px" }}>Saldo por projeto</h2>
        <p className="ds-caption" style={{ margin: "0 0 20px" }}>
          Julho de 2026 · valores em reais · link Ver dados em tabela abaixo
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {projetos.map((p) => {
            const saldoP = lancamentos
              .filter((l) => l.projetoId === p.id)
              .reduce((s, l) => s + l.valor, 0);
            return (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
                <button
                  type="button"
                  onClick={() => onAbrirProjeto(p)}
                  className="ds-link-btn"
                  style={{ width: 220, textAlign: "left", flexShrink: 0 }}
                >
                  {p.nome}
                </button>
                <div className="ds-bar">
                  <div
                    className={`ds-bar__fill ${saldoP < 0 ? "ds-bar__fill--neutral" : ""}`}
                    style={{ width: `${Math.min(100, (Math.abs(saldoP) / max) * 100)}%` }}
                  />
                </div>
                <span
                  className="ds-mono"
                  style={{
                    color: saldoP < 0 ? "var(--danger)" : "var(--text-primary)",
                    minWidth: 120,
                    textAlign: "right",
                    fontSize: "var(--font-size-compact)",
                  }}
                >
                  {saldoP < 0 ? "−" : ""}{fmtBRL(Math.abs(saldoP))}
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: "var(--space-4)" }}>
          <button type="button" className="ds-link-btn" onClick={onVerLancamentos}>
            Ver dados em tabela
          </button>
        </div>
      </Card>
    </div>
  );
}
