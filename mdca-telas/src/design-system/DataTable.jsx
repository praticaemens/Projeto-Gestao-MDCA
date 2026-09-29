import { useMemo, useState } from "react";
import { Icon } from "./Icon.jsx";
import { Button } from "./Button.jsx";
import { SearchInput } from "./Field.jsx";
import { Card } from "./Card.jsx";
import { EmptyState } from "./EmptyState.jsx";
import { usePopoverClose, useUrlParam } from "../lib/hooks.js";
import { exportCSV } from "../lib/format.js";

/**
 * Tabela de dados (7.3).
 *
 * - Busca, filtro, ordenação — regra 7.3: "ordenação e filtros
 *   vão para a URL, para que um link possa ser compartilhado
 *   entre setores". Cada tabela precisa de um `urlNs` (namespace)
 *   único para não colidir com outras na mesma URL.
 * - Zebra sutil apenas em tabelas com mais de cinco colunas.
 * - Seleção em lote com barra de ação no rodapé.
 * - Estados vazios distinguem primeiro uso de filtro (regra 9).
 * - Cabeçalhos são <th> com scope="col" (regra 12 · estrutura).
 */
function FilterPopover({ opcoes, selecionados, onToggle, onLimpar, titulo, close }) {
  const ref = usePopoverClose(true, close);
  return (
    <div ref={ref} className="ds-popover" style={{ padding: "var(--space-3)" }}>
      <div className="ds-label" style={{ padding: "4px 8px" }}>{titulo}</div>
      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {opcoes.map((o) => (
          <label
            key={o}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2)",
              padding: "6px 8px",
              cursor: "pointer",
              fontSize: "var(--font-size-compact)",
              color: "var(--text-secondary)",
            }}
          >
            <input
              type="checkbox"
              className="ds-check"
              checked={selecionados.includes(o)}
              onChange={() => onToggle(o)}
            />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {selecionados.length > 0 && (
        <button
          type="button"
          className="ds-link-btn"
          onClick={onLimpar}
          style={{ padding: "6px 8px" }}
        >
          Limpar filtro
        </button>
      )}
    </div>
  );
}

export function DataTable({
  urlNs = "t",
  columns,
  rows,
  getId = (r) => r.id,
  onRowClick,
  selectable,
  loading,
  searchPlaceholder = "Buscar",
  searchKeys,
  filtro,
  emptyPrimeiro,
  onEmptyAction,
  emptyActionLabel,
  toolbarExtra,
  exportName,
  onToast,
  footerLabel = "registros",
}) {
  const [sortKey, setSortKey] = useUrlParam(`${urlNs}_sort`, "");
  const [sortDir, setSortDir] = useUrlParam(`${urlNs}_dir`, "asc");
  const [busca, setBusca] = useUrlParam(`${urlNs}_q`, "");
  const [filtroRaw, setFiltroRaw] = useUrlParam(`${urlNs}_f`, "");
  // Referência estável para o array — evita re-render em cascata:
  // sem isso, filtroValores era um array novo por render e o useMemo
  // abaixo não parava nunca.
  const filtroValores = useMemo(() => (filtroRaw ? filtroRaw.split("|") : []), [filtroRaw]);
  const setFiltroValores = (arr) => setFiltroRaw(arr.length ? arr.join("|") : "");

  const [selecionados, setSelecionados] = useState([]);
  const [filtroAberto, setFiltroAberto] = useState(false);

  const filtradas = useMemo(() => {
    let out = rows;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      out = out.filter((r) =>
        (searchKeys || columns.map((c) => c.key)).some((k) =>
          String(r[k] ?? "").toLowerCase().includes(q)
        )
      );
    }
    if (filtro && filtroValores.length) {
      out = out.filter((r) => filtroValores.includes(filtro.valor(r)));
    }
    if (sortKey) {
      const cdef = columns.find((c) => c.key === sortKey);
      if (cdef) {
        out = [...out].sort((a, b) => {
          const va = cdef.sortValue ? cdef.sortValue(a) : a[sortKey];
          const vb = cdef.sortValue ? cdef.sortValue(b) : b[sortKey];
          if (typeof va === "number" && typeof vb === "number") {
            return sortDir === "asc" ? va - vb : vb - va;
          }
          return sortDir === "asc"
            ? String(va).localeCompare(String(vb), "pt-BR")
            : String(vb).localeCompare(String(va), "pt-BR");
        });
      }
    }
    return out;
  }, [rows, busca, sortKey, sortDir, filtroValores, columns, filtro, searchKeys]);

  const temFiltro = busca || filtroValores.length > 0;
  const zebra = columns.length > 5;

  function ordenar(key) {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }
  function toggleSel(id) {
    setSelecionados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }
  function limparFiltros() {
    setBusca("");
    setFiltroValores([]);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div className="ds-toolbar">
        <SearchInput
          value={busca}
          onChange={setBusca}
          placeholder={searchPlaceholder}
        />
        <div className="ds-toolbar__actions">
          {filtro && (
            <div style={{ position: "relative" }}>
              <Button
                variant={filtroValores.length ? "terciario" : "secundario"}
                icon="filter"
                onClick={() => setFiltroAberto((o) => !o)}
                aria-expanded={filtroAberto}
                aria-haspopup="menu"
              >
                {filtro.label}
                {filtroValores.length ? ` (${filtroValores.length})` : ""}
              </Button>
              {filtroAberto && (
                <FilterPopover
                  titulo={filtro.label}
                  opcoes={filtro.opcoes}
                  selecionados={filtroValores}
                  onToggle={(o) =>
                    setFiltroValores(
                      filtroValores.includes(o)
                        ? filtroValores.filter((x) => x !== o)
                        : [...filtroValores, o]
                    )
                  }
                  onLimpar={() => {
                    setFiltroValores([]);
                    setFiltroAberto(false);
                  }}
                  close={() => setFiltroAberto(false)}
                />
              )}
            </div>
          )}
          {exportName && (
            <Button
              variant="secundario"
              icon="download"
              onClick={() => {
                exportCSV(filtradas, columns.filter((c) => !c.acao), exportName);
                if (onToast) onToast("Exportação iniciada.");
              }}
            >
              Exportar
            </Button>
          )}
          {toolbarExtra}
        </div>
      </div>

      <Card>
        <div className="ds-table-wrap">
          <table className={`ds-table ${zebra ? "ds-table--zebra" : ""}`}>
            <thead>
              <tr>
                {selectable && (
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      className="ds-check"
                      aria-label="Selecionar tudo"
                      checked={filtradas.length > 0 && selecionados.length === filtradas.length}
                      onChange={() =>
                        setSelecionados(
                          selecionados.length === filtradas.length ? [] : filtradas.map(getId)
                        )
                      }
                    />
                  </th>
                )}
                {columns.map((c) => (
                  <th key={c.key} scope="col" style={{ textAlign: c.align || "left" }}>
                    {c.sortable === false ? (
                      c.label
                    ) : (
                      <button
                        type="button"
                        className={sortKey === c.key ? "is-sorted" : ""}
                        onClick={() => ordenar(c.key)}
                        aria-sort={
                          sortKey === c.key
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        {c.label}
                        {sortKey === c.key ? (
                          <Icon
                            name={sortDir === "asc" ? "chevron-up" : "chevron-down"}
                            size={13}
                          />
                        ) : (
                          <Icon
                            name="chevron-down"
                            size={13}
                            style={{ opacity: 0.3 }}
                          />
                        )}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, r) => (
                    <tr key={r}>
                      {Array.from({ length: columns.length + (selectable ? 1 : 0) }).map(
                        (__, i) => (
                          <td key={i}>
                            <div className="ds-skeleton" style={{ height: 14, width: "80%" }} />
                          </td>
                        )
                      )}
                    </tr>
                  ))
                : filtradas.map((r) => {
                    const id = getId(r);
                    const sel = selecionados.includes(id);
                    return (
                      <tr
                        key={id}
                        className={`${onRowClick ? "clickable" : ""} ${sel ? "selected" : ""}`.trim()}
                        onClick={onRowClick ? () => onRowClick(r) : undefined}
                      >
                        {selectable && (
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="ds-check"
                              aria-label={`Selecionar linha ${id}`}
                              checked={sel}
                              onChange={() => toggleSel(id)}
                            />
                          </td>
                        )}
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className={`${c.mono ? "mono" : ""} ${c.align === "right" ? "right" : ""}`.trim()}
                            onClick={c.acao ? (e) => e.stopPropagation() : undefined}
                          >
                            {c.render ? c.render(r) : r[c.key]}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
          </table>

          {!loading && filtradas.length === 0 &&
            (temFiltro ? (
              <EmptyState
                tone="filtro"
                title="Nada corresponde a estes filtros."
                action="Limpar filtros"
                onAction={limparFiltros}
              />
            ) : (
              <EmptyState
                title={emptyPrimeiro || "Nada por aqui ainda."}
                action={emptyActionLabel}
                onAction={onEmptyAction}
              />
            ))}
        </div>

        {!loading && filtradas.length > 0 && (
          <div className="ds-table__foot">
            <span>
              1–{filtradas.length} de {rows.length} {footerLabel}
            </span>
            {sortKey && (
              <span>
                Ordenado por {columns.find((c) => c.key === sortKey)?.label.toLowerCase()} (
                {sortDir === "asc" ? "crescente" : "decrescente"})
              </span>
            )}
          </div>
        )}
      </Card>

      {selectable && selecionados.length > 0 && (
        <div className="ds-batch-bar" role="region" aria-label="Ações em lote">
          <span className="ds-compact">
            {selecionados.length} selecionado{selecionados.length > 1 ? "s" : ""}
          </span>
          <Button
            small
            variant="secundario"
            icon="download"
            onClick={() => {
              exportCSV(
                rows.filter((r) => selecionados.includes(getId(r))),
                columns.filter((c) => !c.acao),
                exportName || "selecao.csv"
              );
              if (onToast) onToast("Exportação iniciada.");
            }}
          >
            Exportar
          </Button>
          <Button small variant="secundario" onClick={() => setSelecionados([])}>
            Limpar seleção
          </Button>
        </div>
      )}
    </div>
  );
}
