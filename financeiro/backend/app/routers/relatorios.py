"""Painel financeiro (visao geral) e prestacao de contas."""

import calendar
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.auth.dependencies import PodePrestacao, PodeVer
from app.core.db import get_db
from app.core.erros import invalido
from app.schemas.relatorios import PrestacaoContas, PrestacaoMensal, ResumoPainel, Serie
from app.services import relatorios
from app.services.acesso_projeto import escopar_filtro_projeto
from app.services.filtros import conferir_periodo, ler_projeto

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]
Projeto = Annotated[str | None, Query(description="id, 'geral' ou 'todos'")]


@router.get("/painel/resumo", response_model=ResumoPainel, tags=["painel"])
def resumo(
    usuario: PodeVer,
    db: Db,
    projeto: Projeto = None,
    inicio: Annotated[date | None, Query()] = None,
    fim: Annotated[date | None, Query()] = None,
    limite_vencimentos: Annotated[int, Query(ge=1, le=100)] = 10,
) -> ResumoPainel:
    """Cards, gastos por categoria e vencimentos do periodo. Sem periodo, o
    mes corrente."""
    conferir_periodo(inicio, fim)
    inicio, fim = relatorios.periodo_padrao(inicio, fim)
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    return relatorios.resumo(db, filtro, inicio, fim, limite_vencimentos)


@router.get("/painel/serie", response_model=Serie, tags=["painel"])
def serie(
    usuario: PodeVer,
    db: Db,
    ano: Annotated[int, Query(ge=2000, le=2100)],
    mes: Annotated[int | None, Query(ge=1, le=12, description="com mes, a serie e diaria")] = None,
    projeto: Projeto = None,
) -> Serie:
    """Grafico de entradas e saidas. Para "Comparar com", chame de novo com o
    outro ano/mes."""
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    return relatorios.serie(db, filtro, ano, mes)


@router.get("/painel/anos", response_model=list[int], tags=["painel"])
def anos(usuario: PodeVer, db: Db, projeto: Projeto = None) -> list[int]:
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    return relatorios.anos(db, filtro)


@router.get("/prestacao-contas", response_model=PrestacaoContas | PrestacaoMensal, tags=["prestacao de contas"])
def prestacao_contas(
    usuario: PodePrestacao,
    db: Db,
    projeto: Projeto = None,
    inicio: Annotated[date | None, Query()] = None,
    fim: Annotated[date | None, Query()] = None,
    apenas_concluidos: Annotated[bool, Query()] = False,
    modo: Annotated[Literal["mensal"] | None, Query(description="mensal habilita a apuracao por situacao")] = None,
) -> PrestacaoContas | PrestacaoMensal:
    """Total por rubrica. Sem filtro, todo o historico e todos os status —
    como a tela soma hoje."""
    conferir_periodo(inicio, fim)
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    if modo == "mensal":
        if inicio is None or fim is None:
            raise invalido([{"campo": "periodo", "erro": "Informe inicio e fim do mes."}])
        if inicio.day != 1 or inicio.year != fim.year or inicio.month != fim.month:
            raise invalido([{"campo": "periodo", "erro": "Use o primeiro e o ultimo dia do mesmo mes."}])
        if fim.day != calendar.monthrange(fim.year, fim.month)[1]:
            raise invalido([{"campo": "fim", "erro": "Informe o ultimo dia do mes."}])
        return relatorios.prestacao_mensal(db, filtro, inicio, fim)
    return relatorios.prestacao(db, filtro, inicio, fim, apenas_concluidos)


@router.get("/patrimonio/relatorio", tags=["patrimonio"])
def relatorio_patrimonio(
    usuario: PodeVer,
    db: Db,
    referencia: Annotated[date | None, Query()] = None,
    projeto: Projeto = None,
) -> dict:
    """Consulta de patrimônio histórico pela data de referência.

    O mesmo cálculo alimenta os arquivos PDF/XLSX para manter tela e
    exportações conciliadas e sob o mesmo escopo autorizado.
    """
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    return relatorios.composicao_patrimonial(db, filtro, referencia or date.today())


@router.get("/patrimonio/exportacao", response_class=Response, tags=["patrimonio"])
def exportar_patrimonio(
    usuario: PodeVer,
    db: Db,
    formato: Annotated[Literal["pdf", "xlsx"], Query()],
    referencia: Annotated[date | None, Query()] = None,
    projeto: Projeto = None,
) -> Response:
    """Exporta o resultado patrimonial gerado pela consulta autorizada."""
    filtro = escopar_filtro_projeto(ler_projeto(projeto), usuario)
    relatorio = relatorios.composicao_patrimonial(db, filtro, referencia or date.today())
    conteudo, media_type, arquivo = relatorios.exportar_composicao_patrimonial(relatorio, formato)
    return Response(
        content=conteudo,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{arquivo}"'},
    )
