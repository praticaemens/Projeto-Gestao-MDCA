from datetime import datetime

from pydantic import Field

from app.schemas.comum import ModeloDaApi


class UsuarioNaLista(ModeloDaApi):
    """O que a tela de Pessoas e acessos recebe.

    Nao existe campo de senha aqui, nem sob outro nome: o schema e a
    fronteira, e `senha_hash` nunca atravessa."""

    id: int
    nome: str
    email: str
    ativo: bool
    papeis: list[str]
    criado_em: datetime


class AtualizacaoDeUsuario(ModeloDaApi):
    """Hoje so `ativo`. Revogar acesso (US-04) e desativar, nunca excluir
    (RN01/RN13) — por isso nao existe `DELETE` neste recurso."""

    ativo: bool = Field(description="false revoga o acesso; true devolve")
