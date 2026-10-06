"""Validacao do token emitido pelo modulo pessoas.

Este modulo **nao emite** token: quem emite e o backend de pessoas, onde o
login mora. Aqui so se confere a assinatura e se le o `sub`.

Decisao registrada no CONTRATO-PROJETO-CICLO.md (ampliacao de 2026-10-06) e
em docs/PADROES_TECNICOS.md secao 3. A alternativa — chamar
`GET /api/v1/auth/eu` do pessoas a cada requisicao — foi descartada porque
empilharia dois despertares de 30 a 60 s do plano gratuito do Render na
primeira requisicao do dia, e faria este portal cair junto quando o outro
servico caisse.
"""

import jwt

from app.core.config import get_settings

ALGORITMO = "HS256"


class SegredoAusente(RuntimeError):
    """`JWT_SECRET` nao configurada. Nao e erro do cliente — e do deploy."""


def ler_token(token: str) -> int | None:
    """Devolve o id do usuario, ou `None` se o token nao presta.

    Nunca levanta por token ruim: expirado, assinado com outra chave, com
    algoritmo trocado ou com `sub` que nao e numero sao todos o mesmo caso
    para quem chama — 401. Token velho e fluxo normal, nao excecao.

    `algorithms=[ALGORITMO]` e obrigatorio. Sem a lista, a biblioteca aceita
    o algoritmo declarado DENTRO do proprio token, que e o ataque classico de
    trocar para `none`.

    Levanta `SegredoAusente` so quando a chave nao esta configurada — isso e
    problema de deploy, nao do cliente, e merece resposta diferente de 401.
    """
    segredo = get_settings().jwt_secret
    if not segredo:
        raise SegredoAusente("JWT_SECRET nao configurada neste servico.")
    try:
        corpo = jwt.decode(token, segredo, algorithms=[ALGORITMO])
        return int(corpo["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        return None
