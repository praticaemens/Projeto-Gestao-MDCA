"""Emissao e leitura do token de acesso.

Desenho fixado no plano.md da spec 001, secao 4:

- O token carrega **so `sub` (id do usuario) e `exp`**. Os papeis NAO vao
  dentro: eles sao lidos do banco a cada requisicao, junto com `usuario.ativo`
  (US-04 exige revogacao imediata). Papel dentro do token faria revogar acesso
  ser imediato e trocar papel so valer no proximo login — duas regras
  diferentes para a mesma coisa.
- Sem refresh token: expirou, login de novo. Validade de 8 a 12 h cobre um
  turno (PADROES_TECNICOS.md secao 1).
- Trocar a senha NAO invalida token ja emitido (nao ha `jti`/versao). Risco
  residual aceito e registrado no plano; derrubar todas as sessoes hoje e
  rotacionar `JWT_SECRET`, o que desloga a equipe inteira.
"""

from datetime import UTC, datetime, timedelta

import jwt

from app.core.config import get_settings

ALGORITMO = "HS256"


def criar_token(usuario_id: int) -> str:
    settings = get_settings()
    agora = datetime.now(UTC)
    corpo = {
        # `sub` e string por exigencia do RFC 7519 — PyJWT 2.10 recusa int.
        "sub": str(usuario_id),
        "iat": agora,
        "exp": agora + timedelta(minutes=settings.jwt_expires_minutes),
    }
    return jwt.encode(corpo, settings.jwt_secret, algorithm=ALGORITMO)


def ler_token(token: str) -> int | None:
    """Devolve o id do usuario, ou `None` se o token nao presta.

    Nunca levanta: token ausente, expirado, assinado com outra chave, com
    algoritmo trocado ou com `sub` que nao e numero sao todos o mesmo caso
    para quem chama — 401. E `None` em vez de excecao porque nenhum desses
    casos e excepcional: e o fluxo normal de um token velho.

    `algorithms=[ALGORITMO]` e obrigatorio: sem a lista, a biblioteca aceitaria
    o algoritmo declarado no proprio token, que e o ataque classico de trocar
    para `none` ou para um algoritmo simetrico com a chave publica.
    """
    settings = get_settings()
    try:
        corpo = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITMO])
        return int(corpo["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        return None
