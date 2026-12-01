const formatarNumeroBRL = (v) => Math.abs(Number(v || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtBRL = (v) => {
  const n = Number(v || 0);
  return `R$ ${n < 0 ? "-" : ""}${formatarNumeroBRL(n)}`;
};

export const fmtBRLSinal = (v) => {
  const n = Number(v || 0);
  if (n === 0) return `R$ ${formatarNumeroBRL(0)}`;
  return `R$ ${n < 0 ? "-" : "+"}${formatarNumeroBRL(n)}`;
};
