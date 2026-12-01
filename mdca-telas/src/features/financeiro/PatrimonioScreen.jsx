import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { baixarRelatorioPatrimonio, consultarPatrimonio } from "../../api/patrimonio.js";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { ErrorBanner } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { col, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";

const hojeISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
};
const dataBR = (valor) => valor ? new Date(`${valor}T12:00:00`).toLocaleDateString("pt-BR") : "—";

export function PatrimonioScreen({ projetos = [] }) {
  const [referencia, setReferencia] = useState(hojeISO);
  const [projeto, setProjeto] = useState("todos");
  const [relatorio, setRelatorio] = useState(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [baixando, setBaixando] = useState("");

  async function consultar() {
    setCarregando(true);
    setErro("");
    try {
      const dados = await consultarPatrimonio({ referencia, projeto });
      setRelatorio(dados);
    } catch (e) {
      setRelatorio(null);
      setErro(e.status === 403 ? "Você não tem acesso a esse projeto." : e.message || "Não foi possível consultar o patrimônio.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativa = true;
    consultarPatrimonio({ referencia, projeto }).then((dados) => {
      if (ativa) { setRelatorio(dados); setErro(""); }
    }).catch((e) => {
      if (!ativa) return;
      setRelatorio(null);
      setErro(e.status === 403 ? "Você não tem acesso a esse projeto." : e.message || "Não foi possível consultar o patrimônio.");
    }).finally(() => { if (ativa) setCarregando(false); });
    return () => { ativa = false; };
  }, [referencia, projeto]);

  async function baixar(formato) {
    setBaixando(formato);
    setErro("");
    try {
      const arquivo = await baixarRelatorioPatrimonio(formato, { referencia, projeto });
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = `patrimonio-${referencia}.${formato}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErro(e.status === 403 ? "Você não tem acesso a esse projeto." : e.message || "Não foi possível gerar o arquivo.");
    } finally {
      setBaixando("");
    }
  }

  return (
    <section style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Composição patrimonial" subtitle="Consulta histórica pelo valor de aquisição dos bens permanentes, sem depreciação.">
        <Button variant="secundario" icon={FileText} disabled={!relatorio || !!baixando} onClick={() => baixar("pdf")}>{baixando === "pdf" ? "Gerando…" : "PDF"}</Button>
        <Button variant="secundario" icon={FileSpreadsheet} disabled={!relatorio || !!baixando} onClick={() => baixar("xlsx")}>{baixando === "xlsx" ? "Gerando…" : "XLSX"}</Button>
      </PageHeader>
      <Card padding={sp.s4}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: sp.s3, alignItems: "end" }}>
          <Field label="Data de referência">
            <input aria-label="Data de referência" className="mdca-focus" style={inputStyle(false)} type="date" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
          </Field>
          <Field label="Projeto">
            <select aria-label="Projeto do patrimônio" className="mdca-focus" style={inputStyle(false)} value={projeto} onChange={(e) => setProjeto(e.target.value)}>
              <option value="todos">Todos autorizados</option>
              <option value="geral">Financeiro geral</option>
              {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Field>
          <div style={{ display: "flex", alignItems: "end" }}>
            <Button variant="secundario" icon={RefreshCw} disabled={carregando} onClick={consultar}>Atualizar</Button>
          </div>
        </div>
      </Card>
      {carregando && <p role="status" style={{ ...type.corpoCompacto, color: col.n600 }}>Consultando patrimônio…</p>}
      {erro && (
        <div role="alert">
          <ErrorBanner message={erro} onRetry={consultar} />
        </div>
      )}
      {relatorio && <>
        <p style={{ ...type.legenda, color: col.n500, margin: 0 }}>
          Referência em {dataBR(relatorio.referencia)} · Gerado em {relatorio.geradoEm ? new Date(relatorio.geradoEm).toLocaleString("pt-BR") : "—"}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: sp.s4 }}>
          <IndicatorCard label="Saldo financeiro realizado" value={fmtBRL(relatorio.saldoContas)} />
          <IndicatorCard label="Bens permanentes · valor de aquisição" value={fmtBRL(relatorio.valorItensPermanentesAquisicao)} />
          <IndicatorCard label="Patrimônio total" value={fmtBRL(relatorio.patrimonioTotal)} />
        </div>
        <Card>
          <h2 style={{ ...type.t3, color: col.n900, padding: `${sp.s3}px ${sp.s4}px`, margin: 0, borderBottom: `1px solid ${col.n100}` }}>Bens permanentes ativos na referência</h2>
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Bens na composição patrimonial" style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                  {["Bem", "Categoria", "Quantidade", "Aquisição", "Valor total"].map((h) => (
                    <th key={h} scope="col" style={{ textAlign: h === "Quantidade" || h === "Valor total" ? "right" : "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {relatorio.itens.map((item) => (
                  <tr key={item.id} style={{ borderTop: `1px solid ${col.n100}` }}>
                    <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n900 }}>{item.nome}</td>
                    <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600 }}>{item.categoria}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico, color: col.n900 }}>{item.quantidade}</td>
                    <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600 }}>{dataBR(item.dataAquisicao)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico, color: col.n900 }}>{fmtBRL(item.valorTotal)}</td>
                  </tr>
                ))}
                {relatorio.itens.length === 0 && (
                  <tr>
                    <td colSpan="5" style={{ padding: sp.s5, textAlign: "center", ...type.corpoCompacto, color: col.n500 }}>Nenhum bem permanente ativo na data de referência.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <h2 style={{ ...type.t3, color: col.n900, padding: `${sp.s3}px ${sp.s4}px`, margin: 0, borderBottom: `1px solid ${col.n100}` }}>Saldos financeiros realizados</h2>
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Saldos financeiros" style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                  <th scope="col" style={{ textAlign: "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Conta</th>
                  <th scope="col" style={{ textAlign: "right", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {relatorio.saldos.map((saldo) => (
                  <tr key={saldo.contaId} style={{ borderTop: `1px solid ${col.n100}` }}>
                    <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n900 }}>{saldo.conta}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico, color: saldo.saldo < 0 ? col.danger : col.n900 }}>{fmtBRL(saldo.saldo)}</td>
                  </tr>
                ))}
                {relatorio.saldos.length === 0 && (
                  <tr>
                    <td colSpan="2" style={{ padding: sp.s5, textAlign: "center", ...type.corpoCompacto, color: col.n500 }}>Nenhuma conta financeira com saldo na referência.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </>}
    </section>
  );
}
