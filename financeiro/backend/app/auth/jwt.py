"""Validacao do token emitido pelo modulo pessoas.

Este modulo **nao emite** token: o login mora em pessoas. Aqui so se confere
a assinatura e se le o `sub` (CONTRATO-PROJETO-CICLO.md, ampliacao de
2026-10-06; docs/PADROES_TECNICOS.md secao 3).
"""

import jwt

from app.core.config import get_settings

ALGORITMO = "HS256"


class SegredoAusente(RuntimeError):
    """`JWT_SECRET` nao configurada. Nao e erro do cliente — e do deploy."""


def ler_token(token: str) -> int | None:
    """Devolve o id do usuario, ou `None` se o token nao presta.

    `algorithms=[ALGORITMO]` e obrigatorio: sem a lista, a biblioteca aceita
    o algoritmo declarado dentro do proprio token (o ataque do `none`).
    """
    segredo = get_settings().jwt_secret
    if not segredo:
        raise SegredoAusente("JWT_SECRET nao configurada neste servico.")
    try:
        corpo = jwt.decode(token, segredo, algorithms=[ALGORITMO])
        return int(corpo["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        return None
