import { useState } from "react";
import { Plus, ChevronDown } from "lucide-react";
import { col, type, sp, radius, shadow } from "../design/tokens.js";
import { Button } from "./ui.jsx";
import { usePopoverClose } from "./usePopoverClose.js";

function MenuAdicionar({ opcoes, discreto }) {
  const [aberto, setAberto] = useState(false);
  const ref = usePopoverClose(aberto, () => setAberto(false));
  if (opcoes.length === 0) return null;
  return (
    <div ref={ref} style={{ position: "relative" }} onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}>
      <Button variant={discreto ? "secundario" : "primario"} icon={Plus} onClick={() => setAberto((o) => !o)} aria={{ "aria-haspopup": "menu", "aria-expanded": aberto }}>
        Adicionar <ChevronDown size={14} />
      </Button>
      {aberto && (
        <div role="menu" style={{ position: "absolute", top: 46, right: 0, minWidth: 280, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, padding: sp.s2 }}>
          {opcoes.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label} role="menuitem" className="mdca-focus mdca-option" onClick={() => { setAberto(false); onClick(); }}
              style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", borderRadius: radius.r2, cursor: "pointer", textAlign: "left", ...type.corpoCompacto, color: col.n800 }}
            >
              <Icon size={16} color={col.n500} /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export { MenuAdicionar };
