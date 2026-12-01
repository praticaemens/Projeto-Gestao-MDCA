import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { isoDe } from "../../lib/datas.js";
import { Button, Field, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { PerfilTag } from "../../components/status.jsx";
import { Modal } from "../../components/Modal.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { NomeComFoto } from "../../components/Avatar.jsx";
import { ROTULO_PAPEL } from "../../api/pessoas.js";

// Senha inicial: a mesma política do backend (12 caracteres ou mais).
const TAMANHO_MINIMO_SENHA = 12;

function NovaPessoaModal({ projetos, pessoa, papeis, rotuloPapel, onCancel, onSave }) {
  const nova = !pessoa?.id;
  const [f, setF] = useState({ nome: "", email: "", nascimento: "", papel: papeis[0] || "", projetos: [], senha: "", ...pessoa });
  const [erro, setErro] = useState(false);
  const senhaCurta = nova && (f.senha || "").length < TAMANHO_MINIMO_SENHA;

  function submit() {
    if (!f.nome.trim() || !f.email.trim() || !f.papel || senhaCurta) { setErro(true); return; }
    onSave({ ...f, nome: f.nome.trim(), email: f.email.trim() });
  }

  return (
    <Modal title={nova ? "Cadastrar pessoa" : "Editar pessoa"} onCancel={onCancel} onConfirm={submit} confirmLabel={nova ? "Cadastrar pessoa" : "Salvar pessoa"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <Field label="E-mail" error={erro && !f.email.trim() ? "Informe o e-mail." : undefined}>
          <input className="mdca-focus" type="email" style={inputStyle(erro && !f.email.trim())} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="pessoa@mdca.org.br" />
        </Field>
        {nova && (
          <Field label="Senha inicial" error={erro && senhaCurta ? `A senha precisa ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres.` : undefined}>
            <input className="mdca-focus" type="password" autoComplete="new-password" aria-label="Senha inicial" style={inputStyle(erro && senhaCurta)} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
          </Field>
        )}
        <Field label="Data de nascimento" optional>
          <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(false)} value={f.nascimento || ""} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
        </Field>
        <Field label="Perfil de acesso" error={erro && !f.papel ? "Escolha o perfil." : undefined}>
          <select className="mdca-focus" style={inputStyle(erro && !f.papel)} value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value })}>
            {!f.papel && <option value="">Escolha o perfil</option>}
            {papeis.map((p) => <option key={p} value={p}>{rotuloPapel[p] || p}</option>)}
          </select>
        </Field>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
          <label style={{ ...type.destaque, color: col.n900 }}>Projetos relacionados <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span></label>
          <div style={{ border: `1px solid ${col.n200}`, borderRadius: radius.r2, padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {projetos.length === 0 && <span style={{ ...type.corpoCompacto, color: col.n500 }}>Nenhum projeto cadastrado.</span>}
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

function PessoasScreen({ pessoas, projetos, onNova, onEditar, onExcluir, onToast, onAbrir, fotoDe }) {
  // `projetosNomes` vem da main (coluna Projetos e busca por projeto). O
  // `qtdProjetos` que esta tela usava saiu junto com a coluna de contagem que
  // ele alimentava; a `EquipeScreen` logo abaixo continua com o dela.
  const rows = pessoas.map((p) => ({
    ...p,
    projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—",
  }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Pessoas">
        {onNova && <Button variant="primario" icon={Plus} onClick={onNova}>Cadastrar pessoa</Button>}
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onAbrir || onEditar || undefined}
        searchPlaceholder="Buscar por nome, e-mail, papel ou projeto" searchKeys={["nome", "email", "papeis", "projetosNomes"]}
        filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
        emptyPrimeiro="Nenhuma pessoa cadastrada ainda." emptyActionLabel={onNova ? "Cadastrar pessoa" : undefined} onEmptyAction={onNova}
        exportName="pessoas.csv" onToast={onToast} footerLabel="pessoas"
        columns={[
          { key: "nome", label: "Nome", render: (r) => <NomeComFoto nome={r.nome} foto={fotoDe?.("pessoa", r.id)} />, csv: (r) => r.nome },
          { key: "email", label: "E-mail" },
          { key: "perfil", label: "Perfil de acesso", render: (r) => <PerfilTag perfil={r.perfil} /> },
          { key: "papeis", label: "Papéis", render: (r) => (r.papeis || []).map((papel) => ROTULO_PAPEL[papel] || papel).join(", ") || "—" },
          { key: "projetosNomes", label: "Projetos", render: (r) => <span style={{ color: col.n600 }}>{r.projetosNomes}</span> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => onEditar && (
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

function EquipeScreen({ titulo, perfis, mostrarPerfil, botao, pessoas, projetos, onNova, onEditar, onExcluir, onToast, onAbrir, fotoDe }) {
  const rows = pessoas
    .filter((p) => perfis.includes(p.perfil))
    .map((p) => ({ ...p, qtdProjetos: (p.projetos || []).filter((id) => projetos.some((x) => x.id === id)).length }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title={titulo}>
        {onNova && <Button variant="primario" icon={Plus} onClick={onNova}>{botao}</Button>}
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onAbrir || onEditar || undefined}
        searchPlaceholder="Buscar por nome ou e-mail" searchKeys={["nome", "email"]}
        emptyPrimeiro={`Nenhum registro em ${titulo.toLowerCase()} ainda.`} emptyActionLabel={onNova ? botao : undefined} onEmptyAction={onNova}
        exportName={`${titulo.toLowerCase()}.csv`} onToast={onToast} footerLabel={titulo.toLowerCase()}
        columns={[
          { key: "nome", label: "Nome", render: (r) => <NomeComFoto nome={r.nome} foto={fotoDe?.("pessoa", r.id)} />, csv: (r) => r.nome },
          { key: "email", label: "E-mail" },
          ...(mostrarPerfil ? [{ key: "perfil", label: "Área", render: (r) => <PerfilTag perfil={r.perfil} /> }] : []),
          { key: "qtdProjetos", label: "Projetos", align: "right", mono: true },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => onEditar && (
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
