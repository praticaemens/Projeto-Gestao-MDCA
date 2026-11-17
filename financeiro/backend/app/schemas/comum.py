"""Base dos schemas. Campos em camelCase na resposta, igual ao modulo
pessoas: os dois backends servem o MESMO frontend."""

from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, PlainSerializer
from pydantic.alias_generators import to_camel

T = TypeVar("T")

# Dinheiro sai como numero JSON, nao como string (o padrao do Pydantic para
# Decimal): a tela soma, compara e formata `valor` direto. Dois decimais
# cabem com folga na precisao de um double ate trilhoes.
Dinheiro = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]


class ModeloDaApi(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class Pagina(ModeloDaApi, Generic[T]):
    itens: list[T]
    total: int
    pagina: int
    tamanho: int
