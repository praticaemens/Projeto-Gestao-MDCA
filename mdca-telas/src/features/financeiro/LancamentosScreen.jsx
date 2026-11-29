import { useState, useEffect } from "react";
import { Plus, Calendar, Filter } from "lucide-react";
import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { periodoInicial, resumoPeriodo } from "../../lib/datas.js";
import { exportCSV } from "../../lib/csv.js";
import { CATEGORIAS_DEMO, STATUS_GASTO, STATUS_ENTRADA, STATUS_LANCAMENTO, FONTES_RECURSO, FORMAS_PAGAMENTO } from "../../demo/financeiro.js";
import { Button, PageHeader } from "../../components/ui.jsx";
import { Tag } from "../../components/status.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { Modal } from "../../components/Modal.jsx";
import { SeletorPeriodo } from "./SeletorPeriodo.jsx";
import { dataFinanceira, filtrarLancamentosPorCampos } from "./modelo.js";

function LancamentosScreen({ lancamentos, projetos, contasFinanceiras, categorias = CATEGORIAS_DEMO, podeLancar = true, onOpen, onNovo, onToast }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 700); return () => clearTimeout(t); }, []);
  const filtrosIniciais = () => ({ projeto: "todos", conta: "todas", tipo: "todos", status: "todos", categoria: "todas", fonte: "todas", pagamento: "todas", comprovante: "todos", periodo: periodoInicial("todos") });
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [rascunho, setRascunho] = useState(filtrosIniciais);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [origemFiltros, setOrigemFiltros] = useState("lista");
  const atualizarRascunho = (campo, valor) => setRascunho((atual) => ({ ...atual, [campo]: valor }));
  const quantidadeFiltros = [filtros.projeto !== "todos", filtros.conta !== "todas", filtros.tipo !== "todos", filtros.status !== "todos", filtros.categoria !== "todas", filtros.fonte !== "todas", filtros.pagamento !== "todas", filtros.comprovante !== "todos", filtros.periodo.tipo !== "todos"].filter(Boolean).length;
  const contasDisponiveis = contasFinanceiras.filter((conta) => rascunho.projeto === "todos" || String(conta.projetoId ?? "geral") === rascunho.projeto);
  // Categorias ativas mais as históricas que ainda aparecem em algum lançamento.
  const doTipo = (tipo) => [...(categorias[tipo] ?? []), ...lancamentos.filter((l) => (tipo === "entrada" ? l.valor > 0 : l.valor < 0)).map((l) => l.rubrica)];
  const categoriasDisponiveis = [...new Set(rascunho.tipo === "todos" ? [...doTipo("saida"), ...doTipo("entrada")] : doTipo(rascunho.tipo))];
  const statusDisponiveis = rascunho.tipo === "entrada" ? STATUS_ENTRADA : rascunho.tipo === "saida" ? STATUS_GASTO : STATUS_LANCAMENTO;
  const nomeProjeto = (id) => projetos.find((p) => p.id === id)?.nome || "—";
  const nomeConta = (id) => contasFinanceiras.find((conta) => conta.id === Number(id))?.nome || "—";
  const montarLinhas = (selecionados) => filtrarLancamentosPorCampos(lancamentos, selecionados)
    .sort((a, b) => dataFinanceira(b).localeCompare(dataFinanceira(a)))
    .map((l) => ({ ...l, projeto: nomeProjeto(l.projetoId), conta: nomeConta(l.contaFinanceiraId) }));
  const rows = montarLinhas(filtros);
  const rowsExportacao = montarLinhas(rascunho);
  const projetoResumoLista = filtros.projeto === "todos" ? "Todos os projetos" : filtros.projeto === "geral" ? "Sem projeto / financeiro geral" : projetos.find((projeto) => String(projeto.id) === filtros.projeto)?.nome || "Projeto";
  const abrirFiltros = (origem) => {
    setOrigemFiltros(origem);
    setRascunho({ ...filtros, periodo: { ...filtros.periodo } });
    setFiltrosAbertos(true);
  };
  const aplicarRascunho = () => { setFiltros(rascunho); setFiltrosAbertos(false); };

  const columns = [
    { key: "data", label: "Data" },
    { key: "descricao", label: "Descrição" },
    { key: "projeto", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projeto}</span> },
    { key: "conta", label: "Conta financeira" },
    { key: "rubrica", label: "Categoria" },
    { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
    {
      key: "valor", label: "Valor", align: "right", mono: true,
      render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>,
      csv: (r) => r.valor.toFixed(2).replace(".", ","),
    },
  ];
  const exportarRascunho = () => {
    if (!rowsExportacao.length) return;
    exportCSV(rowsExportacao, columns.filter((coluna) => !coluna.acao), "lancamentos.csv");
    aplicarRascunho();
    onToast?.(`${rowsExportacao.length} lançamento${rowsExportacao.length === 1 ? "" : "s"} exportado${rowsExportacao.length === 1 ? "" : "s"}.`);
  };

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Lançamentos">
        {podeLancar && <Button variant="primario" icon={Plus} onClick={onNovo}>Novo lançamento</Button>}
      </PageHeader>
      <div className="financeiro-filter-summary">
        <span><Calendar size={15} aria-hidden="true" /><span>{projetoResumoLista} · {resumoPeriodo(filtros.periodo)}{quantidadeFiltros > 0 ? ` · ${quantidadeFiltros} filtro${quantidadeFiltros === 1 ? "" : "s"} · ${rows.length} lançamento${rows.length === 1 ? "" : "s"}` : ""}</span></span>
        <div className="financeiro-filter-summary-actions">
          <button type="button" className="mdca-focus" onClick={() => abrirFiltros("lista")}><Filter size={14} /> Alterar filtros</button>
          {quantidadeFiltros > 0 && <button type="button" className="mdca-focus" onClick={() => setFiltros(filtrosIniciais())}>Limpar filtros</button>}
        </div>
      </div>
      <DataTable
        columns={columns} rows={rows} onRowClick={onOpen} selectable loading={loading}
        searchPlaceholder="Buscar por descrição, projeto, conta ou categoria"
        searchKeys={["descricao", "projeto", "conta", "rubrica", "status"]}
        pageSize={10}
        emptyPrimeiro={quantidadeFiltros ? "Nenhum lançamento corresponde aos filtros." : "Nenhum lançamento registrado ainda."} emptyActionLabel={quantidadeFiltros ? "Limpar filtros" : podeLancar ? "Registrar o primeiro" : undefined} onEmptyAction={quantidadeFiltros ? () => setFiltros(filtrosIniciais()) : onNovo}
        exportName="lancamentos.csv" onExport={() => abrirFiltros("exportar")} onToast={onToast} footerLabel="lançamentos"
      />
      {filtrosAbertos && <Modal title={origemFiltros === "lista" ? "Filtrar lançamentos" : "Filtrar e exportar lançamentos"} message={origemFiltros === "lista" ? "Combine os campos para encontrar os registros desejados." : "Escolha os filtros para o arquivo ou aplique-os à lista."} width={680} variant="primario" stickyActions confirmLabel={origemFiltros === "lista" ? "Aplicar filtros" : "Exportar CSV"} confirmDisabled={origemFiltros === "exportar" && rowsExportacao.length === 0} extraAction={origemFiltros === "lista" ? { label: "Exportar CSV", onClick: exportarRascunho, disabled: rowsExportacao.length === 0 } : { label: "Aplicar à lista", onClick: aplicarRascunho }} onCancel={() => setFiltrosAbertos(false)} onConfirm={origemFiltros === "lista" ? aplicarRascunho : exportarRascunho}>
        <div className="financeiro-filter-form">
          <div className="financeiro-filter-grid">
            <label>Projeto<select value={rascunho.projeto} onChange={(e) => setRascunho((atual) => ({ ...atual, projeto: e.target.value, conta: "todas" }))}><option value="todos">Todos os projetos</option>{projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}<option value="geral">Sem projeto / financeiro geral</option></select></label>
            <label>Conta financeira<select value={rascunho.conta} onChange={(e) => atualizarRascunho("conta", e.target.value)}><option value="todas">Todas as contas</option>{contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}</select></label>
            <label>Tipo<select value={rascunho.tipo} onChange={(e) => setRascunho((atual) => ({ ...atual, tipo: e.target.value, status: "todos", categoria: "todas" }))}><option value="todos">Entradas e saídas</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></label>
            <label>Status<select value={rascunho.status} onChange={(e) => atualizarRascunho("status", e.target.value)}><option value="todos">Todos os status</option>{statusDisponiveis.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <label>Categoria<select value={rascunho.categoria} onChange={(e) => atualizarRascunho("categoria", e.target.value)}><option value="todas">Todas as categorias</option>{categoriasDisponiveis.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}</select></label>
            <label>Fonte do recurso<select value={rascunho.fonte} onChange={(e) => atualizarRascunho("fonte", e.target.value)}><option value="todas">Todas as fontes</option>{FONTES_RECURSO.map((fonte) => <option key={fonte} value={fonte}>{fonte}</option>)}</select></label>
            <label>Forma de pagamento<select value={rascunho.pagamento} onChange={(e) => atualizarRascunho("pagamento", e.target.value)}><option value="todas">Todas as formas</option>{FORMAS_PAGAMENTO.map((forma) => <option key={forma} value={forma}>{forma}</option>)}</select></label>
            <label>Comprovante<select value={rascunho.comprovante} onChange={(e) => atualizarRascunho("comprovante", e.target.value)}><option value="todos">Todos</option><option value="anexado">Com comprovante</option><option value="ausente">Sem comprovante</option></select></label>
          </div>
          <div className="financeiro-filter-dates"><strong>Data do lançamento</strong><SeletorPeriodo id="lancamentos-periodo" periodo={rascunho.periodo} permitirTodos permitirPersonalizado onChange={(valor) => atualizarRascunho("periodo", valor)} /></div>
          <p className="financeiro-export-count">{rowsExportacao.length} lançamento{rowsExportacao.length === 1 ? "" : "s"} com os filtros escolhidos.</p>
          <button type="button" className="financeiro-filter-clear" onClick={() => setRascunho(filtrosIniciais())}>Limpar campos</button>
        </div>
      </Modal>}
    </div>
  );
}

export { LancamentosScreen };
