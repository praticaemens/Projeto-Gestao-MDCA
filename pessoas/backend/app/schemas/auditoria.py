from datetime import datetime
from typing import Any

from app.schemas.comum import ModeloDaApi


class RegistroDeAuditoria(ModeloDaApi):
    """Uma linha da trilha (US-03). `detalhes` traz `{campo: {antes, depois}}`
    nas alteracoes — e SEMPRE `null` para entidade confidencial (RN08), mesmo
    que alguem tenha gravado algo la por fora do `registrar()`.

    `usuarioId`/`usuarioNome` nulos = acao de sistema, sem operador humano
    (hoje so o bootstrap do primeiro admin) — plano.md 001 secao 2.7."""

    id: int
    usuario_id: int | None
    usuario_nome: str | None
    acao: str
    entidade: str
    entidade_id: int
    ocorrido_em: datetime
    detalhes: dict[str, Any] | None
