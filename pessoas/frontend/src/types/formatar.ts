/** Formata `AAAA-MM-DD` (data sem hora, vinda da API) como `DD/MM/AAAA`, sem passar por fuso. */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}
