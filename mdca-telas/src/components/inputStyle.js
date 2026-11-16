import { col, type, radius } from "../design/tokens.js";

const inputStyle = (err) => ({
  height: 40, borderRadius: radius.r2, border: `1px solid ${err ? col.danger : col.n200}`,
  padding: "0 12px", ...type.corpo, color: col.n900, background: col.n0, outline: "none", width: "100%",
});

export { inputStyle };
