function idadeDe(nascimentoIso, ref = new Date()) {
  if (!nascimentoIso) return null;
  const [a, m, d] = nascimentoIso.split("-").map(Number);
  const mesAtual = ref.getMonth() + 1;
  return ref.getFullYear() - a - (mesAtual < m || (mesAtual === m && ref.getDate() < d) ? 1 : 0);
}

export { idadeDe };
