import { useState } from "react";
import { KeyRound } from "lucide-react";
import { col, type, sp } from "../../design/tokens.js";
import { Button, Field, PageHeader, Card } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { PERFIS, Tag, PerfilTag } from "../../components/status.jsx";
import { EmptyState } from "../../components/feedback.jsx";
import { DataTable } from "../../components/DataTable.jsx";

function SolicitacoesScreen({ solicitacoes, onAprovar, onRecusar, onToast }) {
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Solicitações" />
      <DataTable
        rows={solicitacoes} loading={false}
        searchPlaceholder="Buscar solicitante" searchKeys={["nome", "email", "acesso", "status"]}
        filtro={{ label: "Status", opcoes: ["Pendente", "Aprovado", "Recusado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhuma solicitação de acesso até agora."
        exportName="solicitacoes.csv" onToast={onToast} footerLabel="solicitações"
        columns={[
          { key: "data", label: "Data" },
          { key: "nome", label: "Solicitante" },
          { key: "email", label: "E-mail" },
          { key: "acesso", label: "Acesso pedido", render: (r) => <PerfilTag perfil={r.acesso === "psicologia" ? "psicologo" : r.acesso} /> },
          { key: "justificativa", label: "Justificativa", render: (r) => <span style={{ color: col.n600 }}>{r.justificativa || "—"}</span> },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => r.status === "Pendente" ? (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="primario" onClick={() => onAprovar(r)}>Aprovar</Button>
                <Button small variant="destrutivo" onClick={() => onRecusar(r)}>Recusar</Button>
              </div>
            ) : <span style={{ ...type.legenda, color: col.n400 }}>Resolvido</span>,
          },
        ]}
      />
    </div>
  );
}

function SolicitarAcessoScreen({ usuario, solicitacoes, onSolicitar }) {
  const [acesso, setAcesso] = useState("financeiro");
  const [justificativa, setJustificativa] = useState("");
  const minhas = solicitacoes.filter((s) => s.email === usuario.email);
  const pendente = minhas.some((s) => s.status === "Pendente");

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Solicitar acesso" />
      <Card padding={sp.s5}>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <p style={{ ...type.corpo, color: col.n600, margin: 0, maxWidth: 520 }}>
            Seu perfil dá acesso ao portal de psicologia. Para ver o portal financeiro ou o administrativo, a coordenação precisa aprovar.
          </p>
          <Field label="Portal">
            <select className="mdca-focus" style={inputStyle(false)} value={acesso} onChange={(e) => setAcesso(e.target.value)}>
              <option value="financeiro">Financeiro</option>
              <option value="administrativo">Administrativo</option>
            </select>
          </Field>
          <Field label="Justificativa" optional>
            <input className="mdca-focus" style={inputStyle(false)} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Ex.: preciso conferir gastos do projeto de acolhimento" />
          </Field>
          <div>
            <Button variant="primario" icon={KeyRound} disabled={pendente} onClick={() => { onSolicitar(acesso, justificativa); setJustificativa(""); }}>
              {pendente ? "Você já tem um pedido pendente" : "Enviar solicitação"}
            </Button>
          </div>
        </div>
      </Card>

      <div>
        <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Meus pedidos</h3>
        <Card>
          {minhas.length === 0 ? (
            <EmptyState title="Você ainda não pediu acesso a outro portal." />
          ) : minhas.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `12px ${sp.s5}px`, borderTop: i === 0 ? "none" : `1px solid ${col.n100}` }}>
              <div>
                <div style={{ ...type.corpoCompacto, color: col.n900 }}>Acesso {PERFIS[s.acesso]?.label || s.acesso}</div>
                <div style={{ ...type.legenda, color: col.n500 }}>Pedido em {s.data}{s.justificativa ? ` · ${s.justificativa}` : ""}</div>
              </div>
              <Tag label={s.status} />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

export { SolicitacoesScreen, SolicitarAcessoScreen };
