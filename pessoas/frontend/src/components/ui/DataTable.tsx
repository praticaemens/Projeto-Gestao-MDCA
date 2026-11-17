import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "./Icon";
import { Button } from "./Button";
import { SearchInput } from "./Field";
import { Card } from "./Card";
import { EmptyState } from "./EmptyState";
import { usePopoverClose } from "@/hooks/usePopoverClose";

/**
 * Tabela de dados. Portada de `design-system/DataTable.jsx` do protótipo,
 * com três mudanças deliberadas:
 *
 * 1. **Sem botão de exportar CSV.** O original montava o arquivo no
 *    navegador. Exportação de dado pessoal precisa passar pelo backend
 *    para ser auditada (RN09), e na tela de atendimentos seria conteúdo
 *    psicossocial saindo sem rastro (RN08). Quando houver exportação,
 *    ela vem de um endpoint.
 * 2. **Estado na query string do React Router** (`useSearchParams`), não
 *    no hash — mesma ideia do original: ordenação e filtro vão para a URL
 *    para que o link possa ser compartilhado entre setores.
 * 3. Tipada: `Coluna<T>` garante que `key` existe em T.
 */
export interface Coluna<T> {
  key: Extract<keyof T, string> | string;
  label: string;
  align?: "left" | "right";
  mono?: boolean;
  sortable?: boolean;
  /** Célula com botão: o clique não deve abrir a linha. */
  acao?: boolean;
  render?: (linha: T) => ReactNode;
  sortValue?: (linha: T) => string | number;
  /** Texto usado pela busca quando a célula é renderizada. */
  searchValue?: (linha: T) => string;
}

interface Props<T> {
  /** Prefixo dos parâmetros na URL. Duas tabelas na mesma rota não colidem. */
  urlNs?: string;
  columns: Coluna<T>[];
  rows: T[];
  getId: (linha: T) => string | number;
  onRowClick?: (linha: T) => void;
  loading?: boolean;
  searchPlaceholder?: string;
  filtro?: { label: string; opcoes: string[]; valor: (linha: T) => string };
  emptyPrimeiro?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  toolbarExtra?: ReactNode;
  footerLabel?: string;
}

function textoDaCelula<T>(linha: T, coluna: Coluna<T>): string {
  if (coluna.searchValue) return coluna.searchValue(linha);
  const bruto = (linha as Record<string, unknown>)[coluna.key];
  return bruto == null ? "" : String(bruto);
}

function FilterPopover({
  opcoes,
  selecionados,
  onToggle,
  onLimpar,
  titulo,
  close,
}: {
  opcoes: string[];
  selecionados: string[];
  onToggle: (opcao: string) => void;
  onLimpar: () => void;
  titulo: string;
  close: () => void;
}) {
  const ref = usePopoverClose(true, close);
  return (
    <div ref={ref} className="ds-popover ds-popover--filtro">
      <div className="ds-label ds-popover__titulo">{titulo}</div>
      <div className="ds-popover__lista">
        {opcoes.map((o) => (
          <label key={o} className="ds-popover__opcao">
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
        <button type="button" className="ds-link-btn ds-popover__titulo" onClick={onLimpar}>
          Limpar filtro
        </button>
      )}
    </div>
  );
}

export function DataTable<T>({
  urlNs = "t",
  columns,
  rows,
  getId,
  onRowClick,
  loading,
  searchPlaceholder = "Buscar",
  filtro,
  emptyPrimeiro,
  emptyActionLabel,
  onEmptyAction,
  toolbarExtra,
  footerLabel = "registros",
}: Props<T>) {
  const [params, setParams] = useSearchParams();
  const [filtroAberto, setFiltroAberto] = useState(false);

  const ler = (sufixo: string) => params.get(`${urlNs}_${sufixo}`) ?? "";
  const escrever = (sufixo: string, valor: string) => {
    setParams(
      (atuais) => {
        const proximos = new URLSearchParams(atuais);
        if (valor) proximos.set(`${urlNs}_${sufixo}`, valor);
        else proximos.delete(`${urlNs}_${sufixo}`);
        return proximos;
      },
      { replace: true },
    );
  };

  const busca = ler("q");
  const sortKey = ler("sort");
  const sortDir = ler("dir") || "asc";
  const filtroRaw = ler("f");
  const filtroValores = useMemo(() => (filtroRaw ? filtroRaw.split("|") : []), [filtroRaw]);

  const filtradas = useMemo(() => {
    let saida = rows;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      saida = saida.filter((linha) =>
        columns.some((c) => textoDaCelula(linha, c).toLowerCase().includes(q)),
      );
    }
    if (filtro && filtroValores.length) {
      saida = saida.filter((linha) => filtroValores.includes(filtro.valor(linha)));
    }
    if (sortKey) {
      const coluna = columns.find((c) => c.key === sortKey);
      if (coluna) {
        saida = [...saida].sort((a, b) => {
          const va = coluna.sortValue ? coluna.sortValue(a) : textoDaCelula(a, coluna);
          const vb = coluna.sortValue ? coluna.sortValue(b) : textoDaCelula(b, coluna);
          if (typeof va === "number" && typeof vb === "number") {
            return sortDir === "asc" ? va - vb : vb - va;
          }
          return sortDir === "asc"
            ? String(va).localeCompare(String(vb), "pt-BR")
            : String(vb).localeCompare(String(va), "pt-BR");
        });
      }
    }
    return saida;
  }, [rows, busca, sortKey, sortDir, filtroValores, columns, filtro]);

  const temFiltro = Boolean(busca) || filtroValores.length > 0;
  const zebra = columns.length > 5;

  function ordenar(key: string) {
    if (sortKey === key) escrever("dir", sortDir === "asc" ? "desc" : "asc");
    else {
      escrever("sort", key);
      escrever("dir", "asc");
    }
  }

  function alternarFiltro(opcao: string) {
    const proximos = filtroValores.includes(opcao)
      ? filtroValores.filter((x) => x !== opcao)
      : [...filtroValores, opcao];
    escrever("f", proximos.join("|"));
  }

  function limparFiltros() {
    escrever("q", "");
    escrever("f", "");
  }

  return (
    <div className="ds-datatable">
      <div className="ds-toolbar">
        <SearchInput
          value={busca}
          onChange={(valor) => escrever("q", valor)}
          placeholder={searchPlaceholder}
        />
        <div className="ds-toolbar__actions">
          {filtro && (
            <div className="ds-toolbar__filtro">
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
                  onToggle={alternarFiltro}
                  onLimpar={() => {
                    escrever("f", "");
                    setFiltroAberto(false);
                  }}
                  close={() => setFiltroAberto(false)}
                />
              )}
            </div>
          )}
          {toolbarExtra}
        </div>
      </div>

      <Card>
        <div className="ds-table-wrap">
          <table className={`ds-table ${zebra ? "ds-table--zebra" : ""}`}>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col" style={{ textAlign: c.align ?? "left" }}>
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
                        <Icon
                          name={sortKey === c.key && sortDir === "asc" ? "chevron-up" : "chevron-down"}
                          size={13}
                        />
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, linha) => (
                    <tr key={linha}>
                      {columns.map((c) => (
                        <td key={c.key}>
                          <div className="ds-skeleton" />
                        </td>
                      ))}
                    </tr>
                  ))
                : filtradas.map((linha) => (
                    <tr
                      key={getId(linha)}
                      className={onRowClick ? "clickable" : undefined}
                      onClick={onRowClick ? () => onRowClick(linha) : undefined}
                    >
                      {columns.map((c) => (
                        <td
                          key={c.key}
                          className={[c.mono && "mono", c.align === "right" && "right"]
                            .filter(Boolean)
                            .join(" ")}
                          onClick={c.acao ? (e) => e.stopPropagation() : undefined}
                        >
                          {c.render ? c.render(linha) : textoDaCelula(linha, c)}
                        </td>
                      ))}
                    </tr>
                  ))}
            </tbody>
          </table>

          {!loading &&
            filtradas.length === 0 &&
            (temFiltro ? (
              <EmptyState
                tone="filtro"
                title="Nada corresponde a estes filtros."
                action="Limpar filtros"
                onAction={limparFiltros}
              />
            ) : (
              <EmptyState
                title={emptyPrimeiro ?? "Nada por aqui ainda."}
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
    </div>
  );
}
