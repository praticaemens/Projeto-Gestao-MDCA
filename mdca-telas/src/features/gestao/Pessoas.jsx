import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { isoDe } from "../../lib/datas.js";
import { Button, Field, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { PerfilTag } from "../../components/status.jsx";
import { Modal } from "../../components/Modal.jsx";
import { DataTable } from "../../components/DataTable.jsx";

function NovaPessoaModal({ projetos, pessoa, onCancel, onSave }) {
  const [f, setF] = useState(pessoa || { nome: "", email: "", perfil: "psicologo", projetos: [] });
  const [erro, setErro] = useState(false);

  function submit() {
    if (!f.nome.trim() || !f.email.trim()) { setErro(true); return; }
    onSave({
      ...f, id: f.id || Date.now(), nome: f.nome.trim(), email: f.email.trim(),
      senha: f.senha || "mdca",
      acessos: f.acessos || [f.perfil === "psicologo" ? "psicologia" : f.perfil],
    });
  }

  return (
    <Modal title={pessoa?.id ? "Editar pessoa" : "Cadastrar pessoa"} onCancel={onCancel} onConfirm={submit} confirmLabel={pessoa?.id ? "Salvar pessoa" : "Cadastrar pessoa"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <Field label="E-mail" error={erro && !f.email.trim() ? "Informe o e-mail." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.email.trim())} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="pessoa@mdca.org.br" />
        </Field>
        <Field label="Data de nascimento" optional>
          <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(false)} value={f.nascimento || ""} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
        </Field>
        <Field label="Perfil de acesso">
          <select
            className="mdca-focus" style={inputStyle(false)} value={f.perfil}
            onChange={(e) => setF({ ...f, perfil: e.target.value, acessos: [e.target.value === "psicologo" ? "psicologia" : e.target.value] })}
          >
            <option value="financeiro">Financeiro</option>
            <option value="administrativo">Administrativo</option>
            <option value="psicologo">Psicólogo</option>
          </select>
        </Field>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
          <label style={{ ...type.destaque, color: col.n900 }}>Projetos relacionados <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span></label>
          <div style={{ border: `1px solid ${col.n200}`, borderRadius: radius.r2, padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {projetos.map((p) => (
              <label key={p.id} style={{ display: "flex", alignItems: "center", gap: sp.s2, cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
                <input
                  type="checkbox" checked={f.projetos.includes(p.id)}
                  onChange={() => setF({ ...f, projetos: f.projetos.includes(p.id) ? f.projetos.filter((x) => x !== p.id) : [...f.projetos, p.id] })}
                />
                {p.nome}
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function PessoasScreen({ pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas.map((p) => ({ ...p, projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Pessoas">
        <Button variant="primario" icon={Plus} onClick={onNova}>Cadastrar pessoa</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, e-mail ou projeto" searchKeys={["nome", "email", "projetosNomes"]}
        filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
        emptyPrimeiro="Nenhuma pessoa cadastrada ainda." emptyActionLabel="Cadastrar pessoa" onEmptyAction={onNova}
        exportName="pessoas.csv" onToast={onToast} footerLabel="pessoas"
        columns={[
          { key: "nome", label: "Nome" },
          { key: "email", label: "E-mail" },
          { key: "perfil", label: "Perfil de acesso", render: (r) => <PerfilTag perfil={r.perfil} /> },
          { key: "projetosNomes", label: "Projetos", render: (r) => <span style={{ color: col.n600 }}>{r.projetosNomes}</span> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button>
                <button className="mdca-focus" onClick={() => onExcluir(r)} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}>
                  <Trash2 size={16} color={col.n400} />
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function EquipeScreen({ titulo, perfis, mostrarPerfil, botao, pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas
    .filter((p) => perfis.includes(p.perfil))
    .map((p) => ({ ...p, projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title={titulo}>
        <Button variant="primario" icon={Plus} onClick={onNova}>{botao}</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, e-mail ou projeto" searchKeys={["nome", "email", "projetosNomes"]}
        emptyPrimeiro={`Nenhum registro em ${titulo.toLowerCase()} ainda.`} emptyActionLabel={botao} onEmptyAction={onNova}
        exportName={`${titulo.toLowerCase()}.csv`} onToast={onToast} footerLabel={titulo.toLowerCase()}
        columns={[
          { key: "nome", label: "Nome" },
          { key: "email", label: "E-mail" },
          ...(mostrarPerfil ? [{ key: "perfil", label: "Área", render: (r) => <PerfilTag perfil={r.perfil} /> }] : []),
          { key: "projetosNomes", label: "Projetos", render: (r) => <span style={{ color: col.n600 }}>{r.projetosNomes}</span> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button>
                <button className="mdca-focus" aria-label={`Remover ${r.nome}`} onClick={() => onExcluir(r)} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}>
                  <Trash2 size={16} color={col.n400} />
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

export { NovaPessoaModal, PessoasScreen, EquipeScreen };
