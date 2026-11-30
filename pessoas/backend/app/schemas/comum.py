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


class EntradaDaApi(ModeloDaApi):
    """Base dos corpos de ENTRADA. Campo desconhecido e erro (422), nao
    silencio: `{"eixoId": 2}` no lugar de `{"eixoAtuacaoId": 2}` seria
    descartado sem aviso e a tela acharia que salvou. Tambem fecha a porta a
    quem mandar `id`, `criadoEm` ou `status` onde nao cabe."""

    model_config = ConfigDict(extra="forbid")


def sem_byte_nulo(valor: str | None) -> str | None:
    """O Postgres recusa `\\x00` em texto com DataError — que vira 500 e leva
    os parametros do INSERT para o log. Barrado aqui, vira 422."""
    if valor is not None and "\x00" in valor:
        raise ValueError("Texto tem caractere invalido.")
    return valor


# Validadores `mode="before"` compartilhados pelos schemas de entrada. Moram
# aqui, com nome publico, porque fila, matricula e frequencia usam os mesmos
# (revisao do PR #19): antes eram privados de schemas/crianca.py e
# importados de fora, o que fazia uma refatoracao de crianca quebrar os
# outros modulos sem aviso.
def aparar(valor: object) -> object:
    """Texto chega aparado e sem byte nulo. Nao-texto segue para a
    validacao de tipo do Pydantic, que da o 422 certo."""
    if not isinstance(valor, str):
        return valor
    return sem_byte_nulo(valor.strip())


def aparar_opcional(valor: object) -> object:
    """Como `aparar`, e string vazia vira `null`: senao `telefone: ""`
    contaria como valor preenchido."""
    valor = aparar(valor)
    return None if valor == "" else valor


def sem_nulos(modelo: "EntradaDaApi", *obrigatorios: str) -> None:
    """Edicao parcial: campo ausente nao mexe; `null` explicito so onde o
    banco aceita NULL."""
    if not modelo.model_fields_set:
        raise ValueError("Envie ao menos um campo para alterar.")
    for campo in obrigatorios:
        if campo in modelo.model_fields_set and getattr(modelo, campo) is None:
            raise ValueError(f"{campo} nao pode ser nulo.")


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
