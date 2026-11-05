import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { PageHeader, Card } from "../../components/ui.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { agruparPorRubrica } from "./modelo.js";

/**
 * `relatorio` é a resposta de `GET /api/v1/prestacao-contas` (sessão integrada);
 * sem ele, o total sai dos lançamentos em memória (demonstração).
 * `estado`: "carregando" | "erro" | "ok".
 */
function PrestacaoContasScreen({ lancamentos, relatorio, estado = "ok", onTentarNovamente, permitido, onSolicitar, solicitado, textoSemAcesso, onToast }) {
  if (!permitido) {
    return (
      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
        <PageHeader title="Prestação de contas" />
        <Card>
          <RestrictedState
            texto={textoSemAcesso || "Este relatório é restrito à coordenação administrativa. Solicite acesso a quem administra o portal."}
            onRequestAccess={onSolicitar} requested={solicitado}
          />
        </Card>
      </div>
    );
  }
  const porRubrica = relatorio ? relatorio.itens : agruparPorRubrica(lancamentos);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Prestação de contas" />
      {estado === "erro" && <ErrorBanner message="Não foi possível carregar a prestação de contas." onRetry={onTentarNovamente} />}
      <DataTable
        rows={estado === "erro" ? [] : porRubrica} loading={estado === "carregando"} getId={(r) => r.rubrica}
        searchPlaceholder="Buscar rubrica" searchKeys={["rubrica"]}
        exportName="prestacao-de-contas.csv" onToast={onToast} footerLabel="rubricas"
        emptyPrimeiro={estado === "erro" ? "O relatório não pôde ser carregado." : "Nenhuma rubrica movimentada no período."}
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
