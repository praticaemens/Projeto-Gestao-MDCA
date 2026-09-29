import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { Tag, PerfilTag } from "../../design-system/Tag.jsx";

export function SolicitacoesScreen({ solicitacoes, onAprovar, onRecusar, onToast }) {
  return (
    <div className="ds-page">
      <PageHeader
        title="Solicitações de acesso"
        subtitle="Administrativo · apenas a conta ADM superior aprova novos acessos"
      />
      <DataTable
        urlNs="sol"
        rows={solicitacoes}
        loading={false}
        searchPlaceholder="Buscar solicitante"
        searchKeys={["nome", "email", "acesso", "status"]}
        filtro={{ label: "Status", opcoes: ["Pendente", "Aprovado", "Recusado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhuma solicitação de acesso até agora."
        exportName="solicitacoes.csv"
        onToast={onToast}
        footerLabel="solicitações"
        columns={[
          { key: "data", label: "Data" },
          { key: "nome", label: "Solicitante" },
          { key: "email", label: "E-mail" },
          {
            key: "acesso",
            label: "Acesso pedido",
            render: (r) => <PerfilTag perfil={r.acesso === "psicologia" ? "psicologo" : r.acesso} />,
          },
          {
            key: "justificativa",
            label: "Justificativa",
            render: (r) => <span className="ds-text-secondary">{r.justificativa || "—"}</span>,
          },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          {
            key: "acoes",
            label: "",
            sortable: false,
            align: "right",
            acao: true,
            render: (r) =>
              r.status === "Pendente" ? (
                <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end" }}>
                  <Button small variant="primario" onClick={() => onAprovar(r)}>Aprovar</Button>
                  <Button small variant="destrutivo" onClick={() => onRecusar(r)}>Recusar</Button>
                </div>
              ) : (
                <span className="ds-caption" style={{ color: "var(--text-disabled)" }}>Resolvido</span>
              ),
          },
        ]}
      />
    </div>
  );
}
