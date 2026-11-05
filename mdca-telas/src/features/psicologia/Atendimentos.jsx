import { useState } from "react";
import { col, sp } from "../../design/tokens.js";
import { hoje } from "../../lib/datas.js";
import { Button, Field, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Tag } from "../../components/status.jsx";
import { Modal } from "../../components/Modal.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { Plus } from "lucide-react";

export function NovoAtendimentoModal({ projetos, usuario, onCancel, onCreate }) {
  const [f, setF] = useState({ crianca: "", projetoId: "", tipo: "Individual", status: "Agendado" });
  const [erro, setErro] = useState(false);
  return (
    <Modal
      title="Registrar atendimento" onCancel={onCancel} variant="primario" confirmLabel="Registrar atendimento"
      onConfirm={() => { if (!f.crianca.trim() || !f.projetoId) { setErro(true); return; } onCreate({ id: Date.now(), data: hoje(), crianca: f.crianca.trim(), psicologo: usuario.nome, projetoId: Number(f.projetoId), tipo: f.tipo, status: f.status }); }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Criança ou adolescente" error={erro && !f.crianca.trim() ? "Informe o primeiro nome e as iniciais." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.crianca.trim())} value={f.crianca} onChange={(e) => setF({ ...f, crianca: e.target.value })} placeholder="Ex.: Ana L. S." />
        </Field>
        <Field label="Projeto" error={erro && !f.projetoId ? "Selecione o projeto." : undefined}>
          <select className="mdca-focus" style={inputStyle(erro && !f.projetoId)} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>
            <option value="">Selecione o projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Tipo">
            <select className="mdca-focus" style={inputStyle(false)} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              <option>Individual</option><option>Familiar</option><option>Grupo</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="mdca-focus" style={inputStyle(false)} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option>Agendado</option><option>Concluído</option>
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export function AtendimentosScreen({ atendimentos, projetos, onNovo, onToast }) {
  const rows = atendimentos.map((a) => ({ ...a, projeto: projetos.find((p) => p.id === a.projetoId)?.nome || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Atendimentos">
        <Button variant="primario" icon={Plus} onClick={onNovo}>Registrar atendimento</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false}
        searchPlaceholder="Buscar por criança, projeto ou psicólogo" searchKeys={["crianca", "projeto", "psicologo", "tipo", "status"]}
        filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum atendimento registrado ainda." emptyActionLabel="Registrar atendimento" onEmptyAction={onNovo}
        exportName="atendimentos.csv" onToast={onToast} footerLabel="atendimentos"
        columns={[
          { key: "data", label: "Data" },
          { key: "crianca", label: "Criança ou adolescente" },
          { key: "projeto", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projeto}</span> },
          { key: "psicologo", label: "Psicólogo" },
          { key: "tipo", label: "Tipo" },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
        ]}
      />
    </div>
  );
}
