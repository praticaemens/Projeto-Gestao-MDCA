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
from datetime import UTC, date, datetime
from decimal import ROUND_HALF_UP, Decimal
from io import BytesIO
from zoneinfo import ZoneInfo

from sqlalchemy import Select, extract, func, or_, select
from sqlalchemy.orm import Session

from app.models.dominio import STATUS_CONCLUIDOS, StatusItem, TipoItem, TipoLancamento
from app.models.financeiro import Categoria, ContaFinanceira, Item, Lancamento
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
CENTAVO = Decimal("0.01")
FUSO_NEGOCIO = ZoneInfo("America/Sao_Paulo")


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


def _filtro_itens_projeto(consulta: Select, filtro: FiltroProjeto) -> Select:
    """Aplica o mesmo escopo atual de projeto usado em consultas financeiras."""
    if filtro.geral:
        return consulta.where(Item.projeto_id.is_(None))
    if filtro.projeto_id is not None:
        return consulta.where(Item.projeto_id == filtro.projeto_id)
    if filtro.projetos_permitidos is not None:
        return consulta.where(Item.projeto_id.in_(filtro.projetos_permitidos))
    return consulta


def composicao_patrimonial(db: Session, filtro: FiltroProjeto, referencia: date) -> dict:
    """Calcula uma composição histórica pela data de aquisição/baixa.

    O saldo contém somente movimentos concluídos (Recebido/Pago), não
    excluídos e lançados até a referência. Bens permanentes usam o valor de
    aquisição integral, sem depreciação. Uma baixa futura não remove o bem de
    uma referência anterior à baixa.
    """
    gerado = datetime.now(UTC).astimezone(FUSO_NEGOCIO)
    saldo_query = _ativos(
        select(
            ContaFinanceira.id,
            ContaFinanceira.nome,
            func.coalesce(func.sum(valor_com_sinal()), 0).label("saldo"),
        ).join(ContaFinanceira, ContaFinanceira.id == Lancamento.conta_financeira_id),
        filtro,
    ).where(_concluido(), Lancamento.data <= referencia).group_by(ContaFinanceira.id, ContaFinanceira.nome)
    linhas_saldo = db.execute(saldo_query.order_by(ContaFinanceira.nome, ContaFinanceira.id)).all()
    saldos = [
        {"contaId": int(r.id), "conta": r.nome, "saldo": Decimal(r.saldo).quantize(CENTAVO)}
        for r in linhas_saldo
    ]
    saldo_total = sum((r["saldo"] for r in saldos), ZERO).quantize(CENTAVO)

    baixado_depois = (
        Item.status.in_((StatusItem.BAIXADO, StatusItem.EXTRAVIADO))
        & Item.data_baixa.is_not(None)
        & (Item.data_baixa > referencia)
    )
    consulta_itens = (
        select(Item, Categoria.nome.label("categoria"))
        .join(Categoria, Categoria.id == Item.categoria_id)
        .where(
            Item.tipo == TipoItem.PERMANENTE,
            Item.data_aquisicao <= referencia,
            or_(
                Item.status.in_((StatusItem.EM_ESTOQUE, StatusItem.EM_USO, StatusItem.EM_MANUTENCAO)),
                baixado_depois,
            ),
        )
    )
    consulta_itens = _filtro_itens_projeto(consulta_itens, filtro)
    bens = []
    for item, categoria in db.execute(consulta_itens.order_by(Item.nome, Item.id)).all():
        valor = (Decimal(item.valor_unitario) * item.quantidade).quantize(CENTAVO, rounding=ROUND_HALF_UP)
        bens.append({
            "id": int(item.id),
            "nome": item.nome,
            "categoria": categoria,
            "projetoId": item.projeto_id,
            "quantidade": item.quantidade,
            "valorUnitario": Decimal(item.valor_unitario).quantize(CENTAVO),
            "valorTotal": valor,
            "dataAquisicao": item.data_aquisicao,
        })
    valor_bens = sum((i["valorTotal"] for i in bens), ZERO).quantize(CENTAVO)
    total = (saldo_total + valor_bens).quantize(CENTAVO)
    return {
        "referencia": referencia,
        "geradoEm": gerado,
        "saldos": saldos,
        "saldoContas": saldo_total,
        "itens": bens,
        "valorItensPermanentesAquisicao": valor_bens,
        "patrimonioTotal": total,
    }


def exportar_composicao_patrimonial(relatorio: dict, formato: str) -> tuple[bytes, str, str]:
    """Gera PDF ou XLSX a partir do mesmo objeto usado pela consulta da tela."""
    if formato == "pdf":
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import mm
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        arquivo = BytesIO()
        doc = SimpleDocTemplate(arquivo, pagesize=landscape(A4), rightMargin=14 * mm, leftMargin=14 * mm)
        estilos = getSampleStyleSheet()
        conteudo = [
            Paragraph("Composição patrimonial", estilos["Title"]),
            Paragraph(f"Referência: {relatorio['referencia'].strftime('%d/%m/%Y')}", estilos["Normal"]),
            Paragraph(f"Gerado em: {relatorio['geradoEm'].strftime('%d/%m/%Y %H:%M %Z')}", estilos["Normal"]),
            Spacer(1, 8 * mm),
            Paragraph("Bens permanentes ativos na referência (valor de aquisição)", estilos["Heading2"]),
        ]
        linhas_bens = [["Bem", "Categoria", "Projeto", "Qtd.", "Aquisição", "Valor unitário", "Valor total"]]
        linhas_bens.extend([
            [b["nome"], b["categoria"], str(b["projetoId"] or "Geral"), str(b["quantidade"]),
             b["dataAquisicao"].strftime("%d/%m/%Y"), f"R$ {b['valorUnitario']:,.2f}", f"R$ {b['valorTotal']:,.2f}"]
            for b in relatorio["itens"]
        ])
        tabela_bens = Table(linhas_bens, repeatRows=1)
        tabela_bens.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8f1eb")),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5ce")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ]))
        conteudo.extend([tabela_bens, Spacer(1, 8 * mm), Paragraph("Saldos financeiros realizados", estilos["Heading2"])])
        linhas_saldos = [["Conta", "Saldo"]] + [[s["conta"], f"R$ {s['saldo']:,.2f}"] for s in relatorio["saldos"]]
        linhas_saldos.append(["Saldo financeiro total", f"R$ {relatorio['saldoContas']:,.2f}"])
        tabela_saldos = Table(linhas_saldos, repeatRows=1)
        tabela_saldos.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8f1eb")),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5ce")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ]))
        conteudo.extend([tabela_saldos, Spacer(1, 5 * mm), Paragraph(
            f"Patrimônio total: R$ {relatorio['patrimonioTotal']:,.2f}", estilos["Heading2"]
        )])
        doc.build(conteudo)
        return arquivo.getvalue(), "application/pdf", "patrimonio.pdf"

    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    pasta = Workbook()
    planilha = pasta.active
    planilha.title = "Patrimônio"
    planilha.append(["Composição patrimonial"])
    planilha.append(["Referência", relatorio["referencia"].isoformat()])
    planilha.append(["Gerado em", relatorio["geradoEm"].isoformat()])
    planilha.append([])
    planilha.append(["Bens permanentes ativos na referência (valor de aquisição)"])
    planilha.append(["ID", "Bem", "Categoria", "Projeto ID", "Quantidade", "Data de aquisição", "Valor unitário", "Valor total"])
    for b in relatorio["itens"]:
        planilha.append([b["id"], b["nome"], b["categoria"], b["projetoId"], b["quantidade"], b["dataAquisicao"].isoformat(), float(b["valorUnitario"]), float(b["valorTotal"])])
    inicio_saldos = planilha.max_row + 2
    planilha.cell(inicio_saldos, 1, "Saldos financeiros realizados")
    planilha.cell(inicio_saldos + 1, 1, "Conta")
    planilha.cell(inicio_saldos + 1, 2, "Saldo")
    for offset, s in enumerate(relatorio["saldos"], start=inicio_saldos + 2):
        planilha.cell(offset, 1, s["conta"])
        planilha.cell(offset, 2, float(s["saldo"]))
    row_total = inicio_saldos + 2 + len(relatorio["saldos"])
    planilha.cell(row_total, 1, "Saldo financeiro total")
    planilha.cell(row_total, 2, float(relatorio["saldoContas"]))
    planilha.cell(row_total + 1, 1, "Valor de aquisição dos bens permanentes")
    planilha.cell(row_total + 1, 2, float(relatorio["valorItensPermanentesAquisicao"]))
    planilha.cell(row_total + 2, 1, "Patrimônio total")
    planilha.cell(row_total + 2, 2, float(relatorio["patrimonioTotal"]))
    for cell in planilha[7]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="176B4D")
    for coluna in "ABCDEFGH":
        planilha.column_dimensions[coluna].width = 22
    planilha.freeze_panes = "A8"
    arquivo = BytesIO()
    pasta.save(arquivo)
    return arquivo.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "patrimonio.xlsx"
