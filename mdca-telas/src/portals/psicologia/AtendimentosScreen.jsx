import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { Tag } from "../../design-system/Tag.jsx";

export function AtendimentosScreen({ atendimentos, projetos, usuario, onNovo, onToast }) {
  const rows = atendimentos.map((a) => ({
    ...a,
    projeto: projetos.find((p) => p.id === a.projetoId)?.nome || "—",
  }));

  return (
    <div className="ds-page">
      <PageHeader title="Atendimentos" subtitle={`Psicologia · ${usuario.nome}`}>
        <Button variant="primario" icon="plus" onClick={onNovo}>Registrar atendimento</Button>
      </PageHeader>
      <DataTable
        urlNs="at"
        rows={rows}
        loading={false}
        searchPlaceholder="Buscar por criança, projeto ou psicólogo"
        searchKeys={["crianca", "projeto", "psicologo", "tipo", "status"]}
        filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum atendimento registrado ainda."
        emptyActionLabel="Registrar atendimento"
        onEmptyAction={onNovo}
        exportName="atendimentos.csv"
        onToast={onToast}
        footerLabel="atendimentos"
        columns={[
          { key: "data", label: "Data" },
          { key: "crianca", label: "Criança ou adolescente" },
          {
            key: "projeto",
            label: "Projeto",
            render: (r) => <span className="ds-text-secondary">{r.projeto}</span>,
          },
          { key: "psicologo", label: "Psicólogo" },
          { key: "tipo", label: "Tipo" },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
        ]}
      />
    </div>
  );
}
