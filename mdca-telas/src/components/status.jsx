import { col, type, radius } from "../design/tokens.js";

const PERFIS = {
  financeiro: { label: "Financeiro", cor: col.g600 },
  administrativo: { label: "Administrativo", cor: col.info },
  psicologo: { label: "Psicólogo", cor: col.warning },
};

const STATUS_META = {
  "Pago": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recebido": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Aguardando NF": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Vencido": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
  "A pagar": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "A receber": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Em andamento": { bg: col.g50, text: col.g700, border: col.g100 },
  "Encerrado": { bg: col.n50, text: col.n600, border: col.n200 },
  "Concluído": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Agendado": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Pendente": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Aprovado": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recusado": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
};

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

export { PERFIS, Tag, PerfilTag };
