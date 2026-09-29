import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { Tag } from "../../design-system/Tag.jsx";
import { useFakeLoading } from "../../lib/hooks.js";
import { fmtBRL } from "../../lib/format.js";
import { STATUS_LANCAMENTO } from "../../data/seed.js";

export function LancamentosScreen({ lancamentos, projetos, onOpen, onNovo, onToast }) {
  const loading = useFakeLoading(600);
  const nomeProjeto = (id) => projetos.find((p) => p.id === id)?.nome || "—";
  const rows = lancamentos.map((l) => ({ ...l, projeto: nomeProjeto(l.projetoId) }));

  const columns = [
    { key: "data", label: "Data" },
    { key: "descricao", label: "Descrição" },
    {
      key: "projeto",
      label: "Projeto",
      render: (r) => <span className="ds-text-secondary">{r.projeto}</span>,
    },
    { key: "rubrica", label: "Rubrica" },
    {
      key: "status",
      label: "Status",
      render: (r) => <Tag label={r.status} />,
    },
    {
      key: "valor",
      label: "Valor",
      align: "right",
      mono: true,
      sortValue: (r) => r.valor,
      render: (r) => (
        <span style={{ color: r.valor < 0 ? "var(--danger)" : "var(--text-primary)" }}>
          {r.valor < 0 ? "−" : "+"}
          {fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}
        </span>
      ),
      csv: (r) => r.valor.toFixed(2).replace(".", ","),
    },
  ];

  return (
    <div className="ds-page">
      <PageHeader
        title="Lançamentos"
        subtitle={`${lancamentos.length} registros · saldo ${fmtBRL(
          lancamentos.reduce((s, l) => s + l.valor, 0)
        )}`}
      >
        <Button variant="primario" icon="plus" onClick={onNovo}>
          Novo lançamento
        </Button>
      </PageHeader>
      <DataTable
        urlNs="lanc"
        columns={columns}
        rows={rows}
        onRowClick={onOpen}
        selectable
        loading={loading}
        searchPlaceholder="Buscar por descrição, projeto ou rubrica"
        searchKeys={["descricao", "projeto", "rubrica", "status"]}
        filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
        emptyPrimeiro="Nenhum lançamento em julho. Registrar o primeiro coloca o painel financeiro no ar."
        emptyActionLabel="Registrar o primeiro"
        onEmptyAction={onNovo}
        exportName="lancamentos.csv"
        onToast={onToast}
        footerLabel="lançamentos"
      />
    </div>
  );
}
