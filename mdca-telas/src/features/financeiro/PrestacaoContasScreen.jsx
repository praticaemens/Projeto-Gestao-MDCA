import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { RUBRICAS } from "../../demo/financeiro.js";
import { PageHeader, Card } from "../../components/ui.jsx";
import { RestrictedState } from "../../components/feedback.jsx";
import { DataTable } from "../../components/DataTable.jsx";

function PrestacaoContasScreen({ lancamentos, permitido, onSolicitar, solicitado, onToast }) {
  if (!permitido) {
    return (
      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
        <PageHeader title="Prestação de contas" />
        <Card>
          <RestrictedState texto="Este relatório é restrito à coordenação administrativa. Solicite acesso a quem administra o portal." onRequestAccess={onSolicitar} requested={solicitado} />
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
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Prestação de contas" />
      <DataTable
        rows={porRubrica} loading={false} getId={(r) => r.rubrica}
        searchPlaceholder="Buscar rubrica" searchKeys={["rubrica"]}
        exportName="prestacao-de-contas.csv" onToast={onToast} footerLabel="rubricas"
        emptyPrimeiro="Nenhuma rubrica movimentada no período."
        columns={[
          { key: "rubrica", label: "Rubrica" },
          { key: "registros", label: "Registros", align: "right", mono: true },
          { key: "total", label: "Total", align: "right", mono: true, render: (r) => <span style={{ color: r.total < 0 ? col.danger : col.n900 }}>{fmtBRL(r.total)}</span>, csv: (r) => r.total.toFixed(2) },
        ]}
      />
    </div>
  );
}

export { PrestacaoContasScreen };
