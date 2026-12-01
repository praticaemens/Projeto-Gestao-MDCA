import "./financeiro-home.css";
import "./financeiro-lancamento.css";
import "./financeiro-filtros.css";

export { NovoLancamentoModal } from "./NovoLancamentoModal.jsx";
export { SidePanelLancamento } from "./SidePanelLancamento.jsx";
/* `PainelFinanceiro` NAO sai daqui de proposito: ele e o unico que importa
   `recharts` (466 KB com o d3 junto, medido), e o App o carrega sob demanda
   com `lazy()`. Reexportar aqui traria tudo de volta para o pedaco inicial,
   e quem nunca abre o painel financeiro pagaria por ele. Para usar, importe
   direto de "./PainelFinanceiro.jsx". */
export { LancamentosScreen } from "./LancamentosScreen.jsx";
export { PrestacaoContasScreen } from "./PrestacaoContasScreen.jsx";
export { AuditoriaScreen } from "./AuditoriaScreen.jsx";
export { CategoriasScreen } from "./CategoriasScreen.jsx";
export { AcessosFinanceirosScreen } from "./AcessosFinanceirosScreen.jsx";
