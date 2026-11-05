import { useState } from "react";
import { Calendar, Filter, ChevronRight } from "lucide-react";
import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { dataLocalISO, periodoInicial, intervaloPeriodo, resumoPeriodo, MESES } from "../../lib/datas.js";
import { Button, PageHeader, Saudacao, Card } from "../../components/ui.jsx";
import { Modal } from "../../components/Modal.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { SeletorPeriodo } from "./SeletorPeriodo.jsx";
import { MESES_CURTOS, LANCAMENTO_CONCLUIDO, dataFinanceira, eixoBRL } from "./modelo.js";

function PainelFinanceiro({ nome, lancamentos, projetos, demonstrativo = true, onVerLancamentos, onAbrirLancamento }) {
  const hojeData = new Date();
  const anoAtual = hojeData.getFullYear();
  const [projetoSelecionado, setProjetoSelecionado] = useState("todos");
  const [periodo, setPeriodo] = useState(() => periodoInicial());
  const [rascunhoHome, setRascunhoHome] = useState(() => ({ projeto: "todos", periodo: periodoInicial() }));
  const [filtrosHomeAbertos, setFiltrosHomeAbertos] = useState(false);
  const [granularidade, setGranularidade] = useState("mensal");
  const [compararCom, setCompararCom] = useState(String(anoAtual - 1));
  const pad = (n) => String(n).padStart(2, "0");
  const [inicioPeriodo, fimPeriodo] = intervaloPeriodo(periodo);
  const dataAncora = periodo.tipo === "dia" ? periodo.dia : periodo.tipo === "mes" ? `${periodo.mes}-01` : periodo.tipo === "personalizado" ? periodo.inicio || periodo.fim : `${periodo.ano}-01-01`;
  const anoSelecionado = Number(dataAncora.slice(0, 4));
  const mesSelecionado = Number(dataAncora.slice(5, 7));
  const periodoResumo = resumoPeriodo(periodo);
  const destaqueDia = (indice) => {
    const data = `${anoSelecionado}-${pad(mesSelecionado)}-${pad(indice + 1)}`;
    return periodo.tipo === "dia" && data >= inicioPeriodo && data <= fimPeriodo;
  };
  const registrosProjeto = projetoSelecionado === "todos" ? lancamentos : lancamentos.filter((l) => l.projetoId === Number(projetoSelecionado));
  const concluidos = registrosProjeto.filter((l) => LANCAMENTO_CONCLUIDO.has(l.status));
  const concluidosPeriodo = concluidos.filter((l) => dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo);
  const saldo = concluidos.filter((l) => dataFinanceira(l) <= fimPeriodo).reduce((s, l) => s + l.valor, 0);
  const entradasPeriodo = concluidosPeriodo.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidasPeriodo = Math.abs(concluidosPeriodo.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));
  const pendencias = registrosProjeto
    .filter((l) => l.vencimentoISO >= inicioPeriodo && l.vencimentoISO <= fimPeriodo && !LANCAMENTO_CONCLUIDO.has(l.status))
    .sort((a, b) => a.vencimentoISO.localeCompare(b.vencimentoISO));

  const anos = [...new Set([anoAtual, ...lancamentos.map((l) => Number(dataFinanceira(l).slice(0, 4)))])].sort((a, b) => b - a);
  const mesAnterior = new Date(anoSelecionado, mesSelecionado - 2, 1);
  const opcoesComparacao = granularidade === "mensal"
    ? anos.filter((ano) => ano !== anoSelecionado).map((ano) => ({ value: String(ano), label: `Ano ${ano}` }))
    : [
        { value: "mes-anterior", label: `${MESES[mesAnterior.getMonth()]} de ${mesAnterior.getFullYear()}` },
        ...anos.filter((ano) => ano !== anoSelecionado).map((ano) => ({ value: `ano:${ano}`, label: `${MESES[mesSelecionado - 1]} de ${ano}` })),
      ];
  const comparacaoAtiva = opcoesComparacao.find((opcao) => opcao.value === compararCom);
  const anoComparado = granularidade === "mensal" ? Number(compararCom) : compararCom === "mes-anterior" ? mesAnterior.getFullYear() : Number(compararCom.slice(4));
  const mesComparado = granularidade === "diaria" ? compararCom === "mes-anterior" ? mesAnterior.getMonth() + 1 : mesSelecionado : undefined;
  const serie = (ano, mes) => Array.from({ length: mes ? new Date(ano, mes, 0).getDate() : 12 }, (_, indice) => {
    const prefixo = mes ? `${ano}-${pad(mes)}-${pad(indice + 1)}` : `${ano}-${pad(indice + 1)}`;
    const registros = concluidos.filter((l) => dataFinanceira(l).startsWith(prefixo));
    return {
      entradas: registros.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0),
      saidas: Math.abs(registros.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0)),
    };
  });
  const serieAtual = serie(anoSelecionado, granularidade === "diaria" ? mesSelecionado : undefined);
  const serieComparada = comparacaoAtiva ? serie(anoComparado, mesComparado) : [];
  const serieComparadaVisivel = serieComparada.slice(0, serieAtual.length);
  const maxGrafico = Math.max(1, ...serieAtual.flatMap((ponto) => [ponto.entradas, ponto.saidas]), ...serieComparadaVisivel.flatMap((ponto) => [ponto.entradas, ponto.saidas]));
  const temGrafico = [...serieAtual, ...serieComparadaVisivel].some((ponto) => ponto.entradas || ponto.saidas);

  const gastosCategoria = concluidos
    .filter((l) => l.valor < 0 && dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo)
    .reduce((mapa, l) => {
      mapa.set(l.rubrica, (mapa.get(l.rubrica) || 0) + Math.abs(l.valor));
      return mapa;
    }, new Map());
  const categorias = [...gastosCategoria].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
  const totalCategoria = categorias.reduce((s, c) => s + c.valor, 0);
  const maxCategoria = categorias[0]?.valor || 1;
  const projetoResumo = projetoSelecionado === "todos" ? "Todos os projetos" : projetos.find((projeto) => String(projeto.id) === projetoSelecionado)?.nome || "Projeto";
  const rotuloMovimento = periodo.tipo === "dia" ? "do dia" : periodo.tipo === "ano" ? "do ano" : periodo.tipo === "personalizado" ? "do intervalo" : "do mês";
  const intervaloHomeInvalido = rascunhoHome.periodo.tipo === "personalizado" && (!rascunhoHome.periodo.inicio || !rascunhoHome.periodo.fim || rascunhoHome.periodo.inicio > rascunhoHome.periodo.fim);
  const aplicarFiltrosHome = () => {
    const proximo = rascunhoHome.periodo;
    if (proximo.tipo !== periodo.tipo) {
      const visao = proximo.tipo === "dia" ? "diaria" : "mensal";
      const anoNovo = Number((proximo.tipo === "dia" ? proximo.dia : proximo.tipo === "mes" ? proximo.mes : proximo.tipo === "personalizado" ? proximo.inicio : String(proximo.ano)).slice(0, 4));
      setGranularidade(visao);
      setCompararCom(visao === "diaria" ? "mes-anterior" : String(anos.find((ano) => ano !== anoNovo) || "nenhum"));
    }
    setProjetoSelecionado(rascunhoHome.projeto);
    setPeriodo(proximo);
    setFiltrosHomeAbertos(false);
  };

  return (
    <div className="financeiro-home" style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1200, margin: "0 auto" }}>
      <Saudacao nome={nome} />
      <PageHeader title="Visão financeira" subtitle="Resumo dos lançamentos concluídos e dos próximos vencimentos">
        <Button variant="secundario" onClick={onVerLancamentos}>Ver lançamentos</Button>
      </PageHeader>
      {demonstrativo && <p className="financeiro-home-note">Dados demonstrativos · os valores são calculados a partir dos lançamentos desta sessão.</p>}
      <div className="financeiro-filter-summary">
        <span><Calendar size={15} aria-hidden="true" /><span>{projetoResumo} · {periodoResumo}</span></span>
        <button type="button" className="mdca-focus" onClick={() => { setRascunhoHome({ projeto: projetoSelecionado, periodo: { ...periodo } }); setFiltrosHomeAbertos(true); }}><Filter size={14} /> Alterar filtros</button>
      </div>

      <div className="financeiro-home-cards">
        <IndicatorCard label={periodo.tipo === "mes" && periodo.mes === dataLocalISO(hojeData).slice(0, 7) ? "Saldo atual" : "Saldo até o período"} value={fmtBRL(saldo)} valueColor={saldo < 0 ? col.danger : col.g700} hint={`Estimativa até ${periodoResumo}`} />
        <IndicatorCard label={`Entradas ${rotuloMovimento}`} value={fmtBRL(entradasPeriodo)} hint={periodoResumo} />
        <IndicatorCard label={`Saídas ${rotuloMovimento}`} value={fmtBRL(saidasPeriodo)} hint={periodoResumo} />
        <IndicatorCard label="Vencimentos no período" value={String(pendencias.length)} hint={`${pendencias.filter((l) => l.valor < 0).length} a pagar · ${pendencias.filter((l) => l.valor > 0).length} a receber`} />
      </div>

      <Card padding={sp.s5}>
        <div className="financeiro-home-section-head">
          <div>
            <h2>Entradas e saídas por {granularidade === "mensal" ? "mês" : "dia"}</h2>
            <p>{granularidade === "mensal" ? `Movimentações de ${anoSelecionado}${periodo.tipo === "ano" ? "." : `, com ${MESES[mesSelecionado - 1]} em destaque.`}` : `Movimentações de ${MESES[mesSelecionado - 1]} de ${anoSelecionado}.`}</p>
          </div>
          <div className="financeiro-home-controls">
            <label><span>Visão</span>
              <select value={granularidade} onChange={(e) => { const valor = e.target.value; setGranularidade(valor); setCompararCom(valor === "diaria" ? "mes-anterior" : String(anos.find((ano) => ano !== anoSelecionado) || "nenhum")); }} aria-label="Visualização do gráfico financeiro">
                <option value="mensal">Por mês</option><option value="diaria">Por dia</option>
              </select>
            </label>
            <label><span>Comparar com</span>
              <select value={comparacaoAtiva ? compararCom : "nenhum"} onChange={(e) => setCompararCom(e.target.value)} aria-label="Período de comparação do gráfico">
                <option value="nenhum">Sem comparação</option>
                {opcoesComparacao.map((opcao) => <option key={opcao.value} value={opcao.value}>{opcao.label}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="financeiro-home-legend">
          <span><i className="financeiro-legend-dot financeiro-legend-entry" /> Entradas</span>
          <span><i className="financeiro-legend-dot financeiro-legend-expense" /> Saídas</span>
          {comparacaoAtiva && <span><i className="financeiro-legend-dot financeiro-legend-previous" /> Comparação: {comparacaoAtiva.label}</span>}
        </div>
        {temGrafico ? (
          <div className="financeiro-monthly-scroll">
            <div className={`financeiro-monthly-chart ${granularidade === "diaria" ? "daily" : ""}`} role="group" aria-label={`Entradas e saídas por ${granularidade === "mensal" ? "mês" : "dia"} de ${anoSelecionado}${comparacaoAtiva ? `, comparação com ${comparacaoAtiva.label}` : ""}`}>
              <div className="financeiro-monthly-axis"><span>{eixoBRL(maxGrafico)}</span><span>{eixoBRL(maxGrafico / 2)}</span><span>R$ 0</span></div>
              <div className="financeiro-monthly-main">
                <div className="financeiro-monthly-plot" style={{ gridTemplateColumns: `repeat(${serieAtual.length}, minmax(0, 1fr))` }}>
                  {serieAtual.map((ponto, indice) => {
                    const comparado = serieComparadaVisivel[indice];
                    const rotulo = granularidade === "mensal" ? `${MESES[indice]} de ${anoSelecionado}` : `${pad(indice + 1)}/${pad(mesSelecionado)}/${anoSelecionado}`;
                    const rotuloComparado = comparado ? granularidade === "mensal" ? `${MESES[indice]} de ${anoComparado}` : `${pad(indice + 1)}/${pad(mesComparado)}/${anoComparado}` : "";
                    const destaque = granularidade === "mensal" ? periodo.tipo !== "ano" && indice + 1 === mesSelecionado : destaqueDia(indice);
                    const barras = [
                      ...(comparacaoAtiva && comparado ? [{ valor: comparado.entradas, kind: "entry previous", periodo: rotuloComparado, nome: "Entradas" }, { valor: comparado.saidas, kind: "expense previous", periodo: rotuloComparado, nome: "Saídas" }] : []),
                      { valor: ponto.entradas, kind: "entry", periodo: rotulo, nome: "Entradas" },
                      { valor: ponto.saidas, kind: "expense", periodo: rotulo, nome: "Saídas" },
                    ];
                    return <div className={`financeiro-month-group ${destaque ? "selected" : ""}`} key={indice}>
                      {barras.map((barra) => <div key={`${barra.kind}-${barra.nome}`} className={`financeiro-month-bar ${barra.kind}`} tabIndex={barra.valor ? 0 : -1} role="img" aria-label={`${barra.nome} em ${barra.periodo}: ${fmtBRL(barra.valor)}`} title={`${barra.nome} · ${barra.periodo}: ${fmtBRL(barra.valor)}`} style={{ height: barra.valor ? `${Math.max(2, (barra.valor / maxGrafico) * 100)}%` : 0 }} />)}
                    </div>;
                  })}
                </div>
                <div className="financeiro-monthly-labels" style={{ gridTemplateColumns: `repeat(${serieAtual.length}, minmax(0, 1fr))` }}>
                  {serieAtual.map((_, indice) => <span key={indice} className={(granularidade === "mensal" && periodo.tipo !== "ano" && indice + 1 === mesSelecionado) || (granularidade === "diaria" && destaqueDia(indice)) ? "selected" : ""}>{granularidade === "mensal" ? MESES_CURTOS[indice] : indice === 0 || (indice + 1) % 5 === 0 ? pad(indice + 1) : ""}</span>)}
                </div>
              </div>
            </div>
          </div>
        ) : <p className="financeiro-home-empty">Ainda não há lançamentos concluídos para este projeto e período.</p>}
      </Card>

      <div className="financeiro-home-lower">
        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div><h2>Gastos por categoria</h2><p>Participação de cada categoria no período selecionado.</p></div>
          </div>
          {categorias.length ? <div className="financeiro-category-list">
            {categorias.map((categoria) => <div className="financeiro-category-row" key={categoria.nome}>
              <div className="financeiro-category-line"><span>{categoria.nome}</span><strong>{fmtBRL(categoria.valor)} <small>· {Math.round((categoria.valor / totalCategoria) * 100)}%</small></strong></div>
              <div className="financeiro-category-track"><div style={{ width: `${(categoria.valor / maxCategoria) * 100}%` }} /></div>
            </div>)}
            <div className="financeiro-category-total"><span>Total no período</span><strong>{fmtBRL(totalCategoria)}</strong></div>
          </div> : <p className="financeiro-home-empty">Nenhum gasto concluído neste período.</p>}
        </Card>

        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div><h2>Vencimentos no período</h2><p>Contas a pagar e valores a receber em {periodoResumo.toLowerCase()}.</p></div>
          </div>
          {pendencias.length ? <div className="financeiro-due-list">
            {pendencias.slice(0, 4).map((l) => {
              const projeto = projetos.find((p) => p.id === l.projetoId)?.nome || "Sem projeto";
              const venceu = l.vencimentoISO < dataLocalISO(hojeData);
              return <button key={l.id} className="financeiro-due-row mdca-focus" onClick={() => onAbrirLancamento(l)}>
                <span className={`financeiro-due-date ${venceu ? "overdue" : ""}`}>{l.vencimentoISO.slice(8, 10)}<small>{MESES_CURTOS[Number(l.vencimentoISO.slice(5, 7)) - 1]}</small></span>
                <span className="financeiro-due-copy"><strong>{l.descricao}</strong><small>{projeto} · {venceu ? "Vencido" : l.valor < 0 ? "A pagar" : "A receber"}</small></span>
                <strong className={l.valor < 0 ? "financeiro-due-out" : "financeiro-due-in"}>{fmtBRL(Math.abs(l.valor))}</strong>
              </button>;
            })}
          </div> : <p className="financeiro-home-empty">Nenhum vencimento neste período.</p>}
          <button className="financeiro-home-link mdca-focus" onClick={onVerLancamentos}>Ver todos os lançamentos <ChevronRight size={16} /></button>
        </Card>
      </div>
      {filtrosHomeAbertos && <Modal title="Filtrar visão financeira" message="Escolha o projeto e o período para atualizar os indicadores, gastos e vencimentos." width={580} variant="primario" confirmLabel="Aplicar filtros" confirmDisabled={intervaloHomeInvalido} onCancel={() => setFiltrosHomeAbertos(false)} onConfirm={aplicarFiltrosHome}>
        <div className="financeiro-filter-form">
          <div className="financeiro-filter-grid single">
            <label>Projeto<select value={rascunhoHome.projeto} onChange={(e) => setRascunhoHome((atual) => ({ ...atual, projeto: e.target.value }))}><option value="todos">Todos os projetos</option>{projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}</select></label>
          </div>
          <div className="financeiro-filter-dates"><strong>Período</strong><SeletorPeriodo id="home-periodo" periodo={rascunhoHome.periodo} permitirPersonalizado onChange={(valor) => setRascunhoHome((atual) => ({ ...atual, periodo: valor }))} /></div>
          {intervaloHomeInvalido && <p className="financeiro-filter-error" role="alert">Selecione as duas datas em ordem cronológica.</p>}
        </div>
      </Modal>}
    </div>
  );
}

export { PainelFinanceiro };
