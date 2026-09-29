import { Logo } from "../design-system/Logo.jsx";
import { Icon } from "../design-system/Icon.jsx";
import { NAV } from "../data/seed.js";

/**
 * Barra lateral (regra 8).
 * Agrupada por portal. Item ativo com Icon weight="fill"
 * (regra 6). Fundo tonal + texto na cor de link.
 */
export function Sidebar({ collapsed, portais, portal, section, onNavigate }) {
  return (
    <aside className={`sb ${collapsed ? "sb--collapsed" : ""}`} aria-label="Navegação principal">
      <div className="sb__brand">
        <Logo collapsed={collapsed} />
      </div>
      <nav className="sb__nav">
        {portais.map((key) => {
          const group = NAV[key];
          if (!group) return null;
          return (
            <div key={key}>
              {!collapsed && <div className="sb__group-label">{group.label}</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {group.items.map((item) => {
                  const active = portal === key && section === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={collapsed ? item.label : undefined}
                      onClick={() => onNavigate(key, item.key)}
                      className="sb__item"
                      aria-current={active ? "page" : undefined}
                    >
                      <span className="sb__icon">
                        <Icon name={item.icon} size={20} weight={active ? "fill" : "regular"} />
                      </span>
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
