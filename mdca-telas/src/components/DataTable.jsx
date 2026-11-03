import { useState, useMemo, useContext } from "react";
import { Search, Filter, Download, ChevronUp, ChevronDown } from "lucide-react";
import { col, type, sp, radius, shadow } from "../design/tokens.js";
import { exportCSV } from "../lib/csv.js";
import { DensityContext } from "./DensityContext.js";
import { usePopoverClose } from "./usePopoverClose.js";
import { Button, Card } from "./ui.jsx";
import { inputStyle } from "./inputStyle.js";
import { EmptyState } from "./feedback.jsx";

function FilterPopover({ opcoes, selecionados, onToggle, onLimpar, titulo }) {
  return (
    <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 40, padding: sp.s3 }}>
      <div style={{ ...type.rotulo, color: col.n500, padding: "4px 8px" }}>{titulo}</div>
      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {opcoes.map((o) => (
          <label key={o} style={{ display: "flex", alignItems: "center", gap: sp.s2, padding: "6px 8px", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
            <input type="checkbox" checked={selecionados.includes(o)} onChange={() => onToggle(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {selecionados.length > 0 && (
        <button className="mdca-focus" onClick={onLimpar} style={{ width: "100%", background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.legenda, fontWeight: 500, textAlign: "left", padding: "6px 8px" }}>Limpar filtro</button>
      )}
    </div>
  );
}

function DataTable({
  columns, rows, getId = (r) => r.id, onRowClick, selectable, loading,
  searchPlaceholder = "Buscar", searchKeys, filtro, emptyPrimeiro, onEmptyAction, emptyActionLabel,
  toolbarExtra, exportName, onExport, onToast, footerLabel = "registros", pageSize,
}) {
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState([]);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const [filtroValores, setFiltroValores] = useState([]);
  const [pagina, setPagina] = useState(1);
  const filtroRef = usePopoverClose(filtroAberto, () => setFiltroAberto(false));
  const { density } = useContext(DensityContext);
  const cellPad = density === "compacta" ? "6px 12px" : "10px 12px";

  const filtradas = useMemo(() => {
    let out = rows;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      out = out.filter((r) => (searchKeys || columns.map((c) => c.key)).some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
    }
    if (filtro && filtroValores.length) out = out.filter((r) => filtroValores.includes(filtro.valor(r)));
    if (sort.key) {
      const cdef = columns.find((c) => c.key === sort.key);
      out = [...out].sort((a, b) => {
        const va = cdef.sortValue ? cdef.sortValue(a) : a[sort.key];
        const vb = cdef.sortValue ? cdef.sortValue(b) : b[sort.key];
        if (typeof va === "number" && typeof vb === "number") return sort.dir === "asc" ? va - vb : vb - va;
        return sort.dir === "asc"
          ? String(va).localeCompare(String(vb), "pt-BR")
          : String(vb).localeCompare(String(va), "pt-BR");
      });
    }
    return out;
  }, [rows, busca, sort, filtroValores, columns, filtro, searchKeys]);

  const temFiltro = busca || filtroValores.length > 0;
  const paginas = pageSize ? Math.max(1, Math.ceil(filtradas.length / pageSize)) : 1;
  const paginaAtual = Math.min(pagina, paginas);
  const visiveis = pageSize ? filtradas.slice((paginaAtual - 1) * pageSize, paginaAtual * pageSize) : filtradas;

  function ordenar(key) {
    setPagina(1);
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  function toggleSel(id) {
    setSelecionados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s3 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, flexWrap: "wrap" }}>
        <div style={{ position: "relative", width: 280, maxWidth: "100%" }}>
          <Search size={15} color={col.n400} style={{ position: "absolute", left: 10, top: 10 }} />
          <input className="mdca-focus" placeholder={searchPlaceholder} value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} style={{ ...inputStyle(false), paddingLeft: 32, height: 36 }} />
        </div>
        <div style={{ display: "flex", gap: sp.s3, alignItems: "center", flexWrap: "wrap" }}>
          {filtro && (
            <div ref={filtroRef} style={{ position: "relative" }}>
              <Button variant={filtroValores.length ? "terciario" : "secundario"} icon={Filter} onClick={() => setFiltroAberto((o) => !o)}>
                {filtro.label}{filtroValores.length ? ` (${filtroValores.length})` : ""}
              </Button>
              {filtroAberto && (
                <FilterPopover
                  titulo={filtro.label}
                  opcoes={filtro.opcoes}
                  selecionados={filtroValores}
                  onToggle={(o) => { setFiltroValores((f) => (f.includes(o) ? f.filter((x) => x !== o) : [...f, o])); setPagina(1); }}
                  onLimpar={() => { setFiltroValores([]); setFiltroAberto(false); setPagina(1); }}
                />
              )}
            </div>
          )}
          {exportName && (
            <Button variant="secundario" icon={Download} onClick={() => { if (onExport) onExport(); else { exportCSV(filtradas, columns.filter((c) => !c.acao), exportName); if (onToast) onToast("Exportação iniciada."); } }}>Exportar</Button>
          )}
          {toolbarExtra}
        </div>
      </div>

      <Card>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                {selectable && <th style={{ width: 40, padding: "10px 12px" }}>
                  <input type="checkbox" checked={visiveis.length > 0 && visiveis.every((r) => selecionados.includes(getId(r)))} onChange={() => setSelecionados((atual) => {
                    const ids = visiveis.map(getId);
                    return ids.every((id) => atual.includes(id)) ? atual.filter((id) => !ids.includes(id)) : [...new Set([...atual, ...ids])];
                  })} />
                </th>}
                {columns.map((c) => (
                  <th key={c.key} style={{ textAlign: c.align || "left", padding: "10px 12px" }}>
                    {c.sortable === false ? (
                      <span style={{ ...type.rotulo, color: col.n500 }}>{c.label}</span>
                    ) : (
                      <button
                        className="mdca-focus" onClick={() => ordenar(c.key)}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 4, ...type.rotulo, color: sort.key === c.key ? col.g700 : col.n500 }}
                      >
                        {c.label}
                        {sort.key === c.key ? (sort.dir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : <ChevronDown size={13} color={col.n300} />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, r) => (
                    <tr key={r} style={{ borderBottom: `1px solid ${col.n100}` }}>
                      {Array.from({ length: columns.length + (selectable ? 1 : 0) }).map((__, i) => (
                        <td key={i} style={{ padding: "10px 12px" }}>
                          <div className="mdca-skeleton" style={{ height: 14, borderRadius: 4, width: "80%" }} />
                        </td>
                      ))}
                    </tr>
                  ))
                : visiveis.map((r, i) => {
                    const id = getId(r);
                    const sel = selecionados.includes(id);
                    const bg = sel ? col.g50 : i % 2 === 1 ? col.secSoft : col.sec;
                    return (
                      <tr
                        key={id}
                        onClick={onRowClick ? () => onRowClick(r) : undefined}
                        style={{ borderBottom: `1px solid ${col.n100}`, background: bg, cursor: onRowClick ? "pointer" : "default" }}
                        onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = col.n50; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = bg; }}
                      >
                        {selectable && (
                          <td style={{ padding: cellPad }} onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={sel} onChange={() => toggleSel(id)} />
                          </td>
                        )}
                        {columns.map((c) => (
                          <td key={c.key} style={{ padding: cellPad, textAlign: c.align || "left", ...(c.mono ? type.numerico : type.corpoCompacto), color: col.n900 }}
                            onClick={c.acao ? (e) => e.stopPropagation() : undefined}>
                            {c.render ? c.render(r) : r[c.key]}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
          </table>

          {!loading && filtradas.length === 0 && (
            temFiltro ? (
              <EmptyState tone="filtro" title="Nada corresponde a estes filtros." action="Limpar filtros" onAction={() => { setBusca(""); setFiltroValores([]); setPagina(1); }} />
            ) : (
              <EmptyState title={emptyPrimeiro || "Nada por aqui ainda."} action={emptyActionLabel} onAction={onEmptyAction} />
            )
          )}
        </div>

        {!loading && filtradas.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, flexWrap: "wrap", padding: `${sp.s3}px ${sp.s5}px`, borderTop: `1px solid ${col.n100}` }}>
            <span style={{ ...type.legenda, color: col.n500 }}>{pageSize ? (paginaAtual - 1) * pageSize + 1 : 1}–{pageSize ? Math.min(paginaAtual * pageSize, filtradas.length) : filtradas.length} de {filtradas.length} {footerLabel}</span>
            {pageSize && paginas > 1 && <div style={{ display: "flex", gap: sp.s2, alignItems: "center" }}>
              <Button small variant="secundario" disabled={paginaAtual === 1} onClick={() => setPagina(paginaAtual - 1)}>Anterior</Button>
              <span style={{ ...type.legenda, color: col.n600 }}>{paginaAtual} de {paginas}</span>
              <Button small variant="secundario" disabled={paginaAtual === paginas} onClick={() => setPagina(paginaAtual + 1)}>Próxima</Button>
            </div>}
            {sort.key && <span style={{ ...type.legenda, color: col.n400 }}>Ordenado por {columns.find((c) => c.key === sort.key)?.label.toLowerCase()} ({sort.dir === "asc" ? "crescente" : "decrescente"})</span>}
          </div>
        )}
      </Card>

      {selectable && selecionados.length > 0 && (
        <div className="mdca-panel-in" style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s5}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 60 }}>
          <span style={{ ...type.corpoCompacto }}>{selecionados.length} selecionado{selecionados.length > 1 ? "s" : ""}</span>
          <Button small variant="secundario" icon={Download} onClick={() => { exportCSV(rows.filter((r) => selecionados.includes(getId(r))), columns.filter((c) => !c.acao), exportName || "selecao.csv"); if (onToast) onToast("Exportação iniciada."); }}>Exportar</Button>
          <Button small variant="secundario" onClick={() => setSelecionados([])}>Limpar seleção</Button>
        </div>
      )}
    </div>
  );
}

export { DataTable };
