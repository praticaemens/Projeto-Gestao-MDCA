"""Base dos schemas de saida e o envelope de paginacao.

**Nomes de campo saem em camelCase** (`eixoAtuacaoId`, `criadoEm`), embora no
Python e no banco sejam snake_case. E a convencao da PADROES_TECNICOS.md
secao 3 para o lado TypeScript, e converter na borda evita o frontend inteiro
conviver com dois estilos. A conversao e automatica (`alias_generator`), nao
campo a campo — assim ninguem esquece.

`populate_by_name=True` mantem os dois nomes aceitos na ENTRADA, para os
testes e para quem constroi o objeto em Python.
"""

from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

T = TypeVar("T")


class ModeloDaApi(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class Pagina(BaseModel, Generic[T]):
    """Envelope de lista do contrato (PADROES_TECNICOS.md secao 2):

        {"itens": [...], "total": 137, "pagina": 1, "tamanho": 20}

    `total` e a contagem SEM paginacao — e o que o frontend usa para dizer
    "137 cadastrados" e para saber se ha proxima pagina.
    """

    itens: list[T]
    total: int
    pagina: int
    tamanho: int
