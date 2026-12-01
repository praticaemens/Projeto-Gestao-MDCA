import { useEffect, useMemo, useState } from "react";
import { baixarCsvDoacoes, listarDoacoes } from "../../api/doacoes.js";

const vazio = { itens: [], total: 0, pagina: 1, tamanho: 50, totais: { quantidade: 0, valorTotal: 0 } };
const dinheiro = (valor) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(valor || 0));
const tipoDoador = {
  pessoa: "Pessoa", instituicao: "Instituição", anonimo: "Anônimo", nao_informado: "Não informado",
};

export function DoacoesScreen({ projetos = [] }) {
  const [filtros, setFiltros] = useState({ projeto: "", inicio: "", fim: "", doador: "", valorMinimo: "", valorMaximo: "", pagamento: "" });
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState(vazio);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const filtrosAtivos = useMemo(() => Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== "")), [filtros]);

  useEffect(() => {
    let ativa = true;
    listarDoacoes(filtrosAtivos, { pagina, tamanho: 50 }).then((resultado) => {
      if (!ativa) return;
      setDados(resultado);
      setErro("");
    }).catch((e) => {
      if (!ativa) return;
      setDados(vazio);
      setErro(e.status === 403 ? "Você não tem acesso às doações deste projeto." : e.message || "Não foi possível carregar as doações.");
    }).finally(() => ativa && setCarregando(false));
    return () => { ativa = false; };
  }, [filtrosAtivos, pagina]);

  function mudar(campo, valor) {
    setCarregando(true);
    setFiltros((atual) => ({ ...atual, [campo]: valor }));
    setPagina(1);
  }

  async function exportar() {
    setExportando(true);
    try {
      const blob = await baixarCsvDoacoes(filtrosAtivos);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "doacoes.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setErro("");
    } catch (e) {
      setErro(e.status === 403 ? "Você não tem acesso às doações deste projeto." : e.message || "Não foi possível exportar as doações.");
    } finally { setExportando(false); }
  }

  const inicioResultado = dados.total ? (pagina - 1) * dados.tamanho + 1 : 0;
  const fimResultado = Math.min(pagina * dados.tamanho, dados.total);
  return (
    <main aria-label="Doações" style={{ padding: 24, display: "grid", gap: 18 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div><h1 style={{ margin: 0 }}>Doações</h1><p style={{ margin: "6px 0 0", color: "#64748b" }}>Consulte entradas classificadas como doações e concilie os totais.</p></div>
        <button type="button" onClick={exportar} disabled={exportando || carregando} aria-label="Exportar doações CSV">{exportando ? "Exportando…" : "Exportar CSV"}</button>
      </header>

      <section aria-label="Filtros de doações" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, padding: 16, border: "1px solid #dbe2e8", borderRadius: 8 }}>
        <label>Projeto<select aria-label="Filtrar por projeto" value={filtros.projeto} onChange={(e) => mudar("projeto", e.target.value)}><option value="">Todos os projetos</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label>Data inicial<input aria-label="Data inicial" type="date" value={filtros.inicio} onChange={(e) => mudar("inicio", e.target.value)} /></label>
        <label>Data final<input aria-label="Data final" type="date" value={filtros.fim} onChange={(e) => mudar("fim", e.target.value)} /></label>
        <label>Doador<select aria-label="Filtrar por doador" value={filtros.doador} onChange={(e) => mudar("doador", e.target.value)}><option value="">Todos</option><option value="pessoa">Pessoa</option><option value="instituicao">Instituição</option><option value="anonimo">Anônimo</option><option value="nao_informado">Não informado</option></select></label>
        <label>Valor mínimo<input aria-label="Valor mínimo" type="number" min="0" step="0.01" value={filtros.valorMinimo} onChange={(e) => mudar("valorMinimo", e.target.value)} /></label>
        <label>Valor máximo<input aria-label="Valor máximo" type="number" min="0" step="0.01" value={filtros.valorMaximo} onChange={(e) => mudar("valorMaximo", e.target.value)} /></label>
        <label>Pagamento<select aria-label="Filtrar por pagamento" value={filtros.pagamento} onChange={(e) => mudar("pagamento", e.target.value)}><option value="">Todas as formas</option><option>PIX</option><option>Boleto</option><option>Transferência</option><option>Cartão de crédito</option><option>Cartão de débito</option><option>Dinheiro</option><option>Cheque</option><option>Outra</option></select></label>
        <button type="button" onClick={() => { setCarregando(true); setFiltros({ projeto: "", inicio: "", fim: "", doador: "", valorMinimo: "", valorMaximo: "", pagamento: "" }); setPagina(1); }}>Limpar filtros</button>
      </section>

      <section aria-label="Totais da seleção" style={{ display: "flex", gap: 28, flexWrap: "wrap", padding: 16, background: "#f8fafc", borderRadius: 8 }}>
        <div><span style={{ display: "block", color: "#64748b" }}>Total da seleção</span><strong>{dinheiro(dados.totais?.valorTotal)}</strong></div>
        <div><span style={{ display: "block", color: "#64748b" }}>Doações selecionadas</span><strong>{dados.totais?.quantidade ?? 0}</strong></div>
      </section>

      {erro && <div role="alert">{erro}</div>}
      <div aria-live="polite">{carregando ? "Carregando doações…" : `${inicioResultado}–${fimResultado} de ${dados.total}`}</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Data", "Descrição", "Categoria", "Tipo de doador", "Doador", "Pagamento", "Valor"].map((t) => <th key={t} scope="col" style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #dbe2e8" }}>{t}</th>)}</tr></thead>
          <tbody>{dados.itens.map((d) => <tr key={d.id}>
            <td style={{ padding: 10 }}>{new Date(`${d.data}T00:00:00`).toLocaleDateString("pt-BR")}</td><td style={{ padding: 10 }}>{d.descricao}</td><td style={{ padding: 10 }}>{d.categoria}</td>
            <td style={{ padding: 10 }}>{tipoDoador[d.tipoDoador] || "Não informado"}</td><td style={{ padding: 10 }}>{d.nomeDoador || (d.tipoDoador === "anonimo" ? "Anônimo" : "—")}</td>
            <td style={{ padding: 10 }}>{d.pagamento}</td><td style={{ padding: 10 }}>{dinheiro(d.valor)}</td>
          </tr>)}{!carregando && dados.itens.length === 0 && <tr><td colSpan="7" style={{ padding: 18, textAlign: "center" }}>Nenhuma doação encontrada.</td></tr>}</tbody>
        </table>
      </div>
      <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button type="button" disabled={pagina <= 1 || carregando} onClick={() => { setCarregando(true); setPagina((p) => p - 1); }}>Anterior</button><span>Página {pagina} de {Math.max(1, Math.ceil(dados.total / dados.tamanho))}</span><button type="button" disabled={fimResultado >= dados.total || carregando} onClick={() => { setCarregando(true); setPagina((p) => p + 1); }}>Próxima</button>
      </footer>
    </main>
  );
}
