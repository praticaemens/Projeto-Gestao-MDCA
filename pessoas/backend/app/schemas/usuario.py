from datetime import datetime

from pydantic import Field, field_validator

from app.core.security import TAMANHO_MINIMO_SENHA
from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo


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


class CriacaoDeUsuario(EntradaDaApi):
    """US-02, so `admin`. A senha e a inicial, definida por quem cria; as
    regras completas dela (12 caracteres a 72 bytes, depois da normalizacao)
    sao do `validar_senha_nova`. O `min_length` aqui e defesa em profundidade
    e usa a MESMA constante, para nao existirem duas politicas de senha
    (revisao do PR #17).

    O e-mail tambem e normalizado e validado no servico; aqui so se barra o
    obviamente invalido (sem `@`, byte nulo) com 422 antes de chegar la.

    `papeis` e opcional: um usuario sem papel loga, mas nao ve nada alem do
    proprio perfil — o RBAC e por papel."""

    nome: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=254)
    senha: str = Field(min_length=TAMANHO_MINIMO_SENHA, max_length=200)
    papeis: list[str] = Field(default_factory=list, max_length=4)

    @field_validator("email")
    @classmethod
    def _email_minimo(cls, valor: str) -> str:
        sem_byte_nulo(valor)
        if "@" not in valor:
            raise ValueError("E-mail invalido.")
        return valor


class ConcessaoDePapel(EntradaDaApi):
    """Contrato fixado no plano.md 001 secao 2.6: um papel por vez, nunca
    "substitua o conjunto" (que perde atualizacao concorrente)."""

    codigo: str = Field(min_length=1, max_length=30)
