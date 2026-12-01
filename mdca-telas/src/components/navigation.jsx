import { useState } from "react";
import { Home, Receipt, FileText, FolderKanban, ClipboardList, Tags, Users, ShieldCheck, Bell, ChevronRight, PanelLeftClose, PanelLeftOpen, LogOut, User, Settings, KeyRound, HeartHandshake, Calendar, Briefcase, Baby, Moon, Sun, Package, Calculator } from "lucide-react";
import { col, fx, type, sp, radius, shadow } from "../design/tokens.js";
import { Logo, Avatar } from "./ui.jsx";
import { PerfilTag } from "./status.jsx";
import { usePopoverClose } from "./usePopoverClose.js";

const NAV = {
  financeiro: {
    label: "Financeiro", icon: Receipt,
    items: [
      { key: "painel", label: "Home", icon: Home },
      { key: "lancamentos", label: "Lançamentos", icon: Receipt },
      { key: "projetos", label: "Projetos", icon: FolderKanban },
      { key: "orcamento", label: "Orçamento anual", icon: Calculator },
      { key: "inventario", label: "Inventário", icon: Package },
      { key: "patrimonio", label: "Patrimônio", icon: Package },
      { key: "doacoes", label: "Doações", icon: HeartHandshake },
      { key: "transparencia", label: "Transparência", icon: FileText },
      { key: "prestacao", label: "Prestação de contas", icon: FileText },
      { key: "auditoria", label: "Auditoria", icon: ClipboardList },
      { key: "calendario", label: "Calendário", icon: Calendar },
    ],
  },
  administrativo: {
    label: "Administrativo", icon: ShieldCheck,
    items: [
      { key: "painel", label: "Home", icon: Home },
      { key: "pessoas", label: "Pessoas e acessos", icon: Users },
      { key: "funcionarios", label: "Funcionários", icon: Briefcase },
      { key: "psicologos", label: "Psicólogos", icon: HeartHandshake },
      { key: "criancas", label: "Crianças", icon: Baby },
      { key: "solicitacoes", label: "Solicitações de acesso", icon: KeyRound },
      { key: "cadastros-padroes", label: "Cadastros e padrões", icon: Tags },
      { key: "acessos-financeiros", label: "Acessos financeiros", icon: Users },
      { key: "calendario", label: "Calendário", icon: Calendar },
      { key: "fichas", label: "Fichas", icon: FileText },
    ],
  },
  psicologia: {
    label: "Psicologia", icon: HeartHandshake,
    items: [
      { key: "atendimentos", label: "Atendimentos", icon: ClipboardList },
      { key: "anamnese", label: "Anamnese", icon: FileText },
      { key: "meusprojetos", label: "Meus projetos", icon: FolderKanban },
      { key: "calendario", label: "Calendário", icon: Calendar },
      { key: "fichas", label: "Fichas", icon: FileText },
      { key: "acesso", label: "Solicitar acesso", icon: KeyRound },
    ],
  },
};

function Sidebar({ collapsed, portais, portal, section, onNavigate, pendentes = 0, eventoHoje = false, nav = NAV }) {
  return (
    <aside className="app-sidebar" style={{ width: collapsed ? 64 : 248, flexShrink: 0, background: col.sec, borderRight: `1px solid ${col.n100}`, display: "flex", flexDirection: "column", transition: "width 200ms cubic-bezier(.2,0,0,1)", overflow: "hidden" }}>
      <div style={{ padding: sp.s4, borderBottom: `1px solid ${col.n100}` }}>{collapsed ? <Logo variant="mono" /> : <Logo />}</div>
      <nav style={{ padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s5, overflowY: "auto" }}>
        {portais.map((key) => {
          const group = nav[key];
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
                      <span style={{ position: "relative", display: "flex" }}>
                        <Icon size={18} color={active ? col.g600 : col.n500} fill={active ? col.g100 : "none"} />
                        {collapsed && item.key === "solicitacoes" && pendentes > 0 && <span style={{ position: "absolute", top: -3, right: -3, width: 9, height: 9, borderRadius: "50%", background: col.danger }} />}
                        {collapsed && item.key === "calendario" && eventoHoje && <span aria-label="Há eventos hoje" style={{ position: "absolute", top: -3, right: -3, width: 9, height: 9, borderRadius: "50%", background: col.danger }} />}
                      </span>
                      {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                      {!collapsed && item.key === "solicitacoes" && pendentes > 0 && (
                        <span aria-label={`${pendentes} solicitações pendentes`} style={{ width: 10, height: 10, borderRadius: "50%", background: col.danger, flexShrink: 0 }} />
                      )}
                      {!collapsed && item.key === "calendario" && eventoHoje && (
                        <span role="img" aria-label="Há eventos hoje" title="Há eventos hoje" style={{ width: 10, height: 10, borderRadius: "50%", background: col.danger, flexShrink: 0 }} />
                      )}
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

function Topbar({ crumbs, collapsed, onToggleCollapse, usuario, pendentes, onLogout, onVerSolicitacoes, onAbrirPerfil, onAbrirConfig, tema, onAlternarTema }) {
  const [notif, setNotif] = useState(false);
  const [acc, setAcc] = useState(false);
  const notifRef = usePopoverClose(notif, () => setNotif(false));
  const accRef = usePopoverClose(acc, () => setAcc(false));

  return (
    <header className="app-topbar" style={{ height: 64, borderBottom: `1px solid ${fx.g900}`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: `0 ${sp.s5}px`, background: fx.g800, flexShrink: 0, gap: sp.s4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s3, minWidth: 0 }}>
        <button className="mdca-focus" onClick={onToggleCollapse} style={{ background: "none", border: "none", cursor: "pointer", padding: 6, borderRadius: radius.r1 }}>
          {collapsed ? <PanelLeftOpen size={18} color={fx.g100} /> : <PanelLeftClose size={18} color={fx.g100} />}
        </button>
        <nav aria-label="Caminho" style={{ display: "flex", alignItems: "center", gap: 2, overflow: "hidden" }}>
          {crumbs.map((c2, i) => {
            const ultimo = i === crumbs.length - 1;
            const estilo = { ...type.corpoCompacto, color: ultimo ? fx.branco : fx.g200 };
            return (
              <span key={i} style={{ display: "flex", alignItems: "center", gap: 2, whiteSpace: "nowrap" }}>
                {i > 0 && <ChevronRight size={14} color={fx.g300} />}
                {c2.onClick && !ultimo ? (
                  <button className="mdca-focus mdca-crumb" onClick={c2.onClick} style={{ ...estilo, background: "none", border: "none", cursor: "pointer", padding: "2px 6px", borderRadius: radius.r1 }}>{c2.label}</button>
                ) : (
                  <span aria-current={ultimo ? "page" : undefined} style={{ ...estilo, padding: "2px 6px" }}>{c2.label}</span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: sp.s3 }}>
        <PerfilTag perfil={usuario.perfil} />
        <button
          className="mdca-focus" onClick={onAlternarTema}
          aria-label={tema === "dark" ? "Ativar modo claro" : "Ativar modo escuro"} title={tema === "dark" ? "Modo claro" : "Modo escuro"}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 8, borderRadius: radius.r2, display: "flex" }}
        >
          {tema === "dark" ? <Sun size={18} color={fx.g100} /> : <Moon size={18} color={fx.g100} />}
        </button>
        <div ref={notifRef} style={{ position: "relative" }}>
          <button className="mdca-focus" onClick={() => setNotif((o) => !o)} style={{ position: "relative", background: notif ? fx.g700 : "none", border: "none", cursor: "pointer", padding: 8, borderRadius: radius.r2, display: "flex" }}>
            <Bell size={18} color={fx.g100} />
            {pendentes > 0 && <span style={{ position: "absolute", top: 6, right: 6, width: 7, height: 7, borderRadius: "50%", background: col.danger }} />}
          </button>
          {notif && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 300, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, overflow: "hidden" }}>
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
          <button className="mdca-focus" aria-label="Menu da conta" onClick={() => setAcc((o) => !o)} style={{ padding: 0, background: "none", border: "none", borderRadius: radius.pill, display: "flex", cursor: "pointer" }}>
            <Avatar nome={usuario.nome} foto={usuario.foto} size={32} />
          </button>
          {acc && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, padding: sp.s2 }}>
              <div style={{ padding: "8px 12px", display: "flex", alignItems: "center", gap: sp.s3 }}>
                <Avatar nome={usuario.nome} foto={usuario.foto} size={36} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...type.corpoCompacto, color: col.n900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.nome}</div>
                  <div style={{ ...type.legenda, color: col.n500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.email}</div>
                </div>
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

export { NAV, Sidebar, Topbar };
