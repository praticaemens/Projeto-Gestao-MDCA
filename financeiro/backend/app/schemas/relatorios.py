"""Painel financeiro (`PainelFinanceiro.jsx`) e prestacao de contas
(`PrestacaoContasScreen.jsx`). O que a tela hoje calcula sobre a lista
inteira passa a vir pronto daqui."""

from datetime import date
from typing import Literal

from pydantic import Field

from app.schemas.comum import Dinheiro, ModeloDaApi
from app.schemas.lancamento import LancamentoSaida


class GastoCategoria(ModeloDaApi):
    nome: str
    valor: Dinheiro
    # 0 a 100, arredondado como a tela arredonda.
    percentual: int


class Vencimentos(ModeloDaApi):
    total: int
    a_pagar: int
    a_receber: int
    # Os primeiros por data de vencimento (a tela mostra 4).
    itens: list[LancamentoSaida]


class ResumoPainel(ModeloDaApi):
    inicio: date
    fim: date
    # Concluidos ate `fim`, desde sempre.
    saldo: Dinheiro
    # Concluidos dentro do periodo.
    entradas: Dinheiro
    saidas: Dinheiro
    vencimentos: Vencimentos
    gastos_por_categoria: list[GastoCategoria]
    total_gastos: Dinheiro


class PontoSerie(ModeloDaApi):
    # "2026-03" na serie mensal, "2026-03-15" na diaria.
    periodo: str
    entradas: Dinheiro
    saidas: Dinheiro


class Serie(ModeloDaApi):
    granularidade: Literal["mensal", "diaria"]
    ano: int
    mes: int | None
    pontos: list[PontoSerie]


class LinhaPrestacao(ModeloDaApi):
    rubrica: str
    tipo: str
    registros: int
    # Com sinal: saidas negativas.
    total: Dinheiro


class PrestacaoContas(ModeloDaApi):
    itens: list[LinhaPrestacao]
    total_entradas: Dinheiro
    total_saidas: Dinheiro
    resultado: Dinheiro


class LinhaPrestacaoMensal(ModeloDaApi):
    rubrica: str
    tipo: str
    registros: int
    realizados: Dinheiro
    previstos: Dinheiro
    vencidos: Dinheiro
    total: Dinheiro


class PrestacaoMensal(ModeloDaApi):
    inicio: date
    fim: date
    itens: list[LinhaPrestacaoMensal]
    total_entradas: Dinheiro
    total_saidas: Dinheiro
    resultado: Dinheiro
    realizados: Dinheiro
    previstos: Dinheiro
    vencidos: Dinheiro
    pendencias_nf: list[LancamentoSaida] = Field(alias="pendenciasNF")
