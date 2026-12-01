"""Contratos públicos e administrativos da transparência financeira."""

from datetime import date, datetime
from pydantic import Field, field_validator

from app.schemas.comum import Dinheiro, ModeloDaApi


class MapeamentoPublicoEntrada(ModeloDaApi):
    rotulo_publico: str = Field(min_length=2, max_length=100)

    @field_validator("rotulo_publico", mode="before")
    @classmethod
    def aparar_rotulo(cls, value):
        return value.strip() if isinstance(value, str) else value


class MapeamentoPublicoSaida(ModeloDaApi):
    categoria_id: int
    categoria: str
    rotulo_publico: str


class LinhaTransparencia(ModeloDaApi):
    rotulo_publico: str
    entradas: Dinheiro
    saidas: Dinheiro


class MesTransparencia(ModeloDaApi):
    mes: date
    gerado_em: datetime
    entradas: Dinheiro
    saidas: Dinheiro
    saldo: Dinheiro
    categorias: list[LinhaTransparencia]


class TransparenciaPublica(ModeloDaApi):
    meses: list[MesTransparencia]


class ResultadoPublicacao(ModeloDaApi):
    meses_processados: int
    publicado_em: datetime

