"""Contratos de consulta e gravação de limites orçamentários."""

from decimal import Decimal
from typing import Literal

from pydantic import Field, field_validator

from app.schemas.comum import Dinheiro, ModeloDaApi


class OrcamentoCriacao(ModeloDaApi):
    projeto_id: int = Field(gt=0)
    exercicio: int = Field(ge=2000, le=2100)
    categoria_id: int = Field(gt=0)
    valor_previsto: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    alerta_percentual: int = Field(default=80, ge=1, le=100)
    observacoes: str = Field(default="", max_length=2000)

    @field_validator("observacoes", mode="before")
    @classmethod
    def aparar_observacoes(cls, valor):
        return valor.strip() if isinstance(valor, str) else valor


class OrcamentoEdicao(ModeloDaApi):
    valor_previsto: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    alerta_percentual: int | None = Field(default=None, ge=1, le=100)
    observacoes: str | None = Field(default=None, max_length=2000)

    @field_validator("observacoes", mode="before")
    @classmethod
    def aparar_observacoes(cls, valor):
        return valor.strip() if isinstance(valor, str) else valor


class LinhaOrcamento(ModeloDaApi):
    id: int | None
    projeto_id: int
    projeto: str
    exercicio: int
    categoria_id: int | None
    categoria: str | None
    legado: bool = False
    ids_legados: list[int] = Field(default_factory=list)
    limite: Dinheiro | None
    consumo: Dinheiro
    saldo_disponivel: Dinheiro | None
    valor_excedente: Dinheiro
    alerta_percentual: int | None
    estado: Literal["normal", "excedido", "sem_orcamento", "sem_movimento", "legado"]


class LancamentoOrcamentoPedido(ModeloDaApi):
    """Dados mínimos do gasto que a tela envia para avaliar o limite antes de
    pedir confirmação e gravar o lançamento."""

    projeto_id: int = Field(gt=0)
    categoria_id: int = Field(gt=0)
    exercicio: int = Field(ge=2000, le=2100)
    valor: Decimal = Field(gt=0, max_digits=14, decimal_places=2)


class AvaliacaoOrcamento(ModeloDaApi):
    excede: bool
    limite: Dinheiro | None
    consumo_atual: Dinheiro
    consumo_proposto: Dinheiro
    saldo_disponivel: Dinheiro | None
    excedente: Dinheiro
    requer_confirmacao: bool
    limites_aplicaveis: list["LimiteAplicavel"]


class LimiteAplicavel(ModeloDaApi):
    tipo: Literal["categoria", "projeto_legado"]
    limite: Dinheiro
    consumo_atual: Dinheiro
    consumo_proposto: Dinheiro
    excedente: Dinheiro

