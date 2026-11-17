import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { col, radius, sp, shadow, type } from "../design/tokens.js";

function IndicatorCard({ label, value, delta, positive, hint, valueColor }) {
  return (
    <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4, display: "flex", flexDirection: "column", gap: sp.s2, boxShadow: shadow.s1 }}>
      <span style={{ ...type.rotulo, color: col.n500 }}>{label}</span>
      <span style={{ ...type.display, fontSize: 26, lineHeight: "32px", color: valueColor || col.n900 }}>{value}</span>
      {delta && (
        <span style={{ display: "flex", alignItems: "center", gap: 4, ...type.legenda, color: positive ? col.success : col.danger }}>
          {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} {delta}
        </span>
      )}
      {hint && <span style={{ ...type.legenda, color: col.n500 }}>{hint}</span>}
    </div>
  );
}

export { IndicatorCard };
