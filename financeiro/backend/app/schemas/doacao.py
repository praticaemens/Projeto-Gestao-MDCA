"""Consulta privada de doações e exportação."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import Field

from app.models.dominio import FormaPagamento
from app.schemas.comum import Dinheiro, ModeloDaApi, Pagina

TipoDoador = Literal["pessoa", "instituicao", "anonimo", "nao_informado"]


class DoacaoSaida(ModeloDaApi):
    id: int
    data: date
    valor: Dinheiro
    descricao: str
    categoria: str
    projeto_id: int
    pagamento: FormaPagamento
    tipo_doador: TipoDoador
    nome_doador: str | None
    documento_doador: str | None


class TotaisDoacoes(ModeloDaApi):
    valor_total: Dinheiro
    quantidade: int


class PaginaDoacoes(Pagina[DoacaoSaida]):
    totais: TotaisDoacoes


class FiltrosDoacoes(ModeloDaApi):
    """Descrição do contrato para documentação e clientes gerados."""

    inicio: date | None = None
    fim: date | None = None
    doador: TipoDoador | None = None
    valor_minimo: Decimal | None = Field(default=None, ge=0)
    valor_maximo: Decimal | None = Field(default=None, ge=0)
    pagamento: FormaPagamento | None = None
