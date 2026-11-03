import { Plus } from "lucide-react";
import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { Button, PageHeader } from "../../components/ui.jsx";
import { Tag } from "../../components/status.jsx";
import { DataTable } from "../../components/DataTable.jsx";

function ProjetosScreen({ titulo = "Projetos", projetos, lancamentos, pessoas, onAbrir, onNovo, onToast, podeCriar }) {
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
    { key: "ganhos", label: "Ganhos", align: "right", mono: true, render: (r) => fmtBRL(r.ganhos), csv: (r) => r.ganhos.toFixed(2) },
    { key: "gastos", label: "Gastos", align: "right", mono: true, render: (r) => <span style={{ color: col.danger }}>{fmtBRL(r.gastos)}</span>, csv: (r) => r.gastos.toFixed(2) },
    { key: "saldo", label: "Saldo", align: "right", mono: true, render: (r) => <span style={{ color: r.saldo < 0 ? col.danger : col.n900 }}>{fmtBRL(r.saldo)}</span>, csv: (r) => r.saldo.toFixed(2) },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title={titulo}>
        {podeCriar && <Button variant="primario" icon={Plus} onClick={onNovo}>Novo projeto</Button>}
      </PageHeader>
      <DataTable
        columns={columns} rows={rows} onRowClick={onAbrir} loading={false}
        searchPlaceholder="Buscar projeto" searchKeys={["nome", "coordenador", "status"]}
        filtro={{ label: "Status", opcoes: ["Em andamento", "Encerrado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum projeto cadastrado ainda." emptyActionLabel={podeCriar ? "Criar projeto" : undefined} onEmptyAction={onNovo}
        exportName="projetos.csv" onToast={onToast} footerLabel="projetos"
      />
    </div>
  );
}

export { ProjetosScreen };
