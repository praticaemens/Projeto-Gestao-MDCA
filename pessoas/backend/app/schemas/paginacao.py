"""Parametros de paginacao, em portugues (PADROES_TECNICOS.md secao 2)."""

from dataclasses import dataclass

from fastapi import Query

TAMANHO_MAXIMO = 200


@dataclass
class Paginacao:
    pagina: int = 1
    tamanho: int = 20

    @property
    def deslocamento(self) -> int:
        return (self.pagina - 1) * self.tamanho


def paginacao(
    pagina: int = Query(default=1, ge=1, description="Pagina, comecando em 1"),
    # Teto de propósito: sem ele, `?tamanho=1000000` e um jeito trivial de
    # fazer o banco montar uma resposta gigante — com 60 conexoes no plano
    # Free, isso derruba os dois modulos.
    tamanho: int = Query(default=20, ge=1, le=TAMANHO_MAXIMO),
) -> Paginacao:
    return Paginacao(pagina=pagina, tamanho=tamanho)
