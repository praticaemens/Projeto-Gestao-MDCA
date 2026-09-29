import { useState } from "react";
import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { IndicatorCard } from "../../design-system/IndicatorCard.jsx";
import { DataTable } from "../../design-system/DataTable.jsx";
import { Tag, PerfilTag } from "../../design-system/Tag.jsx";
import { fmtBRL } from "../../lib/format.js";
import { STATUS_LANCAMENTO } from "../../data/seed.js";

/**
 * Detalhe do projeto — três abas (regra 7.4: até 5 abas).
 * Volta com botão em link, breadcrumb já mostra a hierarquia
 * (regra 8: portal → seção → registro).
 */
export function ProjetoDetalhe({
  projeto,
  lancamentos,
  pessoas,
  atendimentos,
  onVoltar,
  onAbrirLancamento,
  onNovoLancamento,
  onToast,
  podeLancar,
}) {
  const [aba, setAba] = useState("lancamentos");
  const ls = lancamentos.filter((l) => l.projetoId === projeto.id);
  const equipe = pessoas.filter((p) => p.projetos?.includes(projeto.id));
  const ats = atendimentos.filter((a) => a.projetoId === projeto.id);
  const ganhos = ls.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const gastos = Math.abs(ls.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));

  const abas = [
    { key: "lancamentos", label: `Lançamentos (${ls.length})` },
    { key: "pessoas", label: `Pessoas envolvidas (${equipe.length})` },
    { key: "atendimentos", label: `Atendimentos (${ats.length})` },
  ];

  return (
    <div className="ds-page">
      <button
        type="button"
        className="ds-link-btn"
        onClick={onVoltar}
        style={{ alignSelf: "flex-start" }}
      >
        ← Voltar para projetos
      </button>

      <PageHeader
        title={projeto.nome}
        subtitle={`Coordenação: ${projeto.coordenador} · início em ${projeto.inicio}`}
      >
        {podeLancar && (
          <Button variant="primario" icon="plus" onClick={() => onNovoLancamento(projeto)}>
            Novo lançamento
          </Button>
        )}
      </PageHeader>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "var(--space-4)",
        }}
      >
        <IndicatorCard label="Ganhos" value={fmtBRL(ganhos)} />
        <IndicatorCard label="Gastos" value={fmtBRL(gastos)} />
        <IndicatorCard label="Saldo" value={fmtBRL(ganhos - gastos)} />
        <IndicatorCard label="Pessoas envolvidas" value={String(equipe.length)} />
      </div>

      <div role="tablist" aria-label="Abas do projeto" className="ds-tabs">
        {abas.map((a) => (
          <button
            key={a.key}
            role="tab"
            aria-selected={aba === a.key}
            className="ds-tabs__item"
            onClick={() => setAba(a.key)}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "lancamentos" && (
        <DataTable
          urlNs={`p${projeto.id}l`}
          rows={ls}
          onRowClick={onAbrirLancamento}
          loading={false}
          searchPlaceholder="Buscar lançamento do projeto"
          searchKeys={["descricao", "rubrica", "status"]}
          filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
          emptyPrimeiro="Este projeto ainda não tem lançamentos."
          emptyActionLabel={podeLancar ? "Registrar lançamento" : undefined}
          onEmptyAction={() => onNovoLancamento(projeto)}
          exportName={`lancamentos-projeto-${projeto.id}.csv`}
          onToast={onToast}
          footerLabel="lançamentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "descricao", label: "Descrição" },
            { key: "rubrica", label: "Rubrica" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
            {
              key: "valor",
              label: "Valor",
              align: "right",
              mono: true,
              sortValue: (r) => r.valor,
              render: (r) => (
                <span style={{ color: r.valor < 0 ? "var(--danger)" : "var(--text-primary)" }}>
                  {r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}
                </span>
              ),
              csv: (r) => r.valor.toFixed(2),
            },
          ]}
        />
      )}

      {aba === "pessoas" && (
        <DataTable
          urlNs={`p${projeto.id}pes`}
          rows={equipe}
          loading={false}
          searchPlaceholder="Buscar pessoa"
          searchKeys={["nome", "email"]}
          filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
          emptyPrimeiro="Nenhuma pessoa vinculada a este projeto ainda."
          exportName={`equipe-projeto-${projeto.id}.csv`}
          onToast={onToast}
          footerLabel="pessoas"
          columns={[
            { key: "nome", label: "Nome" },
            { key: "email", label: "E-mail" },
            { key: "perfil", label: "Perfil", render: (r) => <PerfilTag perfil={r.perfil} /> },
          ]}
        />
      )}

      {aba === "atendimentos" && (
        <DataTable
          urlNs={`p${projeto.id}at`}
          rows={ats}
          loading={false}
          searchPlaceholder="Buscar atendimento"
          searchKeys={["crianca", "psicologo", "tipo", "status"]}
          filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
          emptyPrimeiro="Nenhum atendimento registrado neste projeto."
          exportName={`atendimentos-projeto-${projeto.id}.csv`}
          onToast={onToast}
          footerLabel="atendimentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "crianca", label: "Criança ou adolescente" },
            { key: "psicologo", label: "Psicólogo" },
            { key: "tipo", label: "Tipo" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          ]}
        />
      )}
    </div>
  );
}
