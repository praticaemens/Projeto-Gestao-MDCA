import { Button, IconButton } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { PerfilTag } from "../../design-system/Tag.jsx";

export function PessoasScreen({ pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas.map((p) => ({
    ...p,
    projetosNomes:
      (p.projetos || [])
        .map((id) => projetos.find((x) => x.id === id)?.nome)
        .filter(Boolean)
        .join(", ") || "—",
  }));

  return (
    <div className="ds-page">
      <PageHeader
        title="Pessoas e acessos"
        subtitle="Administrativo · cada pessoa tem um perfil de acesso e pode estar ligada a projetos"
      >
        <Button variant="primario" icon="plus" onClick={onNova}>Cadastrar pessoa</Button>
      </PageHeader>
      <DataTable
        urlNs="pes"
        rows={rows}
        loading={false}
        onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, e-mail ou projeto"
        searchKeys={["nome", "email", "projetosNomes"]}
        filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
        emptyPrimeiro="Nenhuma pessoa cadastrada ainda."
        emptyActionLabel="Cadastrar pessoa"
        onEmptyAction={onNova}
        exportName="pessoas.csv"
        onToast={onToast}
        footerLabel="pessoas"
        columns={[
          { key: "nome", label: "Nome" },
          { key: "email", label: "E-mail" },
          {
            key: "perfil",
            label: "Perfil de acesso",
            render: (r) => <PerfilTag perfil={r.perfil} />,
          },
          {
            key: "projetosNomes",
            label: "Projetos",
            render: (r) => <span className="ds-text-secondary">{r.projetosNomes}</span>,
          },
          {
            key: "acoes",
            label: "",
            sortable: false,
            align: "right",
            acao: true,
            render: (r) => (
              <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end" }}>
                <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button>
                <IconButton icon="trash" label={`Remover ${r.nome}`} onClick={() => onExcluir(r)} />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
