import { useState } from "react";
import { Plus } from "lucide-react";
import { col, sp } from "../../design/tokens.js";
import { isoDe } from "../../lib/datas.js";
import { idadeDe } from "../../lib/idade.js";
import { Button, Field, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { NomeComFoto } from "../../components/Avatar.jsx";

function CriancasScreen({ criancas, projetos, onNova, onEditar, onToast, onAbrir, fotoDe }) {
  const rows = criancas.map((c) => ({ ...c, idade: idadeDe(c.nascimento) ?? c.idade, projetoNome: projetos.find((p) => p.id === c.projetoId)?.nome || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Crianças">
        {onNova && <Button variant="primario" icon={Plus} onClick={onNova}>Cadastrar criança</Button>}
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onAbrir || onEditar || undefined}
        searchPlaceholder="Buscar por nome, responsável ou projeto" searchKeys={["nome", "responsavel", "projetoNome"]}
        emptyPrimeiro="Nenhuma criança cadastrada ainda." emptyActionLabel={onNova ? "Cadastrar criança" : undefined} onEmptyAction={onNova}
        exportName="criancas.csv" onToast={onToast} footerLabel="crianças"
        columns={[
          { key: "nome", label: "Nome", render: (r) => <NomeComFoto nome={r.nome} foto={fotoDe?.("crianca", r.id)} />, csv: (r) => r.nome },
          { key: "idade", label: "Idade", align: "right", mono: true },
          { key: "responsavel", label: "Responsável" },
          { key: "projetoNome", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projetoNome}</span> },
          { key: "acoes", label: "", sortable: false, align: "right", acao: true, render: (r) => onEditar && <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button> },
        ]}
      />
    </div>
  );
}

function NovaCriancaModal({ projetos, crianca, projetoInicial, onCancel, onSave }) {
  const [f, setF] = useState(crianca ? { ...crianca, nascimento: crianca.nascimento || "", projetoId: crianca.projetoId != null ? String(crianca.projetoId) : "" } : { nome: "", nascimento: "", responsavel: "", projetoId: projetoInicial ? String(projetoInicial) : "" });
  const [erro, setErro] = useState(false);
  const nascimentoOk = !!f.nascimento && f.nascimento <= isoDe(new Date());
  function submit() {
    if (!f.nome.trim() || !f.responsavel.trim() || !nascimentoOk) { setErro(true); return; }
    onSave({ id: f.id, nome: f.nome.trim(), nascimento: f.nascimento, responsavel: f.responsavel.trim(), projetoId: f.projetoId ? Number(f.projetoId) : null });
  }
  return (
    <Modal title={crianca ? "Editar criança" : "Cadastrar criança"} onCancel={onCancel} onConfirm={submit} confirmLabel={crianca ? "Salvar criança" : "Cadastrar criança"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Data de nascimento" error={erro && !nascimentoOk ? "Informe uma data de nascimento válida." : undefined}>
            <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(erro && !nascimentoOk)} value={f.nascimento} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
          </Field>
          <Field label="Responsável" error={erro && !f.responsavel.trim() ? "Informe o responsável." : undefined}>
            <input className="mdca-focus" style={inputStyle(erro && !f.responsavel.trim())} value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} />
          </Field>
        </div>
        <Field label="Projeto" optional>
          <select className="mdca-focus" style={inputStyle(false)} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>
            <option value="">Sem projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

export { CriancasScreen, NovaCriancaModal };
