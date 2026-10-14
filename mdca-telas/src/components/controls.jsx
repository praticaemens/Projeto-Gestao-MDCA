import { ChevronDown } from "lucide-react";
import { col, type, sp, radius, shadow } from "../design/tokens.js";

function SelectBox({ value, onChange, options, width }) {
  return (
    <div style={{ position: "relative", width }}>
      <select
        className="mdca-focus" value={value} onChange={(e) => onChange(e.target.value)}
        style={{ appearance: "none", WebkitAppearance: "none", height: 38, width: "100%", padding: "0 36px 0 14px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n0, ...type.corpoCompacto, color: col.n900, cursor: "pointer" }}
      >
        {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
      </select>
      <ChevronDown size={14} color={col.n600} style={{ position: "absolute", right: 14, top: 12, pointerEvents: "none" }} />
    </div>
  );
}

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

export { SelectBox, Toggle, SettingRow };
