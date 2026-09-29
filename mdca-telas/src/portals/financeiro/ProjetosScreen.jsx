import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { Tag } from "../../design-system/Tag.jsx";
import { fmtBRL } from "../../lib/format.js";

export function ProjetosScreen({ projetos, lancamentos, pessoas, onAbrir, onNovo, onToast, podeCriar, urlNs = "proj" }) {
  const rows = projetos.map((p) => {
    const ls = lancamentos.filter((l) => l.projetoId === p.id);
    return {
      ...p,
      ganhos: ls.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0),
      gastos: Math.abs(ls.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0)),
      saldo: ls.reduce((s, l) => s + l.valor, 0),
      equipe: pessoas.filter((x) => x.projetos?.includes(p.id)).length,
    };
  });

  const columns = [
    { key: "nome", label: "Projeto" },
    { key: "coordenador", label: "Coordenação" },
    { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
    { key: "equipe", label: "Pessoas", align: "right", mono: true },
    { key: "ganhos", label: "Ganhos", align: "right", mono: true, sortValue: (r) => r.ganhos, render: (r) => fmtBRL(r.ganhos), csv: (r) => r.ganhos.toFixed(2) },
    {
      key: "gastos",
      label: "Gastos",
      align: "right",
      mono: true,
      sortValue: (r) => r.gastos,
      render: (r) => <span style={{ color: "var(--danger)" }}>{fmtBRL(r.gastos)}</span>,
      csv: (r) => r.gastos.toFixed(2),
    },
    {
      key: "saldo",
      label: "Saldo",
      align: "right",
      mono: true,
      sortValue: (r) => r.saldo,
      render: (r) => (
        <span style={{ color: r.saldo < 0 ? "var(--danger)" : "var(--text-primary)" }}>
          {fmtBRL(r.saldo)}
        </span>
      ),
      csv: (r) => r.saldo.toFixed(2),
    },
  ];

  return (
    <div className="ds-page">
      <PageHeader title="Projetos" subtitle="Clique em um projeto para ver lançamentos e equipe">
        {podeCriar && (
          <Button variant="primario" icon="plus" onClick={onNovo}>Novo projeto</Button>
        )}
      </PageHeader>
      <DataTable
        urlNs={urlNs}
        columns={columns}
        rows={rows}
        onRowClick={onAbrir}
        loading={false}
        searchPlaceholder="Buscar projeto"
        searchKeys={["nome", "coordenador", "status"]}
        filtro={{ label: "Status", opcoes: ["Em andamento", "Encerrado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum projeto cadastrado ainda."
        emptyActionLabel={podeCriar ? "Criar projeto" : undefined}
        onEmptyAction={onNovo}
        exportName="projetos.csv"
        onToast={onToast}
        footerLabel="projetos"
      />
    </div>
  );
}
