"""Painel financeiro e prestacao de contas — as contas que
`PainelFinanceiro.jsx` e `PrestacaoContasScreen.jsx` fazem hoje sobre a lista
inteira, feitas no banco.

Semantica da tela, mantida:

- saldo: lancamentos concluidos (Pago/Recebido) com data ate o fim do periodo;
- entradas/saidas do periodo: concluidos com data dentro do periodo;
- vencimentos: nao concluidos com vencimento dentro do periodo;
- gastos por categoria: saidas concluidas dentro do periodo;
- prestacao de contas: soma com sinal por rubrica, de TODOS os status.
"""

import calendar
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import Select, extract, func, select
from sqlalchemy.orm import Session

from app.models.dominio import STATUS_CONCLUIDOS, TipoLancamento
from app.models.financeiro import Categoria, Lancamento
from app.schemas.relatorios import (
    GastoCategoria,
    LinhaPrestacao,
    PontoSerie,
    PrestacaoContas,
    PrestacaoMensal,
    LinhaPrestacaoMensal,
    ResumoPainel,
    Serie,
    Vencimentos,
)
from app.services import lancamentos
from app.services.filtros import FiltroProjeto, aplicar_projeto, so_entradas, so_saidas, valor_com_sinal

ZERO = Decimal("0")


def _ativos(consulta: Select, filtro: FiltroProjeto) -> Select:
    return aplicar_projeto(consulta.where(Lancamento.excluido_em.is_(None)), filtro)


def _concluido():
    return Lancamento.status.in_(STATUS_CONCLUIDOS)


def periodo_padrao(inicio: date | None, fim: date | None) -> tuple[date, date]:
    """Sem periodo, o mes corrente — o padrao da tela (`periodoInicial()`)."""
    hoje = date.today()
    if inicio is None and fim is None:
        return hoje.replace(day=1), hoje.replace(day=calendar.monthrange(hoje.year, hoje.month)[1])
    return inicio or date(1900, 1, 1), fim or hoje


def _percentual(parte: Decimal, total: Decimal) -> int:
    if not total:
        return 0
    return int((parte * 100 / total).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def resumo(db: Session, filtro: FiltroProjeto, inicio: date, fim: date, limite: int) -> ResumoPainel:
    saldo = db.scalar(
        _ativos(select(func.coalesce(func.sum(valor_com_sinal()), 0)), filtro).where(
            _concluido(), Lancamento.data <= fim
        )
    )
    entradas, saidas = db.execute(
        _ativos(
            select(func.coalesce(func.sum(so_entradas()), 0), func.coalesce(func.sum(so_saidas()), 0)),
            filtro,
        ).where(_concluido(), Lancamento.data.between(inicio, fim))
    ).one()

    pendente = (~_concluido(), Lancamento.vencimento.between(inicio, fim))
    total, a_pagar, a_receber = db.execute(
        _ativos(
            select(
                func.count(),
                func.count().filter(Lancamento.tipo == TipoLancamento.SAIDA),
                func.count().filter(Lancamento.tipo == TipoLancamento.ENTRADA),
            ),
            filtro,
        ).where(*pendente)
    ).one()
    itens = db.scalars(
        _ativos(lancamentos.base(), filtro)
        .where(*pendente)
        .order_by(Lancamento.vencimento, Lancamento.id)
        .limit(limite)
    ).unique()

    gastos = db.execute(
        _ativos(
            select(Categoria.nome, func.sum(Lancamento.valor).label("valor")).join(
                Categoria, Categoria.id == Lancamento.categoria_id
            ),
            filtro,
        )
        .where(_concluido(), Lancamento.tipo == TipoLancamento.SAIDA, Lancamento.data.between(inicio, fim))
        .group_by(Categoria.nome)
        .order_by(func.sum(Lancamento.valor).desc(), Categoria.nome)
    ).all()
    total_gastos = sum((Decimal(g.valor) for g in gastos), ZERO)

    return ResumoPainel(
        inicio=inicio,
        fim=fim,
        saldo=Decimal(saldo),
        entradas=Decimal(entradas),
        saidas=Decimal(saidas),
        vencimentos=Vencimentos(
            total=total, a_pagar=a_pagar, a_receber=a_receber,
            itens=[lancamentos.saida(lanc) for lanc in itens],
        ),
        gastos_por_categoria=[
            GastoCategoria(nome=g.nome, valor=Decimal(g.valor), percentual=_percentual(Decimal(g.valor), total_gastos))
            for g in gastos
        ],
        total_gastos=total_gastos,
    )


def serie(db: Session, filtro: FiltroProjeto, ano: int, mes: int | None) -> Serie:
    """Barras do grafico: por mes do ano, ou por dia do mes. Periodos sem
    movimento vem com zero, para o eixo ter todos os pontos."""
    if mes:
        dias = calendar.monthrange(ano, mes)[1]
        inicio, fim = date(ano, mes, 1), date(ano, mes, dias)
        parte = extract("day", Lancamento.data)
        rotulos = [f"{ano}-{mes:02d}-{d:02d}" for d in range(1, dias + 1)]
    else:
        inicio, fim = date(ano, 1, 1), date(ano, 12, 31)
        parte = extract("month", Lancamento.data)
        rotulos = [f"{ano}-{m:02d}" for m in range(1, 13)]

    linhas = db.execute(
        _ativos(
            select(parte.label("n"), func.sum(so_entradas()), func.sum(so_saidas())), filtro
        )
        .where(_concluido(), Lancamento.data.between(inicio, fim))
        .group_by(parte)
    ).all()
    por_indice = {int(n): (Decimal(e), Decimal(s)) for n, e, s in linhas}
    return Serie(
        granularidade="diaria" if mes else "mensal",
        ano=ano,
        mes=mes,
        pontos=[
            PontoSerie(periodo=r, entradas=por_indice.get(i, (ZERO, ZERO))[0], saidas=por_indice.get(i, (ZERO, ZERO))[1])
            for i, r in enumerate(rotulos, start=1)
        ],
    )


def anos(db: Session, filtro: FiltroProjeto) -> list[int]:
    """Anos com lancamento, mais o atual — as opcoes de "Comparar com"."""
    ano = extract("year", Lancamento.data)
    encontrados = {int(a) for a in db.scalars(_ativos(select(ano).distinct(), filtro))}
    return sorted(encontrados | {date.today().year}, reverse=True)


def prestacao(
    db: Session, filtro: FiltroProjeto, inicio: date | None, fim: date | None, apenas_concluidos: bool
) -> PrestacaoContas:
    consulta = _ativos(
        select(
            Categoria.nome, Categoria.tipo, func.count(), func.coalesce(func.sum(valor_com_sinal()), 0)
        ).join(Categoria, Categoria.id == Lancamento.categoria_id),
        filtro,
    )
    if inicio:
        consulta = consulta.where(Lancamento.data >= inicio)
    if fim:
        consulta = consulta.where(Lancamento.data <= fim)
    if apenas_concluidos:
        consulta = consulta.where(_concluido())
    # Saidas primeiro, na ordem de cadastro das categorias — a ordem da tela.
    linhas = db.execute(
        consulta.group_by(Categoria.id, Categoria.nome, Categoria.tipo).order_by(
            Categoria.tipo.desc(), Categoria.id
        )
    ).all()
    itens = [LinhaPrestacao(rubrica=n, tipo=t, registros=c, total=Decimal(v)) for n, t, c, v in linhas]
    total_entradas = sum((i.total for i in itens if i.tipo == TipoLancamento.ENTRADA), ZERO)
    total_saidas = -sum((i.total for i in itens if i.tipo == TipoLancamento.SAIDA), ZERO)
    return PrestacaoContas(
        itens=itens,
        total_entradas=total_entradas,
        total_saidas=total_saidas,
        resultado=total_entradas - total_saidas,
    )


def prestacao_mensal(db: Session, filtro: FiltroProjeto, inicio: date, fim: date) -> PrestacaoMensal:
    """Apuracao mensal que separa realizado, previsto, vencido e saídas sem
    comprovante anexado. A pendencia documental vem da relacao no banco, nao
    de uma marcacao manual ou do status financeiro.
    """
    consulta = _ativos(select(Lancamento), filtro).where(Lancamento.data.between(inicio, fim))
    lancamentos_mes = db.scalars(consulta).all()
    grupos: dict[tuple[str, str], dict] = {}
    entradas = saidas = realizado = previsto = vencido = ZERO
    pendencias = []

    for lanc in lancamentos_mes:
        if lanc.tipo == TipoLancamento.SAIDA and lanc.comprovante is None:
            pendencias.append(lancamentos.saida(lanc))
        if lanc.status == "Aguardando NF":
            continue

        rubrica = lanc.categoria.nome
        tipo = lanc.tipo
        chave = (rubrica, tipo)
        grupo = grupos.setdefault(chave, {"registros": 0, "realizados": ZERO, "previstos": ZERO, "vencidos": ZERO})
        grupo["registros"] += 1
        valor = lanc.valor
        classe = None
        if lanc.status in ("Pago", "Recebido"):
            classe = "realizados"
        elif lanc.status in ("A pagar", "A receber"):
            classe = "previstos"
        elif lanc.status == "Vencido":
            classe = "vencidos"
        if classe is None:
            continue
        grupo[classe] += valor
        if tipo == TipoLancamento.ENTRADA:
            entradas += valor
        else:
            saidas += valor
        if classe == "realizados":
            realizado += valor
        elif classe == "previstos":
            previsto += valor
        else:
            vencido += valor

    itens = []
    for (rubrica, tipo), valores in sorted(grupos.items(), key=lambda x: (x[0][1], x[0][0].casefold())):
        total = valores["realizados"] + valores["previstos"] + valores["vencidos"]
        itens.append(LinhaPrestacaoMensal(rubrica=rubrica, tipo=tipo, **valores, total=total))
    return PrestacaoMensal(
        inicio=inicio,
        fim=fim,
        itens=itens,
        total_entradas=entradas,
        total_saidas=saidas,
        resultado=entradas - saidas,
        realizados=realizado,
        previstos=previsto,
        vencidos=vencido,
        pendencias_nf=pendencias,
    )
