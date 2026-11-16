function SeletorPeriodo({ periodo, onChange, id, permitirTodos = false, permitirPersonalizado = false }) {
  const opcoes = [
    ...(permitirTodos ? [["todos", "Todos"]] : []),
    ["dia", "Dia"], ["mes", "Mês"], ["ano", "Ano"],
    ...(permitirPersonalizado ? [["personalizado", "Intervalo"]] : []),
  ];
  const atualizar = (campo, valor) => {
    if (["dia", "mes", "ano"].includes(campo) && !valor) return;
    onChange({ ...periodo, [campo]: valor });
  };
  return <div className="financeiro-period-picker">
    <div className="financeiro-period-modes" role="group" aria-label="Tipo de período">
      {opcoes.map(([valor, rotulo]) => <button key={valor} type="button" className={periodo.tipo === valor ? "active" : ""} aria-pressed={periodo.tipo === valor} onClick={() => atualizar("tipo", valor)}>{rotulo}</button>)}
    </div>
    {periodo.tipo === "dia" && <label htmlFor={`${id}-dia`}>Escolha o dia<input id={`${id}-dia`} type="date" value={periodo.dia} onChange={(e) => atualizar("dia", e.target.value)} /></label>}
    {periodo.tipo === "mes" && <label htmlFor={`${id}-mes`}>Escolha o mês<input id={`${id}-mes`} type="month" value={periodo.mes} onChange={(e) => atualizar("mes", e.target.value)} /></label>}
    {periodo.tipo === "ano" && <label htmlFor={`${id}-ano`}>Ano<input id={`${id}-ano`} type="number" min="2000" max="2100" value={periodo.ano} onChange={(e) => atualizar("ano", Number(e.target.value))} /></label>}
    {periodo.tipo === "personalizado" && <div className="financeiro-period-range">
      <label htmlFor={`${id}-inicio`}>De<input id={`${id}-inicio`} type="date" value={periodo.inicio} max={periodo.fim || undefined} onChange={(e) => atualizar("inicio", e.target.value)} /></label>
      <label htmlFor={`${id}-fim`}>Até<input id={`${id}-fim`} type="date" value={periodo.fim} min={periodo.inicio || undefined} onChange={(e) => atualizar("fim", e.target.value)} /></label>
    </div>}
  </div>;
}

export { SeletorPeriodo };
