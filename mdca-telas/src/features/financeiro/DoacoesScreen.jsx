import { useCallback, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { baixarCsvDoacoes, listarDoacoes } from "../../api/doacoes.js";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { ErrorBanner } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { col, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";

const vazio = { itens: [], total: 0, pagina: 1, tamanho: 50, totais: { quantidade: 0, valorTotal: 0 } };
const filtrosVazios = () => ({ projeto: "", inicio: "", fim: "", doador: "", valorMinimo: "", valorMaximo: "", pagamento: "" });
const tipoDoador = {
  pessoa: "Pessoa", instituicao: "Instituição", anonimo: "Anônimo", nao_informado: "Não informado",
};

export function DoacoesScreen({ projetos = [] }) {
  const [filtros, setFiltros] = useState(filtrosVazios);
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState(vazio);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const filtrosAtivos = useMemo(() => Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== "")), [filtros]);

  const consultar = useCallback((sinal = { ativa: true }) => {
    setCarregando(true);
    listarDoacoes(filtrosAtivos, { pagina, tamanho: 50 }).then((resultado) => {
      if (!sinal.ativa) return;
      setDados(resultado);
      setErro("");
    }).catch((e) => {
      if (!sinal.ativa) return;
      setDados(vazio);
      setErro(e.status === 403 ? "Você não tem acesso às doações deste projeto." : e.message || "Não foi possível carregar as doações.");
    }).finally(() => sinal.ativa && setCarregando(false));
  }, [filtrosAtivos, pagina]);

  useEffect(() => {
    const sinal = { ativa: true };
    // oxlint-disable-next-line react/set-state-in-effect
    consultar(sinal);
    return () => { sinal.ativa = false; };
  }, [consultar]);

  function mudar(campo, valor) {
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
  const totalPaginas = Math.max(1, Math.ceil(dados.total / dados.tamanho));

  return (
    <main aria-label="Doações" style={{ padding: sp.s5, display: "grid", gap: sp.s4 }}>
      <PageHeader title="Doações" subtitle="Consulte entradas classificadas como doações e concilie os totais.">
        <Button
          variant="secundario"
          icon={Download}
          onClick={exportar}
          disabled={exportando || carregando}
          aria={{ "aria-label": "Exportar doações CSV" }}
        >
          {exportando ? "Exportando…" : "Exportar CSV"}
        </Button>
      </PageHeader>

      <Card padding={sp.s4}>
        <section aria-label="Filtros de doações" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: sp.s3, alignItems: "end" }}>
          <Field label="Projeto">
            <select aria-label="Filtrar por projeto" className="mdca-focus" style={inputStyle(false)} value={filtros.projeto} onChange={(e) => mudar("projeto", e.target.value)}>
              <option value="">Todos os projetos</option>
              {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Field>
          <Field label="Data inicial">
            <input aria-label="Data inicial" className="mdca-focus" style={inputStyle(false)} type="date" value={filtros.inicio} onChange={(e) => mudar("inicio", e.target.value)} />
          </Field>
          <Field label="Data final">
            <input aria-label="Data final" className="mdca-focus" style={inputStyle(false)} type="date" value={filtros.fim} onChange={(e) => mudar("fim", e.target.value)} />
          </Field>
          <Field label="Doador">
            <select aria-label="Filtrar por doador" className="mdca-focus" style={inputStyle(false)} value={filtros.doador} onChange={(e) => mudar("doador", e.target.value)}>
              <option value="">Todos</option>
              <option value="pessoa">Pessoa</option>
              <option value="instituicao">Instituição</option>
              <option value="anonimo">Anônimo</option>
              <option value="nao_informado">Não informado</option>
            </select>
          </Field>
          <Field label="Valor mínimo">
            <input aria-label="Valor mínimo" className="mdca-focus" style={inputStyle(false)} type="number" min="0" step="0.01" value={filtros.valorMinimo} onChange={(e) => mudar("valorMinimo", e.target.value)} />
          </Field>
          <Field label="Valor máximo">
            <input aria-label="Valor máximo" className="mdca-focus" style={inputStyle(false)} type="number" min="0" step="0.01" value={filtros.valorMaximo} onChange={(e) => mudar("valorMaximo", e.target.value)} />
          </Field>
          <Field label="Pagamento">
            <select aria-label="Filtrar por pagamento" className="mdca-focus" style={inputStyle(false)} value={filtros.pagamento} onChange={(e) => mudar("pagamento", e.target.value)}>
              <option value="">Todas as formas</option>
              <option>PIX</option>
              <option>Boleto</option>
              <option>Transferência</option>
              <option>Cartão de crédito</option>
              <option>Cartão de débito</option>
              <option>Dinheiro</option>
              <option>Cheque</option>
              <option>Outra</option>
            </select>
          </Field>
          <div style={{ display: "flex", alignItems: "end" }}>
            <Button variant="secundario" onClick={() => { setFiltros(filtrosVazios()); setPagina(1); }}>Limpar filtros</Button>
          </div>
        </section>
      </Card>

      <section aria-label="Totais da seleção" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Total da seleção" value={fmtBRL(dados.totais?.valorTotal)} />
        <IndicatorCard label="Doações selecionadas" value={String(dados.totais?.quantidade ?? 0)} />
      </section>

      {erro && (
        <div role="alert">
          <ErrorBanner message={erro} onRetry={() => consultar()} />
        </div>
      )}

      <Card>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                {["Data", "Descrição", "Categoria", "Tipo de doador", "Doador", "Pagamento", "Valor"].map((t) => (
                  <th key={t} scope="col" style={{ textAlign: t === "Valor" ? "right" : "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dados.itens.map((d) => (
                <tr key={d.id} style={{ borderTop: `1px solid ${col.n100}` }}>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600, whiteSpace: "nowrap" }}>{new Date(`${d.data}T00:00:00`).toLocaleDateString("pt-BR")}</td>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n900 }}>{d.descricao}</td>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600 }}>{d.categoria}</td>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n700 }}>{tipoDoador[d.tipoDoador] || "Não informado"}</td>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n900 }}>{d.nomeDoador || (d.tipoDoador === "anonimo" ? "Anônimo" : "—")}</td>
                  <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600 }}>{d.pagamento}</td>
                  <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico, color: col.n900 }}>{fmtBRL(d.valor)}</td>
                </tr>
              ))}
              {!carregando && dados.itens.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ padding: sp.s5, textAlign: "center", ...type.corpoCompacto, color: col.n500 }}>Nenhuma doação encontrada.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: sp.s3, padding: `${sp.s3}px ${sp.s4}px`, borderTop: `1px solid ${col.n100}` }}>
          <span aria-live="polite" style={{ ...type.corpoCompacto, color: col.n600 }}>
            {carregando ? "Carregando doações…" : `${inicioResultado}–${fimResultado} de ${dados.total}`}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
            <Button small variant="secundario" disabled={pagina <= 1 || carregando} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
            <span style={{ ...type.legenda, color: col.n600 }}>Página {pagina} de {totalPaginas}</span>
            <Button small variant="secundario" disabled={fimResultado >= dados.total || carregando} onClick={() => setPagina((p) => p + 1)}>Próxima</Button>
          </div>
        </footer>
      </Card>
    </main>
  );
}
