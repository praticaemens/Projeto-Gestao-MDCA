import { useState } from "react";
import { col, type, sp, radius, shadow } from "../../design/tokens.js";
import { PROGRAMAS, TECNICOS } from "../../demo/psicologia.js";
import { usePopoverClose } from "../../components/usePopoverClose.js";
import { Button, PageHeader } from "../../components/ui.jsx";
import { ArrowLeft, Info, Calendar, ChevronDown, AlertCircle } from "lucide-react";

function FichaField({ label, children, width }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: width ? "0 0 auto" : 1, width, minWidth: 0 }}>
      <label style={{ ...type.rotulo, fontWeight: 500, fontSize: 12, letterSpacing: "0.04em", color: col.n600 }}>{label}</label>
      {children}
    </div>
  );
}

const fichaInput = (err) => ({
  width: "100%", borderRadius: radius.r2, border: `1px solid ${err ? col.danger : col.n100}`, background: col.n0,
  padding: "10px 12px", ...type.corpoCompacto, color: col.n900, fontFamily: "'IBM Plex Sans'",
});

function PillSelect({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = usePopoverClose(open, () => setOpen(false));
  return (
    <div ref={ref} style={{ position: "relative", alignSelf: "flex-start" }}>
      <button
        type="button" className="mdca-focus" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px 8px 14px", borderRadius: radius.pill, border: "none", background: col.n200, cursor: "pointer", ...type.corpoCompacto, fontWeight: 500, color: col.n900 }}
      >
        {value}
        <ChevronDown size={14} />
      </button>
      {open && (
        <ul role="listbox" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, zIndex: 20, minWidth: 230, margin: 0, padding: 4, listStyle: "none", background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r2, boxShadow: shadow.s2 }}>
          {options.map((o) => (
            <li key={o} role="option" aria-selected={o === value}>
              <button
                type="button" className="mdca-focus mdca-option" onClick={() => { onChange(o); setOpen(false); }}
                style={{ width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: radius.r1, border: "none", background: o === value ? col.g50 : "transparent", cursor: "pointer", ...type.corpoCompacto, color: col.n900 }}
              >
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FichaEvolucaoScreen({ projeto, onVoltarPainel, onVoltarProjeto, onSalvar }) {
  const dataHoje = new Date().toLocaleDateString("pt-BR");
  const [f, setF] = useState({ educando: "", data: dataHoje, registro: "", encaminhamento: "", programa: PROGRAMAS[0], tecnico: TECNICOS[0] });
  const [erro, setErro] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function salvar() {
    if (!f.educando.trim() || !f.registro.trim()) { setErro(true); return; }
    onSalvar({ id: Date.now(), projetoId: projeto.id, ...f, educando: f.educando.trim(), registro: f.registro.trim(), encaminhamento: f.encaminhamento.trim() });
  }

  const linkCrumb = { background: "none", border: "none", padding: 0, cursor: "pointer", ...type.legenda, color: col.n600 };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "100%", background: col.sec, padding: `${sp.s6}px ${sp.s7}px ${sp.s4}px`, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <nav aria-label="Trilha de navegação" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ArrowLeft size={16} color={col.n600} />
          <button className="mdca-focus" style={linkCrumb} onClick={onVoltarPainel}>Painel de Projetos</button>
          <span style={{ ...type.legenda, color: col.n600 }}>/</span>
          <button className="mdca-focus" style={linkCrumb} onClick={onVoltarProjeto}>{projeto.nome}</button>
          <span style={{ ...type.legenda, color: col.n600 }}>/</span>
          <span style={{ ...type.legenda, color: col.n600 }}>Nova Ficha de Evolução</span>
        </nav>
        <PageHeader title="Ficha de Evolução" subtitle="Registro diário de atendimento ao educando.">
          <Button variant="primario" onClick={salvar}>Salvar Registro</Button>
        </PageHeader>
      </div>

      <div style={{ width: "100%", maxWidth: 880, padding: `${sp.s4}px ${sp.s4}px ${sp.s8}px`, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px 10px 14px", borderRadius: radius.r2, background: col.n200 }}>
          <Info size={18} color={col.n600} style={{ flexShrink: 0 }} />
          <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12.5, color: col.n600 }}>
            Campos em formato de pílula cinza (com ⌄) puxam uma lista fixa de opções do banco de dados. Clique para ver as opções disponíveis.
          </span>
        </div>

        <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: "28px 32px 32px", display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FichaField label="Nome do educando">
              <input className="mdca-focus" style={fichaInput(erro && !f.educando.trim())} value={f.educando} onChange={set("educando")} placeholder="Ex.: Ana Clara Souza" />
            </FichaField>
            <FichaField label="Data" width={200}>
              <div style={{ position: "relative" }}>
                <Calendar size={16} color={col.n600} style={{ position: "absolute", left: 12, top: 11, pointerEvents: "none" }} />
                <input className="mdca-focus" style={{ ...fichaInput(false), paddingLeft: 36 }} value={f.data} onChange={set("data")} inputMode="numeric" placeholder="dd/mm/aaaa" />
              </div>
            </FichaField>
          </div>
          <FichaField label="Registro de atendimento">
            <textarea className="mdca-focus" rows={3} style={{ ...fichaInput(erro && !f.registro.trim()), resize: "vertical" }} value={f.registro} onChange={set("registro")} placeholder="Descreva o que foi observado e realizado durante o atendimento..." />
          </FichaField>
          <FichaField label="Encaminhamento">
            <textarea className="mdca-focus" rows={2} style={{ ...fichaInput(false), resize: "vertical" }} value={f.encaminhamento} onChange={set("encaminhamento")} placeholder="Ex.: encaminhado para psicóloga / assistente social..." />
          </FichaField>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FichaField label="Educando / Programa" width={240}>
              <PillSelect value={f.programa} options={PROGRAMAS} onChange={(v) => setF({ ...f, programa: v })} />
            </FichaField>
            <FichaField label="Técnico responsável pelo atendimento" width={280}>
              <PillSelect value={f.tecnico} options={TECNICOS} onChange={(v) => setF({ ...f, tecnico: v })} />
            </FichaField>
          </div>
          {erro && (
            <span role="alert" style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4 }}>
              <AlertCircle size={13} /> Preencha o nome do educando e o registro de atendimento.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
