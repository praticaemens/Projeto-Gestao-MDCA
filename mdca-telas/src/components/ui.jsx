import { Children } from "react";
import { AlertCircle } from "lucide-react";
import logoMdca from "../assets/logo.svg";
import { col, fx, type, sp, radius, shadow } from "../design/tokens.js";

function Logo({ variant = "full" }) {
  const mono = (
    <div style={{ width: 32, height: 32, borderRadius: radius.r2, background: col.g500, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ ...type.t3, color: fx.branco, fontFamily: "'Instrument Sans'" }}>M</span>
    </div>
  );
  if (variant === "mono") return mono;
  return <img src={logoMdca} alt="MDCA" width={137} height={50} style={{ display: "block" }} />;
}

function Button({ variant = "primario", icon: Icon, children, onClick, disabled, type: tipoBotao = "button", full, small, title, aria }) {
  const variants = {
    primario: { background: col.g600, color: fx.branco },
    secundario: { background: col.secSoft, color: col.n900, border: `1px solid ${col.n200}` },
    terciario: { background: col.g50, color: col.g700 },
    destrutivo: { background: col.dangerBg, color: col.danger, border: `1px solid ${col.dangerBorder}` },
  };
  return (
    <button
      type={tipoBotao} disabled={disabled} onClick={onClick} title={title} className="mdca-focus" {...aria}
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

function PageHeader({ title, subtitle, children }) {
  const temAcoes = Children.toArray(children).length > 0;
  if (!title && !temAcoes) return null;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
      {title && (
        <div>
          <h1 style={{ ...type.t1, color: col.n900, margin: 0 }}>{title}</h1>
          {subtitle && <p style={{ ...type.corpoCompacto, color: col.n500, margin: "4px 0 0" }}>{subtitle}</p>}
        </div>
      )}
      {temAcoes && <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap", marginLeft: "auto" }}>{children}</div>}
    </div>
  );
}

function Avatar({ nome, foto, size = 32, borda = 2 }) {
  const iniciais = nome.split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const base = { width: size, height: size, borderRadius: radius.pill, border: `${borda}px solid ${col.g400}`, flexShrink: 0, display: "block" };
  if (foto) return <img src={foto} alt={`Foto de ${nome}`} style={{ ...base, objectFit: "cover" }} />;
  return (
    <div aria-hidden="true" style={{ ...base, background: col.g100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <span style={{ ...type.legenda, fontSize: Math.max(11, Math.round(size * 0.36)), fontWeight: 600, color: col.g700 }}>{iniciais}</span>
    </div>
  );
}

function Saudacao({ nome }) {
  const primeiroNome = nome.trim().split(/\s+/)[0];
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <div>
      <h1 style={{ ...type.t1, color: col.n900, margin: 0 }}>Olá, {primeiroNome}</h1>
      <p style={{ ...type.corpoCompacto, color: col.n500, margin: "4px 0 0" }}>{data.charAt(0).toUpperCase() + data.slice(1)}</p>
    </div>
  );
}

function Card({ children, padding = 0 }) {
  return (
    <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s1, overflow: "hidden", padding }}>
      {children}
    </div>
  );
}

export { Logo, Button, Field, PageHeader, Avatar, Saudacao, Card };
