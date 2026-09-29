import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { IndicatorCard } from "../../design-system/IndicatorCard.jsx";

export function PainelAdm({ pessoas, projetos, solicitacoes, onIrSolicitacoes, onIrPessoas }) {
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente");
  return (
    <div className="ds-page">
      <PageHeader title="Painel" subtitle="Administrativo" />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "var(--space-4)",
        }}
      >
        <IndicatorCard label="Pessoas cadastradas" value={String(pessoas.length)} />
        <IndicatorCard label="Projetos" value={String(projetos.length)} />
        <IndicatorCard label="Solicitações pendentes" value={String(pendentes.length)} />
      </div>
      <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
        <Button variant="primario" icon="key" onClick={onIrSolicitacoes}>Revisar solicitações</Button>
        <Button variant="secundario" icon="users" onClick={onIrPessoas}>Gerenciar pessoas</Button>
      </div>
    </div>
  );
}
