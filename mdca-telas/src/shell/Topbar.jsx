import { useState, useEffect } from "react";
import { Icon } from "../design-system/Icon.jsx";
import { IconButton } from "../design-system/Button.jsx";
import { PerfilTag } from "../design-system/Tag.jsx";
import { usePopoverClose } from "../lib/hooks.js";

/**
 * Barra de topo (regra 8):
 *   - Trilha (breadcrumb)
 *   - Busca global com atalho "/"
 *   - Notificações
 *   - Tema e densidade (via popover)
 *   - Menu do avatar
 */
export function Topbar({
  crumbs,
  collapsed,
  onToggleCollapse,
  usuario,
  pendentes,
  onLogout,
  onVerSolicitacoes,
  onAbrirPerfil,
  onAbrirConfig,
  onBuscar,
  theme,
  onChangeTheme,
  density,
  onChangeDensity,
}) {
  const [notif, setNotif] = useState(false);
  const [acc, setAcc] = useState(false);
  const [pref, setPref] = useState(false);
  const [busca, setBusca] = useState("");
  const notifRef = usePopoverClose(notif, () => setNotif(false));
  const accRef = usePopoverClose(acc, () => setAcc(false));
  const prefRef = usePopoverClose(pref, () => setPref(false));
  const iniciais = usuario.nome.split(" ").map((p) => p[0]).slice(0, 2).join("");

  // Atalho "/" — regra 8: busca global no topo.
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (
        e.key === "/" &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT"
      ) {
        e.preventDefault();
        document.getElementById("topbar-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="tb">
      <div className="tb__left">
        <IconButton
          icon={collapsed ? "sidebar-open" : "sidebar-close"}
          label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
          onClick={onToggleCollapse}
        />
        <nav aria-label="Trilha" className="ds-crumbs">
          {crumbs.map((c, i) => (
            <span key={i} className="ds-crumbs__item"
                  aria-current={i === crumbs.length - 1 ? "page" : undefined}>
              {i > 0 && <Icon name="chevron-right" size={14} style={{ verticalAlign: "middle", marginRight: 6, marginLeft: 6, color: "var(--text-disabled)" }} />}
              {c}
            </span>
          ))}
        </nav>
      </div>

      <div className="tb__right">
        <form
          className="tb__search"
          role="search"
          onSubmit={(e) => { e.preventDefault(); onBuscar?.(busca); }}
        >
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-disabled)", pointerEvents: "none" }}>
            <Icon name="search" size={16} />
          </span>
          <input
            id="topbar-search"
            className="ds-input"
            style={{ paddingLeft: 32, paddingRight: 40, height: 36 }}
            type="search"
            placeholder="Buscar projetos, pessoas ou lançamentos"
            aria-label="Busca global"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <span className="tb__kbd" aria-hidden="true">/</span>
        </form>

        <PerfilTag perfil={usuario.perfil} />

        {/* Preferências rápidas — tema e densidade */}
        <div ref={prefRef} style={{ position: "relative" }}>
          <IconButton
            icon="settings"
            label="Preferências rápidas"
            onClick={() => setPref((o) => !o)}
            aria-expanded={pref}
            active={pref}
          />
          {pref && (
            <div className="ds-popover" style={{ minWidth: 280 }}>
              <div className="ds-popover__section">
                <div className="ds-label" style={{ padding: "4px 8px" }}>Tema</div>
                <div className="ds-seg" role="tablist" aria-label="Tema" style={{ margin: "0 4px", width: "calc(100% - 8px)" }}>
                  {[
                    { key: "light",  icon: "sun",     label: "Claro" },
                    { key: "system", icon: "monitor", label: "Sistema" },
                    { key: "dark",   icon: "moon",    label: "Escuro" },
                  ].map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      className="ds-seg__item"
                      style={{ flex: 1, justifyContent: "center" }}
                      aria-pressed={theme === o.key ? "true" : "false"}
                      onClick={() => onChangeTheme(o.key)}
                    >
                      <Icon name={o.icon} size={14} /> {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ds-popover__divider" />
              <div className="ds-popover__section">
                <div className="ds-label" style={{ padding: "4px 8px" }}>Densidade</div>
                <div className="ds-seg" role="tablist" aria-label="Densidade" style={{ margin: "0 4px", width: "calc(100% - 8px)" }}>
                  <button type="button" className="ds-seg__item" style={{ flex: 1, justifyContent: "center" }}
                          aria-pressed={density === "padrao" ? "true" : "false"}
                          onClick={() => onChangeDensity("padrao")}>
                    <Icon name="rows-3" size={14} /> Padrão
                  </button>
                  <button type="button" className="ds-seg__item" style={{ flex: 1, justifyContent: "center" }}
                          aria-pressed={density === "compacta" ? "true" : "false"}
                          onClick={() => onChangeDensity("compacta")}>
                    <Icon name="rows-2" size={14} /> Compacta
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Notificações */}
        <div ref={notifRef} style={{ position: "relative" }}>
          <IconButton
            icon="bell"
            label={pendentes > 0 ? `${pendentes} notificações pendentes` : "Notificações"}
            onClick={() => setNotif((o) => !o)}
            aria-expanded={notif}
            active={notif}
          />
          {pendentes > 0 && <span className="tb__notif-dot" aria-hidden="true" />}
          {notif && (
            <div className="ds-popover" style={{ width: 300 }}>
              <div style={{ padding: "var(--space-4)", borderBottom: "1px solid var(--border-subtle)" }}>
                <span className="ds-destaque">Notificações</span>
              </div>
              <div style={{ padding: "var(--space-4)" }} className="ds-compact ds-text-secondary">
                {pendentes > 0
                  ? `${pendentes} solicitação${pendentes > 1 ? "ões" : ""} de acesso aguardando revisão.`
                  : "Nada pendente por aqui."}
              </div>
              {pendentes > 0 && onVerSolicitacoes && (
                <button
                  type="button"
                  className="ds-popover__item"
                  style={{ borderTop: "1px solid var(--border-subtle)", borderRadius: 0, color: "var(--text-link)" }}
                  onClick={() => {
                    setNotif(false);
                    onVerSolicitacoes();
                  }}
                >
                  Ver solicitações
                </button>
              )}
            </div>
          )}
        </div>

        {/* Avatar / menu da conta */}
        <div ref={accRef} style={{ position: "relative" }}>
          <button
            type="button"
            className="tb__avatar"
            aria-label={`Menu da conta de ${usuario.nome}`}
            aria-expanded={acc}
            onClick={() => setAcc((o) => !o)}
          >
            {iniciais}
          </button>
          {acc && (
            <div className="ds-popover" style={{ width: 240, padding: "var(--space-2)" }}>
              <div style={{ padding: "8px 12px" }}>
                <div className="ds-compact ds-text-primary">{usuario.nome}</div>
                <div className="ds-caption">{usuario.email}</div>
              </div>
              <div className="ds-popover__divider" />
              <button type="button" className="ds-popover__item" onClick={() => { setAcc(false); onAbrirPerfil(); }}>
                <Icon name="user" size={16} /> Perfil
              </button>
              <button type="button" className="ds-popover__item" onClick={() => { setAcc(false); onAbrirConfig(); }}>
                <Icon name="settings" size={16} /> Configurações
              </button>
              <div className="ds-popover__divider" />
              <button type="button" className="ds-popover__item ds-popover__item--danger" onClick={onLogout}>
                <Icon name="logout" size={16} /> Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
