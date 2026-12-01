import { useCallback, useEffect, useState } from "react";
import { obterTransparenciaPublica, listarMapeamentosPublicos, publicarTransparenciaAgora, removerMapeamentoPublico, salvarMapeamentoPublico } from "../../api/transparencia.js";
import { listarCategorias } from "../../api/financeiro.js";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { col, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";

const mesLegivel = (iso) => new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export function TransparenciaPublica({ podeAdministrar = false }) {
  const [meses, setMeses] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [categorias, setCategorias] = useState([]);
  const [mapeamentos, setMapeamentos] = useState([]);
  const [categoriaId, setCategoriaId] = useState("");
  const [rotulo, setRotulo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const recarregarPublico = useCallback(async () => {
    setCarregando(true);
    try {
      const dados = await obterTransparenciaPublica();
      setMeses(dados.meses ?? []);
      setErro("");
    } catch {
      setErro("Não foi possível carregar os dados públicos agora.");
    } finally {
      setCarregando(false);
    }
  }, []);

  const recarregarAdmin = useCallback(async () => {
    if (!podeAdministrar) return;
    try {
      const [listaCategorias, listaMapeamentos] = await Promise.all([listarCategorias(false), listarMapeamentosPublicos()]);
      setCategorias(listaCategorias.filter((c) => c.ativa && ["entrada", "saida"].includes(c.tipo)));
      setMapeamentos(listaMapeamentos);
    } catch (falha) {
      setErro(falha?.status === 403 ? "Apenas Administração pode editar os rótulos públicos." : "Não foi possível carregar as categorias públicas.");
    }
  }, [podeAdministrar]);

  useEffect(() => {
    let ativa = true;
    Promise.resolve().then(() => { if (ativa) recarregarPublico(); });
    return () => { ativa = false; };
  }, [recarregarPublico]);
  useEffect(() => {
    let ativa = true;
    Promise.resolve().then(() => { if (ativa) recarregarAdmin(); });
    return () => { ativa = false; };
  }, [recarregarAdmin]);

  async function gravarMapeamento() {
    if (!categoriaId || !rotulo.trim()) return;
    setSalvando(true);
    try {
      await salvarMapeamentoPublico(categoriaId, rotulo.trim());
      setCategoriaId(""); setRotulo("");
      await recarregarAdmin();
      setErro("");
    } catch (falha) {
      setErro(falha?.status === 403 ? "Apenas Administração pode editar os rótulos públicos." : falha.message || "Não foi possível salvar o rótulo.");
    } finally {
      setSalvando(false);
    }
  }

  async function remover(categoria) {
    setSalvando(true);
    try {
      await removerMapeamentoPublico(categoria.categoriaId);
      await recarregarAdmin();
    } catch (falha) {
      setErro(falha?.status === 403 ? "Apenas Administração pode editar os rótulos públicos." : falha.message || "Não foi possível remover o rótulo.");
    } finally {
      setSalvando(false);
    }
  }

  async function reprocessar() {
    setSalvando(true);
    try {
      await publicarTransparenciaAgora();
      await recarregarPublico();
      setErro("");
    } catch (falha) {
      setErro(falha?.status === 403 ? "Apenas Administração pode reprocessar a publicação." : falha.message || "A publicação foi mantida sem alterações.");
    } finally {
      setSalvando(false);
    }
  }

  const categoriasMapeadas = new Set(mapeamentos.map((m) => m.categoriaId));
  const disponiveis = categorias.filter((c) => !categoriasMapeadas.has(c.id));

  return (
    <main style={{ display: "grid", gap: sp.s4, padding: sp.s5, maxWidth: 1100, margin: "0 auto", width: "100%", color: col.n900 }}>
      <PageHeader title="Transparência financeira" subtitle="Entradas recebidas e despesas pagas, agrupadas por mês e por categoria pública." />
      {erro && <div role="alert" style={{ color: col.danger, ...type.corpo }}>{erro}</div>}
      {carregando ? <p role="status" style={{ ...type.corpo, color: col.n600 }}>Carregando publicação…</p> : meses.length === 0 ? <Card padding={sp.s4}><p style={{ ...type.corpo, color: col.n600 }}>Ainda não há meses publicados.</p></Card> : meses.map((mes) => (
        <Card key={mes.mes} padding={sp.s4}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: sp.s4, flexWrap: "wrap", alignItems: "baseline" }}>
            <h2 style={{ ...type.t3, color: col.n900, margin: 0, textTransform: "capitalize" }}>{mesLegivel(mes.mes)}</h2>
            <span style={{ ...type.legenda, color: col.n500 }}>Publicado em {new Date(mes.geradoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
          </div>
          <div style={{ overflowX: "auto", marginTop: sp.s3 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", ...type.corpoCompacto, color: col.n900 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                  <th scope="col" style={{ textAlign: "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Categoria pública</th>
                  <th scope="col" style={{ textAlign: "right", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Entradas recebidas</th>
                  <th scope="col" style={{ textAlign: "right", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>Despesas pagas</th>
                </tr>
              </thead>
              <tbody>{mes.categorias.map((linha) => <tr key={linha.rotuloPublico} style={{ borderTop: `1px solid ${col.n100}` }}>
                <th scope="row" style={{ textAlign: "left", padding: "10px 12px", fontWeight: 500, color: col.n900 }}>{linha.rotuloPublico}</th>
                <td style={{ textAlign: "right", padding: "10px 12px", ...type.numerico, color: col.n900 }}>{fmtBRL(linha.entradas)}</td>
                <td style={{ textAlign: "right", padding: "10px 12px", ...type.numerico, color: col.n900 }}>{fmtBRL(linha.saidas)}</td>
              </tr>)}</tbody>
              <tfoot>
                <tr style={{ borderTop: `2px solid ${col.n200}` }}>
                  <th scope="row" style={{ textAlign: "left", padding: "10px 12px", fontWeight: 600, color: col.n900 }}>Total do mês</th>
                  <td style={{ textAlign: "right", padding: "10px 12px", ...type.numerico, fontWeight: 600, color: col.n900 }}>{fmtBRL(mes.entradas)}</td>
                  <td style={{ textAlign: "right", padding: "10px 12px", ...type.numerico, fontWeight: 600, color: col.n900 }}>{fmtBRL(mes.saidas)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p style={{ ...type.legenda, color: col.n600, marginTop: sp.s3 }}>Saldo do mês: {fmtBRL(mes.saldo)}</p>
        </Card>
      ))}

      {podeAdministrar && <Card padding={sp.s4}>
        <h2 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s2}px 0` }}>Rótulos públicos por categoria</h2>
        <p style={{ ...type.corpoCompacto, color: col.n600, marginBottom: sp.s3 }}>Os nomes internos das categorias só aparecem na área administrativa. A publicação usa exclusivamente os rótulos aprovados.</p>
        <div style={{ display: "flex", gap: sp.s3, alignItems: "end", flexWrap: "wrap" }}>
          <Field label="Categoria financeira"><select aria-label="Categoria financeira" className="mdca-focus" style={inputStyle(false)} value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Selecione</option>{disponiveis.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select></Field>
          <Field label="Rótulo público"><input aria-label="Rótulo público" className="mdca-focus" style={inputStyle(false)} value={rotulo} maxLength={100} onChange={(e) => setRotulo(e.target.value)} /></Field>
          <Button onClick={gravarMapeamento} disabled={salvando || !categoriaId || !rotulo.trim()}>Salvar rótulo</Button>
          <Button variant="secundario" onClick={reprocessar} disabled={salvando}>Reprocessar publicação</Button>
        </div>
        {mapeamentos.length > 0 && (
          <ul aria-label="Categorias mapeadas" style={{ display: "grid", gap: sp.s2, paddingLeft: 20, marginTop: sp.s3, color: col.n900 }}>
            {mapeamentos.map((m) => <li key={m.categoriaId} style={{ ...type.corpoCompacto }}>
              {m.categoria} → <strong>{m.rotuloPublico}</strong>{" "}
              <Button small variant="secundario" disabled={salvando} onClick={() => remover(m)}>Remover</Button>
            </li>)}
          </ul>
        )}
      </Card>}
    </main>
  );
}
