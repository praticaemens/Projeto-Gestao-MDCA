import { useState, useEffect, useMemo, useRef, createContext, useContext } from "react";
import {
  Home, Receipt, FileText, FolderKanban, ClipboardList, Users, ShieldCheck,
  Search, Bell, ChevronRight, ChevronUp, ChevronDown, X, Trash2, Filter, Download,
  Plus, Lock, ArrowUpRight, ArrowDownRight, PanelLeftClose, PanelLeftOpen,
  CheckCircle2, AlertCircle, Undo2, LogOut, User, Settings, KeyRound, HeartHandshake,
  Rows3, Rows2,
} from "lucide-react";

const DensityContext = createContext({ density: "padrao" });

/* =================================================================
   TOKENS — documento "Identidade visual e sistema de design" MDCA 1.0
==================================================================*/
const col = {
  g50: "#EAF5EC", g100: "#CDE8D3", g200: "#A3D5AE", g300: "#6FBC81",
  g400: "#45A65D", g500: "#2E7D32", g600: "#256B2A", g700: "#1C5220",
  g800: "#123816", g900: "#0A2210",
  n0: "#FFFFFF", n25: "#FAFAF9", n50: "#F4F5F4", n100: "#E8EAE9",
  n200: "#D5D8D6", n300: "#B4B9B6", n400: "#8A918D", n500: "#6A716D",
  n600: "#4F5551", n700: "#3A3F3C", n800: "#232725", n900: "#141715",
  danger: "#C0271B", dangerBg: "#FDF0EF", dangerBorder: "#F7DBD8",
  warning: "#B25E00", warningBg: "#FDF3D0", warningBorder: "#F0E0A8",
  info: "#1257A5", infoBg: "#E8F1FC", infoBorder: "#CFE1F5",
  success: "#256B2A", successBg: "#EAF5EC", successBorder: "#CDE8D3",
};

const type = {
  display: { fontFamily: "'Instrument Sans'", fontSize: 36, lineHeight: "40px", letterSpacing: "-0.025em", fontWeight: 600 },
  t1: { fontFamily: "'Instrument Sans'", fontSize: 28, lineHeight: "34px", letterSpacing: "-0.02em", fontWeight: 600 },
  t2: { fontFamily: "'Instrument Sans'", fontSize: 22, lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: 600 },
  t3: { fontFamily: "'IBM Plex Sans'", fontSize: 18, lineHeight: "24px", fontWeight: 600 },
  destaque: { fontFamily: "'IBM Plex Sans'", fontSize: 16, lineHeight: "22px", fontWeight: 500 },
  corpo: { fontFamily: "'IBM Plex Sans'", fontSize: 15, lineHeight: "22px", fontWeight: 400 },
  corpoCompacto: { fontFamily: "'IBM Plex Sans'", fontSize: 14, lineHeight: "20px", fontWeight: 400 },
  legenda: { fontFamily: "'IBM Plex Sans'", fontSize: 13, lineHeight: "18px", fontWeight: 400 },
  rotulo: { fontFamily: "'IBM Plex Sans'", fontSize: 11, lineHeight: "14px", letterSpacing: "0.06em", fontWeight: 600, textTransform: "uppercase" },
  numerico: { fontFamily: "'IBM Plex Mono'", fontSize: 14, lineHeight: "20px", fontWeight: 500, fontVariantNumeric: "tabular-nums" },
};

const sp = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s7: 48, s8: 64 };
const radius = { r1: 4, r2: 8, r3: 12, pill: 999 };
const shadow = {
  s1: "0 1px 2px rgba(20,23,21,.06)",
  s2: "0 4px 12px rgba(20,23,21,.10)",
  s3: "0 16px 40px rgba(20,23,21,.16)",
};

const fmtBRL = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hoje = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function exportCSV(rows, columns, filename) {
  const head = columns.map((c) => c.label).join(";");
  const body = rows.map((r) => columns.map((c) => `"${String(c.csv ? c.csv(r) : r[c.key] ?? "").replace(/"/g, '""')}"`).join(";"));
  const blob = new Blob(["\uFEFF" + [head, ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* =================================================================
   DADOS INICIAIS
==================================================================*/
const PERFIS = {
  financeiro: { label: "Financeiro", cor: col.g600 },
  administrativo: { label: "Administrativo", cor: col.info },
  psicologo: { label: "Psicólogo", cor: col.warning },
};

const CONTAS_INICIAIS = [
  { id: 1, nome: "Camila Moraes", email: "financeiro@mdca.org.br", senha: "mdca", acessos: ["financeiro"], perfil: "financeiro", projetos: [1, 2] },
  { id: 2, nome: "Rui Albuquerque", email: "adm@mdca.org.br", senha: "mdca", acessos: ["administrativo"], perfil: "administrativo", superior: true, projetos: [1, 2, 3] },
  { id: 3, nome: "Marina Prado", email: "psicologia@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [1, 3] },
  { id: 4, nome: "Tiago Nunes", email: "tiago@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [2] },
];

const PROJETOS_INICIAIS = [
  { id: 1, nome: "Reforço escolar — Mathias Velho", coordenador: "Camila Moraes", status: "Em andamento", inicio: "02/02" },
  { id: 2, nome: "Oficina de música — Guajuviras", coordenador: "Rui Albuquerque", status: "Em andamento", inicio: "15/03" },
  { id: 3, nome: "Acolhimento psicossocial", coordenador: "Marina Prado", status: "Em andamento", inicio: "08/04" },
];

const LANCAMENTOS_INICIAIS = [
  { id: 1, data: "03/07", descricao: "Kit escolar — 120 unidades", rubrica: "Material didático", status: "Pago", valor: -4320, projetoId: 1 },
  { id: 2, data: "08/07", descricao: "Doação recorrente — Instituto Aurora", rubrica: "Doação PJ", status: "Recebido", valor: 12000, projetoId: 1 },
  { id: 3, data: "15/07", descricao: "Transporte — visita de campo", rubrica: "Logística", status: "Aguardando NF", valor: -860, projetoId: 3 },
  { id: 4, data: "22/07", descricao: "Reembolso — oficina de música", rubrica: "Atividades", status: "Vencido", valor: -1175.4, projetoId: 2 },
  { id: 5, data: "25/07", descricao: "Doação — campanha de inverno", rubrica: "Doação PF", status: "Recebido", valor: 3200, projetoId: 2 },
  { id: 6, data: "27/07", descricao: "Manutenção — sede administrativa", rubrica: "Manutenção", status: "Pago", valor: -980, projetoId: 2 },
  { id: 7, data: "29/07", descricao: "Kit de higiene — 80 unidades", rubrica: "Material didático", status: "Aguardando NF", valor: -1540, projetoId: 3 },
  { id: 8, data: "31/07", descricao: "Consultoria contábil", rubrica: "Serviços", status: "Pago", valor: -2100, projetoId: 1 },
];

const ATENDIMENTOS_INICIAIS = [
  { id: 1, data: "10/07", crianca: "Ana L. S.", psicologo: "Marina Prado", projetoId: 3, tipo: "Individual", status: "Concluído" },
  { id: 2, data: "17/07", crianca: "Bruno M. R.", psicologo: "Marina Prado", projetoId: 1, tipo: "Familiar", status: "Concluído" },
  { id: 3, data: "05/08", crianca: "Carla T. P.", psicologo: "Tiago Nunes", projetoId: 2, tipo: "Individual", status: "Agendado" },
];

const STATUS_META = {
  "Pago": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recebido": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Aguardando NF": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Vencido": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
  "Em andamento": { bg: col.g50, text: col.g700, border: col.g100 },
  "Encerrado": { bg: col.n50, text: col.n600, border: col.n200 },
  "Concluído": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Agendado": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Pendente": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Aprovado": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recusado": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
};
const STATUS_LANCAMENTO = ["Pago", "Recebido", "Aguardando NF", "Vencido"];
const RUBRICAS = ["Material didático", "Doação PJ", "Doação PF", "Logística", "Atividades", "Manutenção", "Serviços"];

const NAV = {
  financeiro: {
    label: "Financeiro", icon: Receipt,
    items: [
      { key: "painel", label: "Painel", icon: Home },
      { key: "lancamentos", label: "Lançamentos", icon: Receipt },
      { key: "projetos", label: "Projetos", icon: FolderKanban },
      { key: "prestacao", label: "Prestação de contas", icon: FileText },
    ],
  },
  administrativo: {
    label: "Administrativo", icon: ShieldCheck,
    items: [
      { key: "painel", label: "Painel", icon: Home },
      { key: "pessoas", label: "Pessoas e acessos", icon: Users },
      { key: "solicitacoes", label: "Solicitações de acesso", icon: KeyRound },
      { key: "projetos", label: "Projetos", icon: FolderKanban },
    ],
  },
  psicologia: {
    label: "Psicologia", icon: HeartHandshake,
    items: [
      { key: "atendimentos", label: "Atendimentos", icon: ClipboardList },
      { key: "meusprojetos", label: "Meus projetos", icon: FolderKanban },
      { key: "acesso", label: "Solicitar acesso", icon: KeyRound },
    ],
  },
};

/* =================================================================
   HOOKS E PRIMITIVOS
==================================================================*/
function usePopoverClose(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);
  return ref;
}

function Logo({ variant = "full" }) {
  const mono = (
    <div style={{ width: 32, height: 32, borderRadius: radius.r2, background: col.g500, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ ...type.t3, color: col.n0, fontFamily: "'Instrument Sans'" }}>M</span>
    </div>
  );
  if (variant === "mono") return mono;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: sp.s3 }}>
      {mono}
      <div style={{ lineHeight: 1.1 }}>
        <div style={{ ...type.t3, color: col.n900 }}>MDCA</div>
        <div style={{ ...type.legenda, color: col.n500 }}>Plataforma de gestão</div>
      </div>
    </div>
  );
}

function Tag({ label, tone }) {
  const m = STATUS_META[label] || tone || { bg: col.n50, text: col.n600, border: col.n200 };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", height: 20, padding: "0 10px", borderRadius: radius.pill, background: m.bg, color: m.text, border: `1px solid ${m.border}`, ...type.legenda, fontWeight: 500, whiteSpace: "nowrap" }}>
      {label}
    </span>
  );
}

function PerfilTag({ perfil }) {
  const map = {
    financeiro: { bg: col.g50, text: col.g700, border: col.g100 },
    administrativo: { bg: col.infoBg, text: col.info, border: col.infoBorder },
    psicologo: { bg: col.warningBg, text: col.warning, border: col.warningBorder },
    psicologia: { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  };
  return <Tag label={PERFIS[perfil]?.label || perfil} tone={map[perfil]} />;
}

function Button({ variant = "primario", icon: Icon, children, onClick, disabled, type = "button", full, small }) {
  const variants = {
    primario: { background: col.g600, color: col.n0 },
    secundario: { background: col.n50, color: col.n900, border: `1px solid ${col.n200}` },
    terciario: { background: col.g50, color: col.g700 },
    destrutivo: { background: col.dangerBg, color: col.danger, border: `1px solid ${col.dangerBorder}` },
  };
  return (
    <button
      type={type} disabled={disabled} onClick={onClick} className="mdca-focus"
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: sp.s2,
        height: small ? 32 : 40, padding: small ? "0 12px" : "0 16px", borderRadius: radius.r2,
        border: "1px solid transparent", cursor: disabled ? "not-allowed" : "pointer",
        ...(small ? type.corpoCompacto : type.destaque), fontWeight: 500,
        width: full ? "100%" : undefined, opacity: disabled ? 0.5 : 1, whiteSpace: "nowrap",
        transition: "filter 140ms cubic-bezier(.4,0,.2,1)", ...variants[variant],
      }}
      onMouseDown={(e) => { if (!disabled) e.currentTarget.style.filter = "brightness(0.94)"; }}
      onMouseUp={(e) => { e.currentTarget.style.filter = "none"; }}
      onMouseLeave={(e) => { e.currentTarget.style.filter = "none"; }}
    >
      {Icon && <Icon size={small ? 14 : 16} />}
      {children}
    </button>
  );
}

function Field({ label, optional, error, children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s1, flex: 1, minWidth: 0 }}>
      <label style={{ ...type.destaque, color: col.n900 }}>
        {label} {optional && <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span>}
      </label>
      {children}
      {error && (
        <span style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4 }}>
          <AlertCircle size={13} /> {error}
        </span>
      )}
    </div>
  );
}

const inputStyle = (err) => ({
  height: 40, borderRadius: radius.r2, border: `1px solid ${err ? col.danger : col.n200}`,
  padding: "0 12px", ...type.corpo, color: col.n900, background: col.n0, outline: "none", width: "100%",
});

function PageHeader({ title, subtitle, children }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
      <div>
        <h1 style={{ ...type.t1, color: col.n900, margin: 0 }}>{title}</h1>
        {subtitle && <p style={{ ...type.corpoCompacto, color: col.n500, margin: "4px 0 0" }}>{subtitle}</p>}
      </div>
      <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap" }}>{children}</div>
    </div>
  );
}

function Card({ children, padding = 0 }) {
  return (
    <div style={{ background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s1, overflow: "hidden", padding }}>
      {children}
    </div>
  );
}

function EmptyState({ title, action, onAction, tone = "primeiro" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 440 }}>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{title}</p>
      {action && (
        <Button variant={tone === "filtro" ? "secundario" : "primario"} icon={tone === "filtro" ? Filter : Plus} onClick={onAction}>{action}</Button>
      )}
    </div>
  );
}

function RestrictedState({ texto, onRequestAccess, requested }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 480 }}>
      <div style={{ width: 40, height: 40, borderRadius: radius.r2, background: col.n50, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Lock size={18} color={col.n500} />
      </div>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{texto}</p>
      {onRequestAccess && (
        <Button variant="secundario" onClick={onRequestAccess} disabled={requested}>
          {requested ? "Solicitação enviada" : "Solicitar acesso"}
        </Button>
      )}
    </div>
  );
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, background: col.dangerBg, border: `1px solid ${col.dangerBorder}`, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
        <AlertCircle size={16} color={col.danger} />
        <span style={{ ...type.corpoCompacto, color: col.n900 }}>{message}</span>
      </div>
      <button className="mdca-focus" onClick={onRetry} style={{ ...type.destaque, color: col.danger, background: "none", border: "none", cursor: "pointer" }}>Tentar novamente</button>
    </div>
  );
}

function Toast({ toast, onUndo }) {
  if (!toast) return null;
  return (
    <div className="mdca-toast-in" style={{ position: "fixed", right: 24, bottom: 24, background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 95 }}>
      <CheckCircle2 size={16} color={col.g300} />
      <span style={{ ...type.corpoCompacto }}>{toast.message}</span>
      {toast.undo && (
        <button className="mdca-focus" onClick={onUndo} style={{ background: "none", border: "none", color: col.g300, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, ...type.destaque }}>
          <Undo2 size={14} /> Desfazer
        </button>
      )}
    </div>
  );
}

function Modal({ title, message, confirmLabel = "Confirmar", variant = "destrutivo", onCancel, onConfirm, children, width = 460 }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(20,23,21,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: sp.s4 }} onClick={onCancel}>
      <div className="mdca-modal-in" onClick={(e) => e.stopPropagation()} style={{ background: col.n0, borderRadius: radius.r3, boxShadow: shadow.s3, width, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>{title}</h3>
          <button className="mdca-focus" onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}><X size={18} color={col.n500} /></button>
        </div>
        {message && <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{message}</p>}
        {children}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: sp.s3, marginTop: sp.s2 }}>
          <Button variant="secundario" onClick={onCancel}>Cancelar</Button>
          <Button variant={variant} icon={variant === "destrutivo" ? Trash2 : undefined} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

/* =================================================================
   TABELA DE DADOS — ordenação por qualquer coluna + busca + filtro
==================================================================*/
function FilterPopover({ opcoes, selecionados, onToggle, onLimpar, titulo }) {
  return (
    <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 40, padding: sp.s3 }}>
      <div style={{ ...type.rotulo, color: col.n500, padding: "4px 8px" }}>{titulo}</div>
      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {opcoes.map((o) => (
          <label key={o} style={{ display: "flex", alignItems: "center", gap: sp.s2, padding: "6px 8px", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
            <input type="checkbox" checked={selecionados.includes(o)} onChange={() => onToggle(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {selecionados.length > 0 && (
        <button className="mdca-focus" onClick={onLimpar} style={{ width: "100%", background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.legenda, fontWeight: 500, textAlign: "left", padding: "6px 8px" }}>Limpar filtro</button>
      )}
    </div>
  );
}

function DataTable({
  columns, rows, getId = (r) => r.id, onRowClick, selectable, loading,
  searchPlaceholder = "Buscar", searchKeys, filtro, emptyPrimeiro, onEmptyAction, emptyActionLabel,
  toolbarExtra, exportName, onToast, footerLabel = "registros",
}) {
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState([]);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const [filtroValores, setFiltroValores] = useState([]);
  const filtroRef = usePopoverClose(filtroAberto, () => setFiltroAberto(false));
  const { density } = useContext(DensityContext);
  const cellPad = density === "compacta" ? "6px 12px" : "10px 12px";

  const filtradas = useMemo(() => {
    let out = rows;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      out = out.filter((r) => (searchKeys || columns.map((c) => c.key)).some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
    }
    if (filtro && filtroValores.length) out = out.filter((r) => filtroValores.includes(filtro.valor(r)));
    if (sort.key) {
      const cdef = columns.find((c) => c.key === sort.key);
      out = [...out].sort((a, b) => {
        const va = cdef.sortValue ? cdef.sortValue(a) : a[sort.key];
        const vb = cdef.sortValue ? cdef.sortValue(b) : b[sort.key];
        if (typeof va === "number" && typeof vb === "number") return sort.dir === "asc" ? va - vb : vb - va;
        return sort.dir === "asc"
          ? String(va).localeCompare(String(vb), "pt-BR")
          : String(vb).localeCompare(String(va), "pt-BR");
      });
    }
    return out;
  }, [rows, busca, sort, filtroValores, columns, filtro, searchKeys]);

  const temFiltro = busca || filtroValores.length > 0;

  function ordenar(key) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  function toggleSel(id) {
    setSelecionados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s3 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, flexWrap: "wrap" }}>
        <div style={{ position: "relative", width: 280, maxWidth: "100%" }}>
          <Search size={15} color={col.n400} style={{ position: "absolute", left: 10, top: 10 }} />
          <input className="mdca-focus" placeholder={searchPlaceholder} value={busca} onChange={(e) => setBusca(e.target.value)} style={{ ...inputStyle(false), paddingLeft: 32, height: 36 }} />
        </div>
        <div style={{ display: "flex", gap: sp.s3, alignItems: "center", flexWrap: "wrap" }}>
          {filtro && (
            <div ref={filtroRef} style={{ position: "relative" }}>
              <Button variant={filtroValores.length ? "terciario" : "secundario"} icon={Filter} onClick={() => setFiltroAberto((o) => !o)}>
                {filtro.label}{filtroValores.length ? ` (${filtroValores.length})` : ""}
              </Button>
              {filtroAberto && (
                <FilterPopover
                  titulo={filtro.label}
                  opcoes={filtro.opcoes}
                  selecionados={filtroValores}
                  onToggle={(o) => setFiltroValores((f) => (f.includes(o) ? f.filter((x) => x !== o) : [...f, o]))}
                  onLimpar={() => { setFiltroValores([]); setFiltroAberto(false); }}
                />
              )}
            </div>
          )}
          {exportName && (
            <Button variant="secundario" icon={Download} onClick={() => { exportCSV(filtradas, columns.filter((c) => !c.acao), exportName); onToast && onToast("Exportação iniciada."); }}>Exportar</Button>
          )}
          {toolbarExtra}
        </div>
      </div>

      <Card>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                {selectable && <th style={{ width: 40, padding: "10px 12px" }}>
                  <input type="checkbox" checked={filtradas.length > 0 && selecionados.length === filtradas.length} onChange={() => setSelecionados(selecionados.length === filtradas.length ? [] : filtradas.map(getId))} />
                </th>}
                {columns.map((c) => (
                  <th key={c.key} style={{ textAlign: c.align || "left", padding: "10px 12px" }}>
                    {c.sortable === false ? (
                      <span style={{ ...type.rotulo, color: col.n500 }}>{c.label}</span>
                    ) : (
                      <button
                        className="mdca-focus" onClick={() => ordenar(c.key)}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 4, ...type.rotulo, color: sort.key === c.key ? col.g700 : col.n500 }}
                      >
                        {c.label}
                        {sort.key === c.key ? (sort.dir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : <ChevronDown size={13} color={col.n300} />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, r) => (
                    <tr key={r} style={{ borderBottom: `1px solid ${col.n100}` }}>
                      {Array.from({ length: columns.length + (selectable ? 1 : 0) }).map((__, i) => (
                        <td key={i} style={{ padding: "10px 12px" }}>
                          <div className="mdca-skeleton" style={{ height: 14, borderRadius: 4, width: "80%" }} />
                        </td>
                      ))}
                    </tr>
                  ))
                : filtradas.map((r, i) => {
                    const id = getId(r);
                    const sel = selecionados.includes(id);
                    const bg = sel ? col.g50 : i % 2 === 1 ? col.n25 : col.n0;
                    return (
                      <tr
                        key={id}
                        onClick={onRowClick ? () => onRowClick(r) : undefined}
                        style={{ borderBottom: `1px solid ${col.n100}`, background: bg, cursor: onRowClick ? "pointer" : "default" }}
                        onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = col.n50; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = bg; }}
                      >
                        {selectable && (
                          <td style={{ padding: cellPad }} onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={sel} onChange={() => toggleSel(id)} />
                          </td>
                        )}
                        {columns.map((c) => (
                          <td key={c.key} style={{ padding: cellPad, textAlign: c.align || "left", ...(c.mono ? type.numerico : type.corpoCompacto), color: col.n900 }}
                            onClick={c.acao ? (e) => e.stopPropagation() : undefined}>
                            {c.render ? c.render(r) : r[c.key]}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
          </table>

          {!loading && filtradas.length === 0 && (
            temFiltro ? (
              <EmptyState tone="filtro" title="Nada corresponde a estes filtros." action="Limpar filtros" onAction={() => { setBusca(""); setFiltroValores([]); }} />
            ) : (
              <EmptyState title={emptyPrimeiro || "Nada por aqui ainda."} action={emptyActionLabel} onAction={onEmptyAction} />
            )
          )}
        </div>

        {!loading && filtradas.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${sp.s3}px ${sp.s5}px`, borderTop: `1px solid ${col.n100}` }}>
            <span style={{ ...type.legenda, color: col.n500 }}>1–{filtradas.length} de {rows.length} {footerLabel}</span>
            {sort.key && <span style={{ ...type.legenda, color: col.n400 }}>Ordenado por {columns.find((c) => c.key === sort.key)?.label.toLowerCase()} ({sort.dir === "asc" ? "crescente" : "decrescente"})</span>}
          </div>
        )}
      </Card>

      {selectable && selecionados.length > 0 && (
        <div className="mdca-panel-in" style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s5}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 60 }}>
          <span style={{ ...type.corpoCompacto }}>{selecionados.length} selecionado{selecionados.length > 1 ? "s" : ""}</span>
          <Button small variant="secundario" icon={Download} onClick={() => { exportCSV(rows.filter((r) => selecionados.includes(getId(r))), columns.filter((c) => !c.acao), exportName || "selecao.csv"); onToast && onToast("Exportação iniciada."); }}>Exportar</Button>
          <Button small variant="secundario" onClick={() => setSelecionados([])}>Limpar seleção</Button>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   MODAIS DE CRIAÇÃO
==================================================================*/
function NovoLancamentoModal({ projetos, onCancel, onCreate }) {
  const [f, setF] = useState({ descricao: "", tipo: "saida", valor: "", rubrica: RUBRICAS[0], status: "Pago", projetoId: "" });
  const [erro, setErro] = useState(false);
  const valorNum = Number(String(f.valor).replace(",", "."));

  function submit() {
    if (!f.descricao.trim() || !valorNum || !f.projetoId) { setErro(true); return; }
    onCreate({
      id: Date.now(), data: hoje(), descricao: f.descricao.trim(), rubrica: f.rubrica,
      status: f.status, valor: f.tipo === "saida" ? -Math.abs(valorNum) : Math.abs(valorNum),
      projetoId: Number(f.projetoId),
    });
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal title="Novo lançamento" onCancel={onCancel} onConfirm={submit} confirmLabel="Registrar lançamento" variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Projeto" error={erro && !f.projetoId ? "Todo lançamento precisa estar vinculado a um projeto." : undefined}>
          <select className="mdca-focus" style={inputStyle(erro && !f.projetoId)} value={f.projetoId} onChange={set("projetoId")}>
            <option value="">Selecione o projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <Field label="Descrição" error={erro && !f.descricao.trim() ? "Informe uma descrição." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.descricao.trim())} value={f.descricao} onChange={set("descricao")} placeholder="Ex.: Compra de material" />
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Tipo">
            <select className="mdca-focus" style={inputStyle(false)} value={f.tipo} onChange={set("tipo")}>
              <option value="saida">Gasto</option>
              <option value="entrada">Ganho</option>
            </select>
          </Field>
          <Field label="Valor (R$)" error={erro && !valorNum ? "Informe um valor." : undefined}>
            <input className="mdca-focus" style={{ ...inputStyle(erro && !valorNum), ...type.numerico }} value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/[^0-9,]/g, "") })} placeholder="0,00" />
          </Field>
        </div>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Rubrica">
            <select className="mdca-focus" style={inputStyle(false)} value={f.rubrica} onChange={set("rubrica")}>
              {RUBRICAS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="mdca-focus" style={inputStyle(false)} value={f.status} onChange={set("status")}>
              {STATUS_LANCAMENTO.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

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
    <Modal title={pessoa ? "Editar pessoa" : "Cadastrar pessoa"} onCancel={onCancel} onConfirm={submit} confirmLabel={pessoa ? "Salvar pessoa" : "Cadastrar pessoa"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <Field label="E-mail" error={erro && !f.email.trim() ? "Informe o e-mail." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.email.trim())} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="pessoa@mdca.org.br" />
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

function NovoProjetoModal({ onCancel, onCreate }) {
  const [nome, setNome] = useState("");
  const [coordenador, setCoordenador] = useState("");
  const [erro, setErro] = useState(false);
  return (
    <Modal title="Novo projeto" onCancel={onCancel} onConfirm={() => { if (!nome.trim()) { setErro(true); return; } onCreate({ id: Date.now(), nome: nome.trim(), coordenador: coordenador.trim() || "A definir", status: "Em andamento", inicio: hoje() }); }} confirmLabel="Criar projeto" variant="primario">
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" autoFocus style={inputStyle(erro && !nome.trim())} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Coordenação" optional>
          <input className="mdca-focus" style={inputStyle(false)} value={coordenador} onChange={(e) => setCoordenador(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function NovoAtendimentoModal({ projetos, usuario, onCancel, onCreate }) {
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

/* =================================================================
   PAINEL LATERAL — detalhe do lançamento
==================================================================*/
function SidePanelLancamento({ record, projetos, podeEditar, onClose, onSave, onRequestDelete }) {
  const [f, setF] = useState({ ...record, valorTexto: String(Math.abs(record.valor)).replace(".", ",") });
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);

  function salvar() {
    if (attempt === 0) { setAttempt(1); setError(true); return; }
    setError(false);
    const n = Number(String(f.valorTexto).replace(",", "."));
    onSave({ ...record, descricao: f.descricao, rubrica: f.rubrica, status: f.status, projetoId: Number(f.projetoId), valor: record.valor < 0 ? -Math.abs(n) : Math.abs(n) });
  }

  return (
    <div className="mdca-panel-in" style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 440, maxWidth: "94vw", background: col.n0, boxShadow: shadow.s3, zIndex: 70, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>Lançamento</h3>
        <button className="mdca-focus" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}><X size={18} color={col.n500} /></button>
      </div>

      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4, overflowY: "auto" }}>
        {error && <ErrorBanner message="Não foi possível salvar. Seus dados continuam aqui." onRetry={salvar} />}
        <Field label="Data">
          <input disabled style={{ ...inputStyle(false), background: col.n50, color: col.n500 }} value={record.data} readOnly />
        </Field>
        <Field label="Projeto">
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <Field label="Descrição">
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </Field>
        <Field label="Rubrica">
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.rubrica} onChange={(e) => setF({ ...f, rubrica: e.target.value })}>
            {RUBRICAS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {STATUS_LANCAMENTO.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Valor (R$)">
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), ...type.numerico, textAlign: "right", background: podeEditar ? col.n0 : col.n50 }} value={f.valorTexto} onChange={(e) => setF({ ...f, valorTexto: e.target.value.replace(/[^0-9,]/g, "") })} />
        </Field>
      </div>

      {podeEditar && (
        <div style={{ padding: sp.s5, borderTop: `1px solid ${col.n100}`, display: "flex", justifyContent: "space-between", gap: sp.s3 }}>
          <Button variant="destrutivo" icon={Trash2} onClick={() => onRequestDelete(record)}>Excluir</Button>
          <Button variant="primario" onClick={salvar}>Salvar alteração</Button>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   LOGIN
==================================================================*/
function LoginScreen({ contas, onLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(null);

  function entrar(e) {
    e.preventDefault();
    const conta = contas.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
    if (!conta) { setErro("Não encontramos uma conta com este e-mail."); return; }
    if (conta.senha !== senha) { setErro("Senha incorreta. Confira e tente novamente."); return; }
    setErro(null);
    onLogin(conta);
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: col.n50, padding: sp.s5 }}>
      <div style={{ width: 380, maxWidth: "100%", display: "flex", flexDirection: "column", gap: sp.s5, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: sp.s3 }}>
          <div style={{ width: 56, height: 56, borderRadius: radius.r3, background: col.g500, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ ...type.t1, color: col.n0, fontFamily: "'Instrument Sans'" }}>M</span>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ ...type.t2, color: col.n900 }}>MDCA</div>
            <div style={{ ...type.corpoCompacto, color: col.n500 }}>Cada portal exige a conta correspondente</div>
          </div>
        </div>

        <div style={{ width: "100%", background: col.n0, padding: sp.s5, borderRadius: radius.r3, boxShadow: shadow.s1, border: `1px solid ${col.n100}` }}>
          {mode === "login" && (
            <form onSubmit={entrar} style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erro && <ErrorBanner message={erro} onRetry={() => setErro(null)} />}
              <Field label="E-mail">
                <input className="mdca-focus" style={inputStyle(!!erro)} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@mdca.org.br" />
              </Field>
              <Field label="Senha">
                <input className="mdca-focus" type="password" style={inputStyle(!!erro)} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="••••••••" />
              </Field>
              <Button variant="primario" type="submit" full>Entrar</Button>
              <button type="button" onClick={() => setMode("recover")} style={{ background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.corpoCompacto, alignSelf: "center" }}>Esqueci minha senha</button>
            </form>
          )}
          {mode === "recover" && (
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Informe seu e-mail para receber o link de redefinição.</p>
              <Field label="E-mail">
                <input className="mdca-focus" style={inputStyle(false)} value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Button variant="primario" full onClick={() => setMode("sent")}>Enviar link de recuperação</Button>
              <button type="button" onClick={() => setMode("login")} style={{ background: "none", border: "none", color: col.n600, cursor: "pointer", ...type.corpoCompacto, alignSelf: "center" }}>Voltar para o login</button>
            </div>
          )}
          {mode === "sent" && (
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4, alignItems: "center", textAlign: "center" }}>
              <CheckCircle2 size={28} color={col.g600} />
              <p style={{ ...type.corpo, color: col.n700, margin: 0 }}>Se o e-mail estiver cadastrado, o link chega em instantes.</p>
              <Button variant="secundario" full onClick={() => setMode("login")}>Voltar para o login</Button>
            </div>
          )}
        </div>

        <div style={{ width: "100%", background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4 }}>
          <div style={{ ...type.rotulo, color: col.n500, marginBottom: sp.s3 }}>Contas para teste · senha mdca</div>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {contas.slice(0, 3).map((c) => (
              <button
                key={c.id} className="mdca-focus"
                onClick={() => { setEmail(c.email); setSenha("mdca"); setErro(null); setMode("login"); }}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, padding: "8px 10px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n25, cursor: "pointer", textAlign: "left" }}
              >
                <span style={{ ...type.corpoCompacto, color: col.n700 }}>{c.email}</span>
                <PerfilTag perfil={c.perfil} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =================================================================
   TELAS — FINANCEIRO
==================================================================*/
function IndicatorCard({ label, value, delta, positive }) {
  return (
    <div style={{ background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4, display: "flex", flexDirection: "column", gap: sp.s2, boxShadow: shadow.s1 }}>
      <span style={{ ...type.rotulo, color: col.n500 }}>{label}</span>
      <span style={{ ...type.display, fontSize: 26, lineHeight: "32px", color: col.n900 }}>{value}</span>
      {delta && (
        <span style={{ display: "flex", alignItems: "center", gap: 4, ...type.legenda, color: positive ? col.success : col.danger }}>
          {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} {delta}
        </span>
      )}
    </div>
  );
}

function PainelFinanceiro({ lancamentos, projetos, onVerLancamentos, onAbrirProjeto }) {
  const saldo = lancamentos.reduce((s, l) => s + l.valor, 0);
  const entradas = lancamentos.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidas = lancamentos.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0);
  const pendentes = lancamentos.filter((l) => ["Aguardando NF", "Vencido"].includes(l.status));
  const max = Math.max(...projetos.map((p) => Math.abs(lancamentos.filter((l) => l.projetoId === p.id).reduce((s, l) => s + l.valor, 0))), 1);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s6, maxWidth: 1100 }}>
      <PageHeader title="Painel" subtitle="Financeiro · Julho 2026">
        <Button variant="secundario" onClick={onVerLancamentos}>Ver lançamentos</Button>
      </PageHeader>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Saldo do período" value={fmtBRL(saldo)} delta="8,2% vs. junho" positive={saldo >= 0} />
        <IndicatorCard label="Entradas" value={fmtBRL(entradas)} delta="12,4% vs. junho" positive />
        <IndicatorCard label="Saídas" value={fmtBRL(Math.abs(saidas))} delta="3,1% vs. junho" positive={false} />
        <IndicatorCard label="Pendências" value={String(pendentes.length)} delta={`${fmtBRL(pendentes.reduce((s, l) => s + Math.abs(l.valor), 0))} em aberto`} positive={false} />
      </div>

      <Card padding={sp.s5}>
        <h3 style={{ ...type.t3, color: col.n900, margin: "0 0 4px" }}>Saldo por projeto</h3>
        <p style={{ ...type.legenda, color: col.n500, margin: "0 0 20px" }}>Julho de 2026 · valores em reais</p>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          {projetos.map((p) => {
            const saldoP = lancamentos.filter((l) => l.projetoId === p.id).reduce((s, l) => s + l.valor, 0);
            return (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: sp.s4 }}>
                <button className="mdca-focus" onClick={() => onAbrirProjeto(p)} style={{ width: 220, textAlign: "left", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.g700 }}>{p.nome}</button>
                <div style={{ flex: 1, height: 16, background: col.n50, borderRadius: radius.r1, overflow: "hidden" }}>
                  <div style={{ width: `${(Math.abs(saldoP) / max) * 100}%`, height: "100%", background: saldoP >= 0 ? col.g500 : col.n300 }} />
                </div>
                <span style={{ ...type.numerico, color: saldoP < 0 ? col.danger : col.n900, minWidth: 110, textAlign: "right" }}>{fmtBRL(saldoP)}</span>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function LancamentosScreen({ lancamentos, projetos, onOpen, onNovo, onToast }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 700); return () => clearTimeout(t); }, []);
  const nomeProjeto = (id) => projetos.find((p) => p.id === id)?.nome || "—";
  const rows = lancamentos.map((l) => ({ ...l, projeto: nomeProjeto(l.projetoId) }));

  const columns = [
    { key: "data", label: "Data" },
    { key: "descricao", label: "Descrição" },
    { key: "projeto", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projeto}</span> },
    { key: "rubrica", label: "Rubrica" },
    { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
    {
      key: "valor", label: "Valor", align: "right", mono: true,
      render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>,
      csv: (r) => r.valor.toFixed(2).replace(".", ","),
    },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Lançamentos" subtitle={`${lancamentos.length} registros · saldo ${fmtBRL(lancamentos.reduce((s, l) => s + l.valor, 0))}`}>
        <Button variant="primario" icon={Plus} onClick={onNovo}>Novo lançamento</Button>
      </PageHeader>
      <DataTable
        columns={columns} rows={rows} onRowClick={onOpen} selectable loading={loading}
        searchPlaceholder="Buscar por descrição, projeto ou rubrica"
        searchKeys={["descricao", "projeto", "rubrica", "status"]}
        filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
        emptyPrimeiro="Nenhum lançamento registrado ainda." emptyActionLabel="Registrar o primeiro" onEmptyAction={onNovo}
        exportName="lancamentos.csv" onToast={onToast} footerLabel="lançamentos"
      />
    </div>
  );
}

function ProjetosScreen({ projetos, lancamentos, pessoas, onAbrir, onNovo, onToast, podeCriar }) {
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
      <PageHeader title="Projetos" subtitle="Clique em um projeto para ver lançamentos e equipe">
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

function ProjetoDetalhe({ projeto, lancamentos, pessoas, atendimentos, onVoltar, onAbrirLancamento, onNovoLancamento, onToast, podeLancar }) {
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
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <button className="mdca-focus" onClick={onVoltar} style={{ background: "none", border: "none", cursor: "pointer", color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: 0 }}>← Voltar para projetos</button>

      <PageHeader title={projeto.nome} subtitle={`Coordenação: ${projeto.coordenador} · início em ${projeto.inicio}`}>
        {podeLancar && <Button variant="primario" icon={Plus} onClick={() => onNovoLancamento(projeto)}>Novo lançamento</Button>}
      </PageHeader>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Ganhos" value={fmtBRL(ganhos)} />
        <IndicatorCard label="Gastos" value={fmtBRL(gastos)} />
        <IndicatorCard label="Saldo" value={fmtBRL(ganhos - gastos)} />
        <IndicatorCard label="Pessoas envolvidas" value={String(equipe.length)} />
      </div>

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => setAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "lancamentos" && (
        <DataTable
          rows={ls} onRowClick={onAbrirLancamento} loading={false}
          searchPlaceholder="Buscar lançamento do projeto" searchKeys={["descricao", "rubrica", "status"]}
          filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
          emptyPrimeiro="Este projeto ainda não tem lançamentos." emptyActionLabel={podeLancar ? "Registrar lançamento" : undefined} onEmptyAction={() => onNovoLancamento(projeto)}
          exportName={`lancamentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="lançamentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "descricao", label: "Descrição" },
            { key: "rubrica", label: "Rubrica" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
            { key: "valor", label: "Valor", align: "right", mono: true, render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>, csv: (r) => r.valor.toFixed(2) },
          ]}
        />
      )}

      {aba === "pessoas" && (
        <DataTable
          rows={equipe} loading={false}
          searchPlaceholder="Buscar pessoa" searchKeys={["nome", "email"]}
          filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
          emptyPrimeiro="Nenhuma pessoa vinculada a este projeto ainda."
          exportName={`equipe-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="pessoas"
          columns={[
            { key: "nome", label: "Nome" },
            { key: "email", label: "E-mail" },
            { key: "perfil", label: "Perfil", render: (r) => <PerfilTag perfil={r.perfil} /> },
          ]}
        />
      )}

      {aba === "atendimentos" && (
        <DataTable
          rows={ats} loading={false}
          searchPlaceholder="Buscar atendimento" searchKeys={["crianca", "psicologo", "tipo", "status"]}
          filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
          emptyPrimeiro="Nenhum atendimento registrado neste projeto."
          exportName={`atendimentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="atendimentos"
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

function PrestacaoContasScreen({ lancamentos, permitido, onSolicitar, solicitado, onToast }) {
  if (!permitido) {
    return (
      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
        <PageHeader title="Prestação de contas" subtitle="Financeiro" />
        <Card>
          <RestrictedState texto="Este relatório é restrito à coordenação administrativa. Solicite acesso a quem administra o portal." onRequestAccess={onSolicitar} requested={solicitado} />
        </Card>
      </div>
    );
  }
  const porRubrica = RUBRICAS.map((r) => ({
    rubrica: r,
    total: lancamentos.filter((l) => l.rubrica === r).reduce((s, l) => s + l.valor, 0),
    registros: lancamentos.filter((l) => l.rubrica === r).length,
  })).filter((r) => r.registros > 0);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Prestação de contas" subtitle="Consolidado por rubrica · julho de 2026" />
      <DataTable
        rows={porRubrica} loading={false} getId={(r) => r.rubrica}
        searchPlaceholder="Buscar rubrica" searchKeys={["rubrica"]}
        exportName="prestacao-de-contas.csv" onToast={onToast} footerLabel="rubricas"
        emptyPrimeiro="Nenhuma rubrica movimentada no período."
        columns={[
          { key: "rubrica", label: "Rubrica" },
          { key: "registros", label: "Registros", align: "right", mono: true },
          { key: "total", label: "Total", align: "right", mono: true, render: (r) => <span style={{ color: r.total < 0 ? col.danger : col.n900 }}>{fmtBRL(r.total)}</span>, csv: (r) => r.total.toFixed(2) },
        ]}
      />
    </div>
  );
}

/* =================================================================
   TELAS — ADMINISTRATIVO
==================================================================*/
function PainelAdm({ pessoas, projetos, solicitacoes, onIrSolicitacoes, onIrPessoas }) {
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente");
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s6, maxWidth: 1000 }}>
      <PageHeader title="Painel" subtitle="Administrativo" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Pessoas cadastradas" value={String(pessoas.length)} />
        <IndicatorCard label="Projetos" value={String(projetos.length)} />
        <IndicatorCard label="Solicitações pendentes" value={String(pendentes.length)} />
      </div>
      <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap" }}>
        <Button variant="primario" icon={KeyRound} onClick={onIrSolicitacoes}>Revisar solicitações</Button>
        <Button variant="secundario" icon={Users} onClick={onIrPessoas}>Gerenciar pessoas</Button>
      </div>
    </div>
  );
}

function PessoasScreen({ pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas.map((p) => ({ ...p, projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Pessoas e acessos" subtitle="Administrativo · cada pessoa tem um perfil de acesso e pode estar ligada a projetos">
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

function SolicitacoesScreen({ solicitacoes, onAprovar, onRecusar, onToast }) {
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Solicitações de acesso" subtitle="Administrativo · apenas a conta ADM superior aprova novos acessos" />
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

/* =================================================================
   TELAS — PSICOLOGIA
==================================================================*/
function AtendimentosScreen({ atendimentos, projetos, usuario, onNovo, onToast }) {
  const rows = atendimentos.map((a) => ({ ...a, projeto: projetos.find((p) => p.id === a.projetoId)?.nome || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Atendimentos" subtitle={`Psicologia · ${usuario.nome}`}>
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

function SolicitarAcessoScreen({ usuario, solicitacoes, onSolicitar }) {
  const [acesso, setAcesso] = useState("financeiro");
  const [justificativa, setJustificativa] = useState("");
  const minhas = solicitacoes.filter((s) => s.email === usuario.email);
  const pendente = minhas.some((s) => s.status === "Pendente");

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Solicitar acesso" subtitle="Psicologia · o pedido vai para a conta ADM superior" />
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

/* =================================================================
   CONFIGURAÇÕES
==================================================================*/
function Toggle({ checked, onChange }) {
  return (
    <button
      className="mdca-focus" role="switch" aria-checked={checked} onClick={onChange}
      style={{ width: 40, height: 22, borderRadius: radius.pill, border: "none", cursor: "pointer", background: checked ? col.g500 : col.n200, position: "relative", transition: "background 140ms", flexShrink: 0 }}
    >
      <span style={{ position: "absolute", top: 2, left: checked ? 20 : 2, width: 18, height: 18, borderRadius: "50%", background: col.n0, transition: "left 140ms cubic-bezier(.2,0,0,1)", boxShadow: shadow.s1 }} />
    </button>
  );
}

function SettingRow({ title, description, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s5, padding: `${sp.s4}px ${sp.s5}px` }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 420 }}>
        <span style={{ ...type.destaque, color: col.n900 }}>{title}</span>
        {description && <span style={{ ...type.legenda, color: col.n500 }}>{description}</span>}
      </div>
      {children}
    </div>
  );
}

function ConfiguracoesScreen({ usuario, aba, onMudarAba, onSalvarPerfil, density, onMudarDensidade, notificacoes, onToggleNotificacoes, onTrocarSenha }) {
  const [nome, setNome] = useState(usuario.nome);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [erroSenha, setErroSenha] = useState(null);

  function salvarSenha() {
    if (!senhaAtual || !senhaNova) { setErroSenha("Preencha os dois campos."); return; }
    const ok = onTrocarSenha(senhaAtual, senhaNova);
    if (!ok) { setErroSenha("Senha atual incorreta."); return; }
    setErroSenha(null);
    setSenhaAtual(""); setSenhaNova("");
  }

  const abas = [
    { key: "perfil", label: "Perfil" },
    { key: "preferencias", label: "Preferências" },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Configurações" subtitle="Sua conta e preferências de exibição" />

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => onMudarAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "perfil" && (
        <Card padding={sp.s5}>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
            <Field label="Nome de exibição">
              <input className="mdca-focus" style={inputStyle(false)} value={nome} onChange={(e) => setNome(e.target.value)} />
            </Field>
            <Field label="E-mail">
              <input disabled style={{ ...inputStyle(false), background: col.n50, color: col.n500 }} value={usuario.email} readOnly />
            </Field>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
              <label style={{ ...type.destaque, color: col.n900 }}>Perfil de acesso</label>
              <div style={{ display: "flex", gap: sp.s2 }}>
                <PerfilTag perfil={usuario.perfil} />
                {usuario.superior && <Tag label="ADM superior" tone={{ bg: col.g50, text: col.g700, border: col.g100 }} />}
              </div>
            </div>
            <div><Button variant="primario" onClick={() => onSalvarPerfil(nome)} disabled={!nome.trim() || nome === usuario.nome}>Salvar perfil</Button></div>
          </div>
        </Card>
      )}

      {aba === "preferencias" && (
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <Card>
            <SettingRow title="Densidade da interface" description="Compacta cabe mais linhas na tela; padrão dá mais espaço para os alvos de toque.">
              <div style={{ display: "flex", gap: 4, background: col.n50, borderRadius: radius.r2, padding: 3 }}>
                <button className="mdca-focus" onClick={() => onMudarDensidade("padrao")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "padrao" ? col.n0 : "transparent", boxShadow: density === "padrao" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "padrao" ? col.n900 : col.n500 }}>
                  <Rows3 size={14} /> Padrão
                </button>
                <button className="mdca-focus" onClick={() => onMudarDensidade("compacta")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "compacta" ? col.n0 : "transparent", boxShadow: density === "compacta" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "compacta" ? col.n900 : col.n500 }}>
                  <Rows2 size={14} /> Compacta
                </button>
              </div>
            </SettingRow>
            <div style={{ borderTop: `1px solid ${col.n100}` }} />
            <SettingRow title="Notificações por e-mail" description="Receber um resumo quando houver pendências no seu portal.">
              <Toggle checked={notificacoes} onChange={onToggleNotificacoes} />
            </SettingRow>
          </Card>

          <Card padding={sp.s5}>
            <h3 style={{ ...type.t3, color: col.n900, margin: "0 0 4px" }}>Trocar senha</h3>
            <p style={{ ...type.legenda, color: col.n500, margin: "0 0 16px" }}>Confirme a senha atual para definir uma nova.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erroSenha && <ErrorBanner message={erroSenha} onRetry={salvarSenha} />}
              <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap" }}>
                <Field label="Senha atual">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
                </Field>
                <Field label="Nova senha">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} />
                </Field>
              </div>
              <div><Button variant="secundario" icon={KeyRound} onClick={salvarSenha}>Atualizar senha</Button></div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   SHELL
==================================================================*/
function Sidebar({ collapsed, portais, portal, section, onNavigate }) {
  return (
    <aside style={{ width: collapsed ? 64 : 248, flexShrink: 0, background: col.n0, borderRight: `1px solid ${col.n100}`, display: "flex", flexDirection: "column", transition: "width 200ms cubic-bezier(.2,0,0,1)", overflow: "hidden" }}>
      <div style={{ padding: sp.s4, borderBottom: `1px solid ${col.n100}` }}>{collapsed ? <Logo variant="mono" /> : <Logo />}</div>
      <nav style={{ padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s5, overflowY: "auto" }}>
        {portais.map((key) => {
          const group = NAV[key];
          return (
            <div key={key}>
              {!collapsed && <div style={{ ...type.rotulo, color: col.n500, padding: "0 8px", marginBottom: sp.s2 }}>{group.label}</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {group.items.map((item) => {
                  const active = portal === key && section === item.key;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key} title={collapsed ? item.label : undefined} onClick={() => onNavigate(key, item.key)} className="mdca-focus"
                      style={{ display: "flex", alignItems: "center", gap: sp.s3, padding: "8px", borderRadius: radius.r2, border: "none", cursor: "pointer", textAlign: "left", background: active ? col.g50 : "transparent", color: active ? col.g700 : col.n600, ...type.destaque, fontWeight: active ? 500 : 400 }}
                    >
                      <Icon size={18} color={active ? col.g600 : col.n500} fill={active ? col.g100 : "none"} />
                      {!collapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function Topbar({ crumbs, collapsed, onToggleCollapse, usuario, pendentes, onLogout, onToast, onVerSolicitacoes, onAbrirPerfil, onAbrirConfig }) {
  const [notif, setNotif] = useState(false);
  const [acc, setAcc] = useState(false);
  const notifRef = usePopoverClose(notif, () => setNotif(false));
  const accRef = usePopoverClose(acc, () => setAcc(false));
  const iniciais = usuario.nome.split(" ").map((p) => p[0]).slice(0, 2).join("");

  return (
    <header style={{ height: 64, borderBottom: `1px solid ${col.n100}`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: `0 ${sp.s5}px`, background: col.n0, flexShrink: 0, gap: sp.s4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s3, minWidth: 0 }}>
        <button className="mdca-focus" onClick={onToggleCollapse} style={{ background: "none", border: "none", cursor: "pointer", padding: 6, borderRadius: radius.r1 }}>
          {collapsed ? <PanelLeftOpen size={18} color={col.n500} /> : <PanelLeftClose size={18} color={col.n500} />}
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
          {crumbs.map((c2, i) => (
            <span key={i} style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
              {i > 0 && <ChevronRight size={14} color={col.n400} />}
              <span style={{ ...type.corpoCompacto, color: i === crumbs.length - 1 ? col.n900 : col.n500 }}>{c2}</span>
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: sp.s3 }}>
        <PerfilTag perfil={usuario.perfil} />
        <div ref={notifRef} style={{ position: "relative" }}>
          <button className="mdca-focus" onClick={() => setNotif((o) => !o)} style={{ position: "relative", background: notif ? col.g50 : "none", border: "none", cursor: "pointer", padding: 8, borderRadius: radius.r2, display: "flex" }}>
            <Bell size={18} color={col.n500} />
            {pendentes > 0 && <span style={{ position: "absolute", top: 6, right: 6, width: 7, height: 7, borderRadius: "50%", background: col.danger }} />}
          </button>
          {notif && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 300, background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, overflow: "hidden" }}>
              <div style={{ padding: sp.s4, borderBottom: `1px solid ${col.n100}`, ...type.destaque, color: col.n900 }}>Notificações</div>
              <div style={{ padding: sp.s4, ...type.corpoCompacto, color: col.n600 }}>
                {pendentes > 0
                  ? `${pendentes} solicitação${pendentes > 1 ? "ões" : ""} de acesso aguardando revisão.`
                  : "Nada pendente por aqui."}
              </div>
              {pendentes > 0 && onVerSolicitacoes && (
                <button className="mdca-focus" onClick={() => { setNotif(false); onVerSolicitacoes(); }} style={{ width: "100%", padding: sp.s3, background: "none", border: "none", borderTop: `1px solid ${col.n100}`, cursor: "pointer", color: col.g700, ...type.legenda, fontWeight: 500 }}>
                  Ver solicitações
                </button>
              )}
            </div>
          )}
        </div>
        <div ref={accRef} style={{ position: "relative" }}>
          <button className="mdca-focus" onClick={() => setAcc((o) => !o)} style={{ width: 32, height: 32, borderRadius: radius.pill, background: col.g100, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <span style={{ ...type.legenda, fontWeight: 600, color: col.g700 }}>{iniciais}</span>
          </button>
          {acc && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, padding: sp.s2 }}>
              <div style={{ padding: "8px 12px" }}>
                <div style={{ ...type.corpoCompacto, color: col.n900 }}>{usuario.nome}</div>
                <div style={{ ...type.legenda, color: col.n500 }}>{usuario.email}</div>
              </div>
              <div style={{ height: 1, background: col.n100, margin: "4px 0" }} />
              <button className="mdca-focus" onClick={() => { setAcc(false); onAbrirPerfil(); }} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}><User size={16} color={col.n500} /> Perfil</button>
              <button className="mdca-focus" onClick={() => { setAcc(false); onAbrirConfig(); }} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}><Settings size={16} color={col.n500} /> Configurações</button>
              <div style={{ height: 1, background: col.n100, margin: "4px 0" }} />
              <button className="mdca-focus" onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.danger }}><LogOut size={16} color={col.danger} /> Sair</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/* =================================================================
   APP
==================================================================*/
export default function App() {
  const [contas, setContas] = useState(CONTAS_INICIAIS);
  const [usuario, setUsuario] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [portal, setPortal] = useState(null);
  const [section, setSection] = useState(null);

  const [projetos, setProjetos] = useState(PROJETOS_INICIAIS);
  const [lancamentos, setLancamentos] = useState(LANCAMENTOS_INICIAIS);
  const [atendimentos, setAtendimentos] = useState(ATENDIMENTOS_INICIAIS);
  const [solicitacoes, setSolicitacoes] = useState([]);

  const [projetoAberto, setProjetoAberto] = useState(null);
  const [lancamentoAberto, setLancamentoAberto] = useState(null);
  const [modal, setModal] = useState(null); // {tipo, payload}
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [desfazer, setDesfazer] = useState(null);

  const [showConfig, setShowConfig] = useState(false);
  const [configTab, setConfigTab] = useState("perfil");
  const [density, setDensity] = useState("padrao");

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const showToast = (message, undo) => setToast({ message, undo: !!undo });

  const portais = usuario ? usuario.acessos : [];
  const ehAdm = usuario?.acessos.includes("administrativo");
  const podeFinanceiro = usuario?.acessos.includes("financeiro");
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente").length;

  function atualizarConta(id, patch) {
    setContas((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setUsuario((u) => (u && u.id === id ? { ...u, ...patch } : u));
  }

  function trocarSenha(atual, nova) {
    if (usuario.senha !== atual) return false;
    atualizarConta(usuario.id, { senha: nova });
    showToast("Senha atualizada.");
    return true;
  }

  function login(conta) {
    const atual = contas.find((c) => c.id === conta.id) || conta;
    setUsuario(atual);
    const primeiro = atual.acessos[0];
    setPortal(primeiro);
    setSection(NAV[primeiro].items[0].key);
    setProjetoAberto(null);
    setShowConfig(false);
  }

  function logout() {
    setUsuario(null); setPortal(null); setSection(null); setProjetoAberto(null); setLancamentoAberto(null);
  }

  function navegar(p, s) { setPortal(p); setSection(s); setProjetoAberto(null); setShowConfig(false); }

  /* ---- lançamentos ---- */
  function criarLancamento(novo) {
    setLancamentos((l) => [novo, ...l]);
    setModal(null);
    showToast("Lançamento registrado.");
  }
  function salvarLancamento(up) {
    setLancamentos((l) => l.map((x) => (x.id === up.id ? up : x)));
    setLancamentoAberto(null);
    showToast("Alterações salvas.");
  }

  /* ---- pessoas ---- */
  function salvarPessoa(p) {
    setContas((c) => (c.some((x) => x.id === p.id) ? c.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...c, p]));
    setModal(null);
    showToast(`${p.nome} salvo.`);
  }

  /* ---- solicitações ---- */
  function solicitarAcesso(acesso, justificativa) {
    setSolicitacoes((s) => [
      { id: Date.now(), data: hoje(), nome: usuario.nome, email: usuario.email, acesso, justificativa, status: "Pendente" },
      ...s,
    ]);
    showToast("Solicitação enviada à coordenação administrativa.");
  }
  function aprovarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Aprovado" } : x)));
    setContas((cs) => cs.map((c) => (c.email === s.email && !c.acessos.includes(s.acesso) ? { ...c, acessos: [...c.acessos, s.acesso] } : c)));
    showToast(`Acesso ${PERFIS[s.acesso]?.label || s.acesso} liberado para ${s.nome}.`);
  }
  function recusarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Recusado" } : x)));
    showToast("Solicitação recusada.");
  }

  /* ---- exclusões ---- */
  function confirmarExclusao() {
    const { tipo, alvo } = confirm;
    if (tipo === "lancamento") {
      setDesfazer({ tipo, dados: [alvo] });
      setLancamentos((l) => l.filter((x) => x.id !== alvo.id));
      setLancamentoAberto(null);
      showToast("Lançamento excluído.", true);
    } else if (tipo === "pessoa") {
      setDesfazer({ tipo, dados: [alvo] });
      setContas((c) => c.filter((x) => x.id !== alvo.id));
      showToast(`${alvo.nome} removido.`, true);
    }
    setConfirm(null);
  }
  function undo() {
    if (!desfazer) return;
    if (desfazer.tipo === "lancamento") setLancamentos((l) => [...l, ...desfazer.dados].sort((a, b) => a.id - b.id));
    if (desfazer.tipo === "pessoa") setContas((c) => [...c, ...desfazer.dados]);
    setDesfazer(null); setToast(null);
  }

  if (!usuario) return (
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", minHeight: "100vh" }}>
      <GlobalStyle />
      <LoginScreen contas={contas} onLogin={login} />
    </div>
  );

  const crumbs = showConfig
    ? ["Configurações"]
    : [
        NAV[portal].label,
        NAV[portal].items.find((i) => i.key === section)?.label || "",
        ...(projetoAberto ? [projetoAberto.nome] : []),
      ];

  const projetosDoUsuario = projetos.filter((p) => (usuario.projetos || []).includes(p.id));

  return (
    <DensityContext.Provider value={{ density, setDensity }}>
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: col.n900, minHeight: "100vh", background: col.n50 }}>
      <GlobalStyle />
      <div style={{ display: "flex", height: "100vh" }}>
        <Sidebar collapsed={collapsed} portais={portais} portal={portal} section={section} onNavigate={navegar} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Topbar
            crumbs={crumbs} collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)}
            usuario={usuario} pendentes={ehAdm ? pendentes : 0} onLogout={logout} onToast={showToast}
            onVerSolicitacoes={ehAdm ? () => navegar("administrativo", "solicitacoes") : undefined}
            onAbrirPerfil={() => { setConfigTab("perfil"); setShowConfig(true); }}
            onAbrirConfig={() => { setConfigTab("preferencias"); setShowConfig(true); }}
          />

          <div style={{ flex: 1, overflowY: "auto" }}>
            {showConfig && (
              <ConfiguracoesScreen
                usuario={usuario} aba={configTab} onMudarAba={setConfigTab}
                onSalvarPerfil={(nome) => { atualizarConta(usuario.id, { nome }); showToast("Perfil atualizado."); }}
                density={density} onMudarDensidade={setDensity}
                notificacoes={usuario.notificacoesEmail ?? true}
                onToggleNotificacoes={() => atualizarConta(usuario.id, { notificacoesEmail: !(usuario.notificacoesEmail ?? true) })}
                onTrocarSenha={trocarSenha}
              />
            )}
            {/* ---------------- FINANCEIRO ---------------- */}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "painel" && (
              <PainelFinanceiro lancamentos={lancamentos} projetos={projetos} onVerLancamentos={() => navegar("financeiro", "lancamentos")} onAbrirProjeto={setProjetoAberto} />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "lancamentos" && (
              <LancamentosScreen lancamentos={lancamentos} projetos={projetos} onOpen={setLancamentoAberto} onNovo={() => setModal({ tipo: "lancamento" })} onToast={showToast} />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen projetos={projetos} lancamentos={lancamentos} pessoas={contas} onAbrir={setProjetoAberto} onNovo={() => setModal({ tipo: "projeto" })} onToast={showToast} podeCriar={ehAdm} />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "prestacao" && (
              <PrestacaoContasScreen
                lancamentos={lancamentos} permitido={ehAdm} onToast={showToast}
                solicitado={solicitacoes.some((s) => s.email === usuario.email && s.acesso === "administrativo" && s.status === "Pendente")}
                onSolicitar={() => solicitarAcesso("administrativo", "Acesso à prestação de contas")}
              />
            )}

            {/* ---------------- ADMINISTRATIVO ---------------- */}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "painel" && (
              <PainelAdm pessoas={contas} projetos={projetos} solicitacoes={solicitacoes} onIrSolicitacoes={() => navegar("administrativo", "solicitacoes")} onIrPessoas={() => navegar("administrativo", "pessoas")} />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "pessoas" && (
              <PessoasScreen
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa" })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "solicitacoes" && (
              <SolicitacoesScreen solicitacoes={solicitacoes} onAprovar={aprovarSolicitacao} onRecusar={recusarSolicitacao} onToast={showToast} />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen projetos={projetos} lancamentos={lancamentos} pessoas={contas} onAbrir={setProjetoAberto} onNovo={() => setModal({ tipo: "projeto" })} onToast={showToast} podeCriar />
            )}

            {/* ---------------- PSICOLOGIA ---------------- */}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "atendimentos" && (
              <AtendimentosScreen atendimentos={atendimentos} projetos={projetos} usuario={usuario} onNovo={() => setModal({ tipo: "atendimento" })} onToast={showToast} />
            )}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "meusprojetos" && (
              <ProjetosScreen projetos={projetosDoUsuario} lancamentos={podeFinanceiro || ehAdm ? lancamentos : []} pessoas={contas} onAbrir={setProjetoAberto} onToast={showToast} podeCriar={false} />
            )}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "acesso" && (
              <SolicitarAcessoScreen usuario={usuario} solicitacoes={solicitacoes} onSolicitar={solicitarAcesso} />
            )}

            {/* ---------------- DETALHE DE PROJETO ---------------- */}
            {!showConfig && projetoAberto && (
              <ProjetoDetalhe
                projeto={projetoAberto}
                lancamentos={podeFinanceiro || ehAdm ? lancamentos : []}
                pessoas={contas} atendimentos={atendimentos}
                onVoltar={() => setProjetoAberto(null)}
                onAbrirLancamento={setLancamentoAberto}
                onNovoLancamento={(p) => setModal({ tipo: "lancamento", payload: p })}
                onToast={showToast}
                podeLancar={podeFinanceiro}
              />
            )}
          </div>
        </div>

        {lancamentoAberto && (
          <SidePanelLancamento
            record={lancamentoAberto} projetos={projetos} podeEditar={podeFinanceiro}
            onClose={() => setLancamentoAberto(null)} onSave={salvarLancamento}
            onRequestDelete={(r) => setConfirm({ tipo: "lancamento", alvo: r })}
          />
        )}

        {modal?.tipo === "lancamento" && (
          <NovoLancamentoModal projetos={projetos} onCancel={() => setModal(null)} onCreate={criarLancamento} />
        )}
        {modal?.tipo === "pessoa" && (
          <NovaPessoaModal projetos={projetos} pessoa={modal.payload} onCancel={() => setModal(null)} onSave={salvarPessoa} />
        )}
        {modal?.tipo === "projeto" && (
          <NovoProjetoModal onCancel={() => setModal(null)} onCreate={(p) => { setProjetos((l) => [...l, p]); setModal(null); showToast("Projeto criado."); }} />
        )}
        {modal?.tipo === "atendimento" && (
          <NovoAtendimentoModal
            projetos={projetosDoUsuario.length ? projetosDoUsuario : projetos} usuario={usuario}
            onCancel={() => setModal(null)}
            onCreate={(a) => { setAtendimentos((l) => [a, ...l]); setModal(null); showToast("Atendimento registrado."); }}
          />
        )}

        {confirm && (
          <Modal
            title={confirm.tipo === "lancamento" ? "Excluir este lançamento?" : `Remover ${confirm.alvo.nome}?`}
            message="A ação não pode ser desfeita."
            confirmLabel={confirm.tipo === "lancamento" ? "Excluir" : "Remover"}
            onCancel={() => setConfirm(null)} onConfirm={confirmarExclusao}
          />
        )}

        <Toast toast={toast} onUndo={undo} />
      </div>
    </div>
    </DensityContext.Provider>
  );
}

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
      .mdca-root * { box-sizing: border-box; }
      .mdca-root button { color: inherit; font-family: inherit; }
      .mdca-focus:focus-visible { outline: 2px solid ${col.g400}; outline-offset: 2px; }
      input:focus, select:focus { outline: none; border-color: ${col.g400} !important; box-shadow: 0 0 0 2px ${col.g100}; }
      .mdca-root input:-webkit-autofill,
      .mdca-root input:-webkit-autofill:hover,
      .mdca-root input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 40px ${col.n0} inset !important;
        -webkit-text-fill-color: ${col.n900} !important;
        caret-color: ${col.n900};
      }
      .mdca-skeleton { background: linear-gradient(90deg, ${col.n100} 25%, ${col.n50} 37%, ${col.n100} 63%); background-size: 400% 100%; animation: mdca-pulse 1.6s ease-in-out infinite; }
      @keyframes mdca-pulse { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
      .mdca-panel-in { animation: mdca-panel 260ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-panel { from { transform: translateX(24px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      .mdca-modal-in { animation: mdca-modal 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-modal { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      .mdca-toast-in { animation: mdca-toast 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-toast { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .mdca-panel-in, .mdca-modal-in, .mdca-toast-in { animation: none; } }
    `}</style>
  );
}