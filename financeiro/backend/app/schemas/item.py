"""Schemas de inventario e bens patrimoniais (E1: US 7 a US 12)."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import Field, field_validator

from app.models.dominio import StatusItem, TipoBaixa, TipoItem
from app.schemas.comum import Dinheiro, ModeloDaApi, Pagina
from app.schemas.lancamento import ComprovanteSaida


def _aparar(cls, v):
    if not isinstance(v, str):
        return v
    limpo = v.strip()
    return limpo


def _aparar_ou_nulo(cls, v):
    if not isinstance(v, str):
        return v
    limpo = v.strip()
    return limpo or None


class ItemSaida(ModeloDaApi):
    id: int
    tipo: TipoItem
    nome: str
    descricao: str
    categoria_id: int
    categoria: str
    projeto_id: int | None
    ciclo_id: int | None
    lancamento_id: int | None
    quantidade: int
    valor_unitario: Dinheiro
    valor_total: Dinheiro
    valor_contabil_atual: Dinheiro
    data_aquisicao: date
    status: StatusItem
    numero_patrimonio: str | None
    localizacao: str | None
    responsavel_id: int | None
    valor_residual: Dinheiro | None
    taxa_depreciacao_anual: Dinheiro | None
    vida_util_meses: int | None
    data_baixa: date | None
    tipo_baixa: TipoBaixa | None
    motivo_baixa: str | None
    observacao_baixa: str | None
    baixado_por: int | None
    comprovante: ComprovanteSaida | None
    criado_em: datetime
    atualizado_em: datetime


class ItemCriacao(ModeloDaApi):
    tipo: TipoItem
    nome: str = Field(min_length=1, max_length=200)
    descricao: str = Field(default="", max_length=2000)
    categoria_id: int
    projeto_id: int | None = None
    ciclo_id: int | None = None
    lancamento_id: int | None = None
    quantidade: int = Field(default=1, ge=1)
    valor_unitario: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=14, decimal_places=2)
    data_aquisicao: date
    status: StatusItem = StatusItem.EM_ESTOQUE
    numero_patrimonio: str | None = Field(default=None, max_length=30)
    localizacao: str | None = Field(default=None, max_length=150)
    responsavel_id: int | None = None
    valor_residual: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    taxa_depreciacao_anual: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    vida_util_meses: int | None = Field(default=None, ge=1, le=1200)

    _aparar_nome_desc = field_validator("nome", "descricao", mode="before")(_aparar)
    _aparar_opc = field_validator("numero_patrimonio", "localizacao", mode="before")(_aparar_ou_nulo)


class ItemEdicao(ModeloDaApi):
    tipo: TipoItem | None = None
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    descricao: str | None = Field(default=None, max_length=2000)
    categoria_id: int | None = None
    projeto_id: int | None = None
    ciclo_id: int | None = None
    lancamento_id: int | None = None
    quantidade: int | None = Field(default=None, ge=1)
    valor_unitario: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    data_aquisicao: date | None = None
    status: StatusItem | None = None
    numero_patrimonio: str | None = Field(default=None, max_length=30)
    localizacao: str | None = Field(default=None, max_length=150)
    responsavel_id: int | None = None
    valor_residual: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    taxa_depreciacao_anual: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    vida_util_meses: int | None = Field(default=None, ge=1, le=1200)

    _aparar_nome_desc = field_validator("nome", "descricao", mode="before")(_aparar)
    _aparar_opc = field_validator("numero_patrimonio", "localizacao", mode="before")(_aparar_ou_nulo)


class ItemBaixa(ModeloDaApi):
    tipo_baixa: TipoBaixa
    motivo_baixa: str = Field(min_length=1, max_length=1000)
    observacao_baixa: str | None = Field(default=None, max_length=2000)
    data_baixa: date | None = None

    _aparar_motivo = field_validator("motivo_baixa", mode="before")(_aparar)

    _aparar_observacao = field_validator("observacao_baixa", mode="before")(_aparar_ou_nulo)


class PaginaItens(Pagina[ItemSaida]):
    valor_total_filtrado: Dinheiro


class ResumoPatrimonio(ModeloDaApi):
    saldo_contas: Dinheiro
    valor_itens_consumo: Dinheiro
    valor_itens_permanentes_aquisicao: Dinheiro
    valor_itens_permanentes_contabil: Dinheiro
    valor_inventario_ativo: Dinheiro
    patrimonio_total: Dinheiro
    itens_ativos: int
    itens_baixados: int
