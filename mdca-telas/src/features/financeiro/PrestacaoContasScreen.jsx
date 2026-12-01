import { useState } from "react";
import { Printer } from "lucide-react";
import { col, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { exportCSV } from "../../lib/csv.js";
import { inputStyle } from "../../components/inputStyle.js";
import { PageHeader, Card, Button } from "../../components/ui.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { agruparPorRubrica } from "./modelo.js";
import "./prestacao-contas.css";

const moedaAbsoluta = (valor) => fmtBRL(Math.abs(Number(valor) || 0));
const mesPorExtenso = (mes) => {
  if (!mes) return "";
  const [ano, numeroMes] = mes.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(ano, numeroMes - 1, 1));
};

function PrestacaoContasScreen({ lancamentos, relatorio, estado = "ok", onTentarNovamente, permitido, textoSemAcesso, onToast, mes, onMudarMes, onVoltarHome, onSolicitar, solicitado }) {
  const [busca, setBusca] = useState("");
  if (!permitido) {
    return (
      <div className="prestacao-contas" style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1200, margin: "0 auto" }}>
        <PageHeader title="Prestação de contas" />
        <Card>
          <RestrictedState texto={textoSemAcesso || "Este relatório é restrito à coordenação administrativa. Solicite acesso a quem administra o portal."} onRequestAccess={onSolicitar} requested={solicitado} />
          {onVoltarHome && <div style={{ padding: `0 ${sp.s5}px ${sp.s5}px` }}><Button variant="secundario" onClick={onVoltarHome}>Voltar à Home financeira</Button></div>}
        </Card>
      </div>
    );
  }

  const mensal = Boolean(relatorio && Object.hasOwn(relatorio, "pendenciasNF"));
  const itensBrutos = mensal ? relatorio.itens : (relatorio?.itens || agruparPorRubrica(lancamentos));
  const pendenciasBrutas = mensal ? relatorio.pendenciasNF : [];
  const cabecalhos = mensal ? ["Rubrica", "Tipo", "Registros", "Realizados", "Previstos", "Vencidos", "Total"] : ["Rubrica", "Registros", "Total"];
  const consulta = busca.trim().toLocaleLowerCase("pt-BR");
  const itens = itensBrutos.filter((item) => !consulta || `${item.rubrica} ${item.tipo}`.toLocaleLowerCase("pt-BR").includes(consulta));
  const pendencias = pendenciasBrutas.filter((item) => !consulta || `${item.rubrica} ${item.descricao} ${item.status}`.toLocaleLowerCase("pt-BR").includes(consulta));

  function exportar() {
    const colunas = [
      { key: "periodo", label: "Período" }, { key: "secao", label: "Seção" }, { key: "rubrica", label: "Rubrica / lançamento" },
      { key: "tipo", label: "Tipo" }, { key: "registros", label: "Registros" }, { key: "realizados", label: "Realizados (R$)" },
      { key: "previstos", label: "Previstos (R$)" }, { key: "vencidos", label: "Vencidos (R$)" }, { key: "total", label: "Total (R$)" }, { key: "status", label: "Situação" },
    ];
    const linhas = [
      { periodo: mes, secao: "Resumo", rubrica: "Totais do mês", tipo: "", registros: "", realizados: relatorio.realizados, previstos: relatorio.previstos, vencidos: relatorio.vencidos, total: relatorio.resultado, status: `Entradas ${relatorio.totalEntradas}; saídas ${Math.abs(relatorio.totalSaidas)}; resultado ${relatorio.resultado}` },
      ...itens.map((item) => ({ periodo: mes, secao: "Rubrica", ...item, status: "" })),
      ...pendencias.map((item) => ({ periodo: mes, secao: "Pendência de NF — sem comprovante", rubrica: item.descricao || item.rubrica, tipo: item.tipo, registros: 1, realizados: "", previstos: "", vencidos: "", total: item.valor, status: item.status })),
    ];
    exportCSV(linhas, colunas, "prestacao-mensal.csv");
    onToast?.("Exportação da prestação iniciada.");
  }

  return (
    <div className="prestacao-contas" style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1200, margin: "0 auto" }}>
      <header className="prestacao-contas-cabecalho">
        <PageHeader title="Prestação de contas" subtitle={mensal ? `Fechamento de ${mesPorExtenso(mes)}` : undefined} />
        <div className="prestacao-contas-controles">
          <label className="prestacao-contas-mes">Mês <input aria-label="Mês da prestação" type="month" value={mes || ""} onChange={(evento) => onMudarMes?.(evento.target.value)} /></label>
          <Button variant="secundario" icon={Printer} onClick={() => window.print()}>Imprimir</Button>
        </div>
      </header>
      {estado === "erro" && <ErrorBanner message="Não foi possível carregar a prestação de contas." onRetry={onTentarNovamente} />}
      {mensal && (
        <section className="prestacao-contas-resumo" aria-label="Totais do mês">
          <IndicatorCard label="Entradas" value={moedaAbsoluta(relatorio.totalEntradas)} />
          <IndicatorCard label="Saídas" value={moedaAbsoluta(relatorio.totalSaidas)} />
          <IndicatorCard label="Resultado" value={fmtBRL(relatorio.resultado)} valueColor={relatorio.resultado < 0 ? col.danger : col.g700} />
          <div className="prestacao-contas-movimentacao">
            <span className="prestacao-contas-movimentacao-rotulo">Movimentação</span>
            <div className="prestacao-contas-subindicadores">
              <div className="prestacao-contas-subindicador-linha">
                <small>Realizados</small>
                <strong>{fmtBRL(relatorio.realizados)}</strong>
              </div>
              <div className="prestacao-contas-subindicador-linha">
                <small>Previstos</small>
                <strong>{fmtBRL(relatorio.previstos)}</strong>
              </div>
              <div className="prestacao-contas-subindicador-linha">
                <small>Vencidos</small>
                <strong className={relatorio.vencidos < 0 ? "negativo" : ""}>{fmtBRL(relatorio.vencidos)}</strong>
              </div>
            </div>
          </div>
        </section>
      )}
      <label className="prestacao-contas-busca">Buscar rubrica ou lançamento
        <input className="mdca-focus" aria-label="Buscar rubrica ou lançamento" value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar na prestação" style={inputStyle(false)} />
      </label>
      <section className="prestacao-contas-tabela" aria-label="Rubricas">
        <Card>
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Rubricas da prestação mensal" style={{ width: "100%", borderCollapse: "collapse", minWidth: mensal ? 720 : 420 }}>
              <thead><tr>{cabecalhos.map((titulo) => <th key={titulo}>{titulo}</th>)}</tr></thead>
              <tbody>
                {estado === "carregando" ? <tr><td colSpan={cabecalhos.length} role="status">Carregando prestação do mês…</td></tr> : itens.map((item) => (
                  <tr key={`${item.tipo}-${item.rubrica}`}>
                    {mensal ? <><td>{item.rubrica}</td><td>{item.tipo}</td><td className="prestacao-contas-num">{item.registros}</td>
                      <td className="prestacao-contas-num">{fmtBRL(item.realizados ?? 0)}</td><td className="prestacao-contas-num">{fmtBRL(item.previstos ?? 0)}</td><td className="prestacao-contas-num">{fmtBRL(item.vencidos ?? 0)}</td><td className="prestacao-contas-num">{fmtBRL(item.total)}</td></>
                      : <><td>{item.rubrica}</td><td className="prestacao-contas-num">{item.registros}</td><td className="prestacao-contas-num">{fmtBRL(item.total)}</td></>}
                  </tr>
                ))}
                {estado !== "carregando" && itens.length === 0 && <tr><td colSpan={cabecalhos.length}>{consulta ? "Nada corresponde à busca." : "Nenhuma rubrica movimentada no período."}</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
      {mensal && (
        <section className="prestacao-contas-pendencias" aria-labelledby="titulo-pendencias-nf">
          <h2 id="titulo-pendencias-nf" style={{ ...type.t3, color: col.n900, margin: 0 }}>Pendências de NF ({pendencias.length})</h2>
          <p className="prestacao-contas-pendencias-ajuda">Saídas sem comprovante anexado, identificadas automaticamente.</p>
          <Card>
            {pendencias.length ? <div style={{ overflowX: "auto" }}><table aria-label="Pendências de NF sem comprovante" style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
              <thead><tr>{["Lançamento", "Rubrica", "Status", "Valor"].map((titulo) => <th key={titulo}>{titulo}</th>)}</tr></thead>
              <tbody>{pendencias.map((item) => <tr key={item.id}><td>{item.descricao}</td><td>{item.rubrica}</td><td>{item.status}</td><td className="prestacao-contas-num">{moedaAbsoluta(item.valor)}</td></tr>)}</tbody>
            </table></div> : <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0, padding: sp.s4 }}>{consulta ? "Nenhum lançamento sem comprovante corresponde à busca." : "Todas as saídas do mês têm comprovante anexado."}</p>}
          </Card>
        </section>
      )}
      <div className="prestacao-contas-exportar"><Button variant="secundario" onClick={exportar} disabled={!mensal || estado === "carregando"}>Exportar CSV</Button></div>
    </div>
  );
}

export { PrestacaoContasScreen };
