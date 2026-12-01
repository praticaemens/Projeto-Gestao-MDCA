import { useEffect, useState } from "react";
import { Calendar, Filter, ChevronRight, FileWarning, Landmark } from "lucide-react";
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line,
  PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import { col, sp } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { dataLocalISO, periodoInicial, intervaloPeriodo, resumoPeriodo, MESES } from "../../lib/datas.js";
import { Button, PageHeader, Saudacao, Card } from "../../components/ui.jsx";
import { Modal } from "../../components/Modal.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { SeletorPeriodo } from "./SeletorPeriodo.jsx";
import { MESES_CURTOS, LANCAMENTO_CONCLUIDO, dataFinanceira, eixoBRL } from "./modelo.js";

const CORES_CATEGORIA = ["#2E7D32", "#BC7442", "#1257A5", "#5B3DB0", "#A0285F", "#B25E00", "#45A65D", "#6A716D"];

function TooltipFluxo({ active, payload }) {
  if (!active || !payload?.length) return null;
  const ponto = payload[0]?.payload;
  if (!ponto) return null;
  return (
    <div className="financeiro-chart-tooltip">
      <strong>{ponto.periodo}</strong>
      <div className="financeiro-chart-tooltip-row"><span>Entradas</span><span>{fmtBRL(ponto.entradas)}</span></div>
      <div className="financeiro-chart-tooltip-row"><span>Saídas</span><span>{fmtBRL(ponto.saidas)}</span></div>
      <div className="financeiro-chart-tooltip-row"><span>Saldo acumulado</span><span>{fmtBRL(ponto.saldoAcumulado)}</span></div>
      {ponto.periodoComparado && (
        <>
          <div className="financeiro-chart-tooltip-sep" />
          <small>{ponto.periodoComparado}</small>
          <div className="financeiro-chart-tooltip-row"><span>Entradas (comp.)</span><span>{fmtBRL(ponto.entradasComparado || 0)}</span></div>
          <div className="financeiro-chart-tooltip-row"><span>Saídas (comp.)</span><span>{fmtBRL(ponto.saidasComparado || 0)}</span></div>
        </>
      )}
    </div>
  );
}

function TooltipCategoria({ active, payload, total }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const pct = total > 0 ? Math.round((item.valor / total) * 100) : 0;
  return (
    <div className="financeiro-chart-tooltip">
      <strong>{item.nome}</strong>
      <div className="financeiro-chart-tooltip-row"><span>Total</span><span>{fmtBRL(item.valor)}</span></div>
      <div className="financeiro-chart-tooltip-row"><span>Participação</span><span>{pct}%</span></div>
    </div>
  );
}

function TooltipDistribuicao({ active, payload, aba }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="financeiro-chart-tooltip">
      <strong>{item.nome}</strong>
      {aba === "projeto" ? (
        <>
          <div className="financeiro-chart-tooltip-row"><span>Entradas</span><span>{fmtBRL(item.entradas)}</span></div>
          <div className="financeiro-chart-tooltip-row"><span>Saídas</span><span>{fmtBRL(item.saidas)}</span></div>
          <div className="financeiro-chart-tooltip-row"><span>Saldo</span><span>{fmtBRL(item.saldo)}</span></div>
        </>
      ) : (
        <div className="financeiro-chart-tooltip-row"><span>Saldo em conta</span><span>{fmtBRL(item.saldo)}</span></div>
      )}
    </div>
  );
}

function PainelFinanceiro({ nome, lancamentos, projetos, contasFinanceiras = [], carregarResumoPatrimonio, demonstrativo = true, onVerLancamentos, onAbrirLancamento }) {
  const hojeData = new Date();
  const anoAtual = hojeData.getFullYear();
  const [projetoSelecionado, setProjetoSelecionado] = useState("todos");
  const [periodo, setPeriodo] = useState(() => periodoInicial());
  const [rascunhoHome, setRascunhoHome] = useState(() => ({ projeto: "todos", periodo: periodoInicial() }));
  const [filtrosHomeAbertos, setFiltrosHomeAbertos] = useState(false);
  const [granularidade, setGranularidade] = useState("mensal");
  const [compararCom, setCompararCom] = useState(String(anoAtual - 1));
  const [abaOperacional, setAbaOperacional] = useState("vencimentos");
  const [abaDistribuicao, setAbaDistribuicao] = useState("projeto");
  const [resumoPatrimonio, setResumoPatrimonio] = useState(null);

  const pad = (n) => String(n).padStart(2, "0");
  const [inicioPeriodo, fimPeriodo] = intervaloPeriodo(periodo);
  const dataAncora = periodo.tipo === "dia" ? periodo.dia : periodo.tipo === "mes" ? `${periodo.mes}-01` : periodo.tipo === "personalizado" ? periodo.inicio || periodo.fim : `${periodo.ano}-01-01`;
  const anoSelecionado = Number(dataAncora.slice(0, 4));
  const mesSelecionado = Number(dataAncora.slice(5, 7));
  const periodoResumo = resumoPeriodo(periodo);

  useEffect(() => {
    if (typeof carregarResumoPatrimonio !== "function") return undefined;
    let ativo = true;
    Promise.resolve(carregarResumoPatrimonio({ projeto: projetoSelecionado, referencia: fimPeriodo }))
      .then((dados) => {
        if (!ativo) return;
        setResumoPatrimonio(dados && typeof dados.patrimonioTotal === "number" ? dados : null);
      })
      .catch(() => {
        if (ativo) setResumoPatrimonio(null);
      });
    return () => { ativo = false; };
  }, [carregarResumoPatrimonio, projetoSelecionado, fimPeriodo]);

  const registrosProjeto = projetoSelecionado === "todos" ? lancamentos : lancamentos.filter((l) => l.projetoId === Number(projetoSelecionado));
  const concluidos = registrosProjeto.filter((l) => LANCAMENTO_CONCLUIDO.has(l.status));
  const concluidosPeriodo = concluidos.filter((l) => dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo);
  const saldo = concluidos.filter((l) => dataFinanceira(l) <= fimPeriodo).reduce((s, l) => s + l.valor, 0);
  const entradasPeriodo = concluidosPeriodo.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidasPeriodo = Math.abs(concluidosPeriodo.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));

  const pendencias = registrosProjeto
    .filter((l) => l.vencimentoISO && l.vencimentoISO >= inicioPeriodo && l.vencimentoISO <= fimPeriodo && !LANCAMENTO_CONCLUIDO.has(l.status))
    .sort((a, b) => a.vencimentoISO.localeCompare(b.vencimentoISO));

  const pendenciasNF = registrosProjeto
    .filter((l) => {
      const ehSaida = l.tipo === "saida" || l.valor < 0;
      const semComprovante = l.nfPendente === true || (l.nfPendente !== false && !l.comprovante);
      const data = dataFinanceira(l);
      return ehSaida && semComprovante && data >= inicioPeriodo && data <= fimPeriodo;
    })
    .sort((a, b) => dataFinanceira(b).localeCompare(dataFinanceira(a)));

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
  const inicioSerieISO = granularidade === "diaria" ? `${anoSelecionado}-${pad(mesSelecionado)}-01` : `${anoSelecionado}-01-01`;
  let saldoCorrido = concluidos.filter((l) => dataFinanceira(l) < inicioSerieISO).reduce((s, l) => s + l.valor, 0);

  const dadosFluxo = serieAtual.map((ponto, indice) => {
    saldoCorrido += ponto.entradas - ponto.saidas;
    const comparado = serieComparadaVisivel[indice];
    const periodoLabel = granularidade === "mensal" ? `${MESES[indice]} de ${anoSelecionado}` : `${pad(indice + 1)}/${pad(mesSelecionado)}/${anoSelecionado}`;
    const periodoComparado = comparacaoAtiva && comparado
      ? (granularidade === "mensal" ? `${MESES[indice]} de ${anoComparado}` : `${pad(indice + 1)}/${pad(mesComparado)}/${anoComparado}`)
      : null;
    return {
      label: granularidade === "mensal" ? MESES_CURTOS[indice] : pad(indice + 1),
      periodo: periodoLabel,
      entradas: ponto.entradas,
      saidas: ponto.saidas,
      saldoAcumulado: Number(saldoCorrido.toFixed(2)),
      ...(periodoComparado ? {
        periodoComparado,
        entradasComparado: comparado.entradas,
        saidasComparado: comparado.saidas,
      } : {}),
    };
  });
  const temGrafico = [...serieAtual, ...serieComparadaVisivel].some((ponto) => ponto.entradas || ponto.saidas);

  const gastosCategoria = concluidos
    .filter((l) => l.valor < 0 && dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo)
    .reduce((mapa, l) => {
      mapa.set(l.rubrica, (mapa.get(l.rubrica) || 0) + Math.abs(l.valor));
      return mapa;
    }, new Map());
  const categorias = [...gastosCategoria]
    .map(([nomeCategoria, valor]) => ({ nome: nomeCategoria, valor }))
    .sort((a, b) => b.valor - a.valor);
  const totalCategoria = categorias.reduce((s, c) => s + c.valor, 0);

  // Distribuição por Projeto (movimentação concluída no período + saldo acumulado)
  const projetosFiltrados = projetoSelecionado === "todos"
    ? projetos
    : projetos.filter((p) => String(p.id) === projetoSelecionado);
  const dadosPorProjeto = projetosFiltrados.map((proj) => {
    const doProj = lancamentos.filter((l) => l.projetoId === proj.id && LANCAMENTO_CONCLUIDO.has(l.status));
    const noPeriodo = doProj.filter((l) => dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo);
    const entradas = noPeriodo.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
    const saidas = Math.abs(noPeriodo.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));
    const saldoProj = doProj.filter((l) => dataFinanceira(l) <= fimPeriodo).reduce((s, l) => s + l.valor, 0);
    return { id: proj.id, nome: proj.nome, entradas, saidas, saldo: saldoProj };
  }).filter((item) => item.entradas > 0 || item.saidas > 0 || item.saldo !== 0);

  if (projetoSelecionado === "todos") {
    const doGeral = lancamentos.filter((l) => !l.projetoId && LANCAMENTO_CONCLUIDO.has(l.status));
    const noPeriodo = doGeral.filter((l) => dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo);
    const entradas = noPeriodo.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
    const saidas = Math.abs(noPeriodo.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));
    const saldoGeral = doGeral.filter((l) => dataFinanceira(l) <= fimPeriodo).reduce((s, l) => s + l.valor, 0);
    if (entradas > 0 || saidas > 0 || saldoGeral !== 0) {
      dadosPorProjeto.push({ id: "geral", nome: "Financeiro geral", entradas, saidas, saldo: saldoGeral });
    }
  }
  dadosPorProjeto.sort((a, b) => (b.entradas + b.saidas) - (a.entradas + a.saidas));

  // Distribuição por Conta financeira (respeitando filtro de projeto)
  const contasFiltradas = contasFinanceiras
    .filter((c) => c.ativa !== false)
    .filter((c) => projetoSelecionado === "todos" || c.projetoId === Number(projetoSelecionado))
    .map((conta) => {
      const saldoConta = typeof conta.saldo === "number"
        ? conta.saldo
        : lancamentos
            .filter((l) => l.contaFinanceiraId === conta.id && LANCAMENTO_CONCLUIDO.has(l.status) && dataFinanceira(l) <= fimPeriodo)
            .reduce((s, l) => s + l.valor, 0);
      return { id: conta.id, nome: conta.nome, saldo: Number(saldoConta.toFixed(2)) };
    })
    .sort((a, b) => Math.abs(b.saldo) - Math.abs(a.saldo));

  const dadosDistribuicao = abaDistribuicao === "projeto" ? dadosPorProjeto : contasFiltradas;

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
      <PageHeader title="Visão financeira" subtitle="Resumo dos lançamentos concluídos, gráficos de fluxo e pendências operacionais">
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

      {resumoPatrimonio && (
        <section className="financeiro-patrimonio-card" aria-label="Resumo patrimonial">
          <div className="financeiro-patrimonio-head">
            <span className="financeiro-patrimonio-rotulo"><Landmark size={14} aria-hidden="true" /> Patrimônio</span>
            <span className="financeiro-patrimonio-badge">
              {resumoPatrimonio.itensAtivos} {resumoPatrimonio.itensAtivos === 1 ? "item ativo" : "itens ativos"}
            </span>
          </div>
          <div className="financeiro-patrimonio-grid">
            <div className="financeiro-patrimonio-item destaque">
              <small>Patrimônio total</small>
              <strong>{fmtBRL(resumoPatrimonio.patrimonioTotal)}</strong>
            </div>
            <div className="financeiro-patrimonio-item">
              <small>Saldo em contas</small>
              <strong>{fmtBRL(resumoPatrimonio.saldoContas)}</strong>
            </div>
            <div className="financeiro-patrimonio-item">
              <small>Inventário ativo</small>
              <strong>{fmtBRL(resumoPatrimonio.valorInventarioAtivo)}</strong>
              <span className="financeiro-patrimonio-detalhe">
                Consumo {fmtBRL(resumoPatrimonio.valorItensConsumo)} · Permanente (valor de aquisição) {fmtBRL(resumoPatrimonio.valorItensPermanentesAquisicao)}
              </span>
            </div>
          </div>
        </section>
      )}

      <Card padding={sp.s5}>
        <div className="financeiro-home-section-head">
          <div>
            <h2>Fluxo de caixa por {granularidade === "mensal" ? "mês" : "dia"}</h2>
            <p>{granularidade === "mensal" ? `Entradas, saídas e saldo acumulado de ${anoSelecionado}${periodo.tipo === "ano" ? "." : `, com ${MESES[mesSelecionado - 1]} em destaque.`}` : `Entradas, saídas e saldo acumulado de ${MESES[mesSelecionado - 1]} de ${anoSelecionado}.`}</p>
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
          <span><i className="financeiro-legend-line financeiro-legend-balance" /> Saldo acumulado</span>
          {comparacaoAtiva && <span><i className="financeiro-legend-dot financeiro-legend-previous" /> Comparação: {comparacaoAtiva.label}</span>}
        </div>
        {temGrafico ? (
          <div
            className="financeiro-recharts-box"
            role="group"
            aria-label={`Entradas e saídas por ${granularidade === "mensal" ? "mês" : "dia"} de ${anoSelecionado}${comparacaoAtiva ? `, comparação com ${comparacaoAtiva.label}` : ""}`}
          >
            <ResponsiveContainer width="100%" height={280} initialDimension={{ width: 720, height: 280 }}>
              <ComposedChart data={dadosFluxo} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--c-n100)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--c-n500)", fontSize: 12 }} axisLine={{ stroke: "var(--c-n200)" }} tickLine={false} />
                <YAxis tickFormatter={eixoBRL} tick={{ fill: "var(--c-n500)", fontSize: 11, fontFamily: "'IBM Plex Mono', monospace" }} axisLine={false} tickLine={false} width={76} />
                <ReferenceLine y={0} stroke="var(--c-n200)" />
                <Tooltip content={<TooltipFluxo />} />
                {comparacaoAtiva && <Bar dataKey="entradasComparado" name="Entradas (comp.)" fill="var(--c-g200)" radius={[3, 3, 0, 0]} maxBarSize={14} />}
                {comparacaoAtiva && <Bar dataKey="saidasComparado" name="Saídas (comp.)" fill="#e6bc9f" radius={[3, 3, 0, 0]} maxBarSize={14} />}
                <Bar dataKey="entradas" name="Entradas" fill="var(--c-g500)" radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Bar dataKey="saidas" name="Saídas" fill="#bc7442" radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Line type="monotone" dataKey="saldoAcumulado" name="Saldo acumulado" stroke="var(--c-info)" strokeWidth={2.2} dot={{ r: 3, fill: "var(--c-info)" }} activeDot={{ r: 5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="financeiro-home-empty">Ainda não há lançamentos concluídos para este projeto e período.</p>}
      </Card>

      <div className="financeiro-home-lower">
        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div><h2>Gastos por categoria</h2><p>Composição das saídas concluídas no período selecionado.</p></div>
          </div>
          {categorias.length ? (
            <div className="financeiro-donut-layout">
              <div className="financeiro-donut-wrap" role="img" aria-label={`Gastos por categoria totalizando ${fmtBRL(totalCategoria)}`}>
                <ResponsiveContainer width="100%" height={220} initialDimension={{ width: 220, height: 220 }}>
                  <PieChart>
                    <Pie
                      data={categorias}
                      dataKey="valor"
                      nameKey="nome"
                      cx="50%"
                      cy="50%"
                      innerRadius="64%"
                      outerRadius="88%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categorias.map((categoria, indice) => (
                        <Cell key={categoria.nome} fill={CORES_CATEGORIA[indice % CORES_CATEGORIA.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<TooltipCategoria total={totalCategoria} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="financeiro-donut-center">
                  <small>Total saídas</small>
                  <strong>{fmtBRL(totalCategoria)}</strong>
                </div>
              </div>
              <div className="financeiro-donut-legend">
                {categorias.slice(0, 6).map((categoria, indice) => (
                  <div className="financeiro-donut-legend-row" key={categoria.nome}>
                    <span className="financeiro-donut-legend-name">
                      <i style={{ background: CORES_CATEGORIA[indice % CORES_CATEGORIA.length] }} />
                      <span>{categoria.nome}</span>
                    </span>
                    <strong>
                      {fmtBRL(categoria.valor)} <small>· {Math.round((categoria.valor / totalCategoria) * 100)}%</small>
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="financeiro-home-empty">Nenhum gasto concluído neste período.</p>}
        </Card>

        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div>
              <h2>Acompanhamento operacional</h2>
              <p>{abaOperacional === "vencimentos" ? `Contas a pagar e a receber em ${periodoResumo.toLowerCase()}.` : `Saídas sem comprovante anexado em ${periodoResumo.toLowerCase()}.`}</p>
            </div>
            <div className="financeiro-home-tabs" role="tablist" aria-label="Abas do acompanhamento operacional">
              <button
                type="button"
                role="tab"
                aria-selected={abaOperacional === "vencimentos"}
                className={`financeiro-home-tab mdca-focus ${abaOperacional === "vencimentos" ? "active" : ""}`}
                onClick={() => setAbaOperacional("vencimentos")}
              >
                Vencimentos ({pendencias.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={abaOperacional === "nf"}
                className={`financeiro-home-tab mdca-focus ${abaOperacional === "nf" ? "active" : ""}`}
                onClick={() => setAbaOperacional("nf")}
              >
                Sem comprovante ({pendenciasNF.length})
              </button>
            </div>
          </div>
          {abaOperacional === "vencimentos" ? (
            pendencias.length ? (
              <div className="financeiro-due-list">
                {pendencias.slice(0, 5).map((l) => {
                  const projeto = projetos.find((p) => p.id === l.projetoId)?.nome || "Financeiro geral";
                  const venceu = l.vencimentoISO < dataLocalISO(hojeData);
                  return (
                    <button key={l.id} type="button" className="financeiro-due-row mdca-focus" onClick={() => onAbrirLancamento(l)}>
                      <span className={`financeiro-due-date ${venceu ? "overdue" : ""}`}>{l.vencimentoISO.slice(8, 10)}<small>{MESES_CURTOS[Number(l.vencimentoISO.slice(5, 7)) - 1]}</small></span>
                      <span className="financeiro-due-copy"><strong>{l.descricao}</strong><small>{projeto} · {venceu ? "Vencido" : l.valor < 0 ? "A pagar" : "A receber"}</small></span>
                      <strong className={l.valor < 0 ? "financeiro-due-out" : "financeiro-due-in"}>{fmtBRL(Math.abs(l.valor))}</strong>
                    </button>
                  );
                })}
              </div>
            ) : <p className="financeiro-home-empty">Nenhum vencimento neste período.</p>
          ) : (
            pendenciasNF.length ? (
              <div className="financeiro-due-list">
                {pendenciasNF.slice(0, 5).map((l) => {
                  const projeto = projetos.find((p) => p.id === l.projetoId)?.nome || "Financeiro geral";
                  const dataRef = dataFinanceira(l);
                  return (
                    <button key={l.id} type="button" className="financeiro-due-row mdca-focus" onClick={() => onAbrirLancamento(l)}>
                      <span className="financeiro-due-date nf-pending" aria-hidden="true"><FileWarning size={16} /></span>
                      <span className="financeiro-due-copy"><strong>{l.descricao || l.rubrica}</strong><small>{projeto} · {l.rubrica} · {dataRef.slice(8, 10)}/{dataRef.slice(5, 7)}</small></span>
                      <strong className="financeiro-due-out">{fmtBRL(Math.abs(l.valor))}</strong>
                    </button>
                  );
                })}
              </div>
            ) : <p className="financeiro-home-empty">Todas as saídas do período têm comprovante anexado.</p>
          )}
          <button type="button" className="financeiro-home-link mdca-focus" onClick={onVerLancamentos}>Ver todos os lançamentos <ChevronRight size={16} /></button>
        </Card>
      </div>

      <Card padding={sp.s5}>
        <div className="financeiro-home-section-head">
          <div>
            <h2>Distribuição financeira</h2>
            <p>{abaDistribuicao === "projeto" ? `Entradas e saídas concluídas por projeto em ${periodoResumo.toLowerCase()}.` : "Saldo realizado por conta financeira ativa."}</p>
          </div>
          <div className="financeiro-home-tabs" role="tablist" aria-label="Visão da distribuição financeira">
            <button
              type="button"
              role="tab"
              aria-selected={abaDistribuicao === "projeto"}
              className={`financeiro-home-tab mdca-focus ${abaDistribuicao === "projeto" ? "active" : ""}`}
              onClick={() => setAbaDistribuicao("projeto")}
            >
              Por Projeto
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={abaDistribuicao === "conta"}
              className={`financeiro-home-tab mdca-focus ${abaDistribuicao === "conta" ? "active" : ""}`}
              onClick={() => setAbaDistribuicao("conta")}
            >
              Por Conta financeira
            </button>
          </div>
        </div>
        {dadosDistribuicao.length ? (
          <div
            className="financeiro-recharts-box"
            role="group"
            aria-label={abaDistribuicao === "projeto" ? "Distribuição financeira por projeto" : "Distribuição financeira por conta financeira"}
          >
            <ResponsiveContainer width="100%" height={Math.max(200, dadosDistribuicao.length * 48 + 32)} initialDimension={{ width: 720, height: 220 }}>
              <BarChart data={dadosDistribuicao} layout="vertical" margin={{ top: 8, right: 32, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--c-n100)" horizontal={false} />
                <XAxis type="number" tickFormatter={eixoBRL} tick={{ fill: "var(--c-n500)", fontSize: 11, fontFamily: "'IBM Plex Mono', monospace" }} axisLine={{ stroke: "var(--c-n200)" }} tickLine={false} />
                <YAxis type="category" dataKey="nome" width={170} tick={{ fill: "var(--c-n700)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <ReferenceLine x={0} stroke="var(--c-n200)" />
                <Tooltip content={<TooltipDistribuicao aba={abaDistribuicao} />} />
                {abaDistribuicao === "projeto" ? (
                  <>
                    <Bar dataKey="entradas" name="Entradas" fill="var(--c-g500)" radius={[0, 4, 4, 0]} maxBarSize={16} />
                    <Bar dataKey="saidas" name="Saídas" fill="#bc7442" radius={[0, 4, 4, 0]} maxBarSize={16} />
                  </>
                ) : (
                  <Bar dataKey="saldo" name="Saldo" radius={[0, 4, 4, 0]} maxBarSize={20}>
                    {dadosDistribuicao.map((conta) => (
                      <Cell key={conta.id} fill={conta.saldo < 0 ? "var(--c-danger)" : "var(--c-g500)"} />
                    ))}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="financeiro-home-empty">
            {abaDistribuicao === "projeto" ? "Sem movimentações por projeto para este filtro." : "Nenhuma conta financeira ativa para este filtro."}
          </p>
        )}
      </Card>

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
