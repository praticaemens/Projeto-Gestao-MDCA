import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { baixarRelatorioPatrimonio, consultarPatrimonio } from "../../api/patrimonio.js";
import { Card, PageHeader, Button } from "../../components/ui.jsx";
import { col, type, sp } from "../../design/tokens.js";

const hojeISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
};
const moeda = (valor) => Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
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

  return <section style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
    <PageHeader title="Composição patrimonial" subtitle="Consulta histórica pelo valor de aquisição dos bens permanentes, sem depreciação." />
    <Card padding={sp.s4}>
      <div style={{ display: "flex", gap: sp.s4, alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, ...type.corpoCompacto, color: col.n700 }}>
          Data de referência
          <input aria-label="Data de referência" type="date" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, ...type.corpoCompacto, color: col.n700 }}>
          Projeto
          <select aria-label="Projeto do patrimônio" value={projeto} onChange={(e) => setProjeto(e.target.value)}>
            <option value="todos">Todos autorizados</option>
            <option value="geral">Financeiro geral</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <Button variant="secundario" icon={RefreshCw} disabled={carregando} onClick={consultar}>Atualizar</Button>
        <div style={{ display: "flex", gap: sp.s2, marginLeft: "auto" }}>
          <Button variant="secundario" icon={FileText} disabled={!relatorio || !!baixando} onClick={() => baixar("pdf")}>{baixando === "pdf" ? "Gerando…" : "PDF"}</Button>
          <Button variant="secundario" icon={FileSpreadsheet} disabled={!relatorio || !!baixando} onClick={() => baixar("xlsx")}>{baixando === "xlsx" ? "Gerando…" : "XLSX"}</Button>
        </div>
      </div>
    </Card>
    {carregando && <p role="status">Consultando patrimônio…</p>}
    {erro && <p role="alert" style={{ color: col.danger }}>{erro}</p>}
    {relatorio && <>
      <Card padding={sp.s4}>
        <p style={{ ...type.legenda, color: col.n500, marginTop: 0 }}>Referência em {dataBR(relatorio.referencia)} · Gerado em {relatorio.geradoEm ? new Date(relatorio.geradoEm).toLocaleString("pt-BR") : "—"}</p>
        <div style={{ display: "flex", gap: sp.s5, flexWrap: "wrap" }}>
          <div><span style={{ ...type.legenda, color: col.n500 }}>Saldo financeiro realizado</span><div style={{ ...type.t2, color: col.n900 }}>{moeda(relatorio.saldoContas)}</div></div>
          <div><span style={{ ...type.legenda, color: col.n500 }}>Bens permanentes · valor de aquisição</span><div style={{ ...type.t2, color: col.n900 }}>{moeda(relatorio.valorItensPermanentesAquisicao)}</div></div>
          <div><span style={{ ...type.legenda, color: col.n500 }}>Patrimônio total</span><div style={{ ...type.t2, color: col.g700 }}>{moeda(relatorio.patrimonioTotal)}</div></div>
        </div>
      </Card>
      <Card>
        <h2 style={{ ...type.t3, color: col.n900, padding: `${sp.s3}px ${sp.s4}px`, margin: 0 }}>Bens permanentes ativos na referência</h2>
        <div style={{ overflowX: "auto" }}><table aria-label="Bens na composição patrimonial" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Bem", "Categoria", "Quantidade", "Aquisição", "Valor total"].map((h) => <th key={h} style={{ textAlign: "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>{h}</th>)}</tr></thead>
          <tbody>{relatorio.itens.map((item) => <tr key={item.id}>
            <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{item.nome}</td>
            <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{item.categoria}</td>
            <td style={{ padding: "10px 12px", ...type.numerico }}>{item.quantidade}</td>
            <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{dataBR(item.dataAquisicao)}</td>
            <td style={{ padding: "10px 12px", ...type.numerico }}>{moeda(item.valorTotal)}</td>
          </tr>)}</tbody>
        </table></div>
      </Card>
      <Card>
        <h2 style={{ ...type.t3, color: col.n900, padding: `${sp.s3}px ${sp.s4}px`, margin: 0 }}>Saldos financeiros realizados</h2>
        <div style={{ overflowX: "auto" }}><table aria-label="Saldos financeiros" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={{ textAlign: "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Conta</th><th style={{ textAlign: "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Saldo</th></tr></thead>
          <tbody>{relatorio.saldos.map((saldo) => <tr key={saldo.contaId}><td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{saldo.conta}</td><td style={{ padding: "10px 12px", ...type.numerico }}>{moeda(saldo.saldo)}</td></tr>)}</tbody>
        </table></div>
      </Card>
    </>}
  </section>;
}
