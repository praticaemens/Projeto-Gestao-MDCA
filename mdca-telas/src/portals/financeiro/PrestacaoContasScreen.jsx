import { Card } from "../../design-system/Card.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { RestrictedState } from "../../design-system/EmptyState.jsx";
import { fmtBRL } from "../../lib/format.js";
import { RUBRICAS } from "../../data/seed.js";

/**
 * Prestação de contas — restrita à coordenação (regra 9 · sem
 * permissão). O texto exato do documento vai aqui.
 */
export function PrestacaoContasScreen({ lancamentos, permitido, onSolicitar, solicitado }) {
  if (!permitido) {
    return (
      <div className="ds-page">
        <PageHeader title="Prestação de contas" subtitle="Financeiro" />
        <Card>
          <RestrictedState
            texto="Este relatório é restrito à coordenação. Solicite acesso a quem administra o portal."
            onRequestAccess={onSolicitar}
            requested={solicitado}
          />
        </Card>
      </div>
    );
  }

  const porRubrica = RUBRICAS.map((r) => ({
    rubrica: r,
    total: lancamentos.filter((l) => l.rubrica === r).reduce((s, l) => s + l.valor, 0),
    registros: lancamentos.filter((l) => l.rubrica === r).length,
  })).filter((r) => r.registros > 0);

  return (
    <div className="ds-page">
      <PageHeader title="Prestação de contas" subtitle="Consolidado por rubrica · julho de 2026" />
      <DataTable
        urlNs="pc"
        rows={porRubrica}
        loading={false}
        getId={(r) => r.rubrica}
        searchPlaceholder="Buscar rubrica"
        searchKeys={["rubrica"]}
        exportName="prestacao-de-contas.csv"
        footerLabel="rubricas"
        emptyPrimeiro="Nenhuma rubrica movimentada no período."
        columns={[
          { key: "rubrica", label: "Rubrica" },
          { key: "registros", label: "Registros", align: "right", mono: true, sortValue: (r) => r.registros },
          {
            key: "total",
            label: "Total",
            align: "right",
            mono: true,
            sortValue: (r) => r.total,
            render: (r) => (
              <span style={{ color: r.total < 0 ? "var(--danger)" : "var(--text-primary)" }}>
                {fmtBRL(r.total)}
              </span>
            ),
            csv: (r) => r.total.toFixed(2),
          },
        ]}
      />
    </div>
  );
}
