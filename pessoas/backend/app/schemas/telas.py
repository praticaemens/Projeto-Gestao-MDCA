"""Entrada e saida das telas do `mdca-telas` (spec 016): criancas, eventos,
pedidos de acesso, fichas, atendimentos e equipe dos projetos.

Saida em camelCase (`ModeloDaApi`), entrada com campo desconhecido = 422
(`EntradaDaApi`). Os campos e textos sao os que a tela ja usa, para ela nao
precisar traduzir nada.
"""

from datetime import date, datetime
from typing import Any

from pydantic import Field, field_validator, model_validator

from app.models.dominio import (
    MODELOS_DE_FICHA,
    PORTAIS_SOLICITAVEIS,
    StatusAtendimento,
    TipoAtendimento,
)
from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo

TEXTO_CURTO = 200


def _texto(valor: str | None) -> str | None:
    sem_byte_nulo(valor)
    return valor.strip() if isinstance(valor, str) else valor


def _nascimento_valido(valor: date | None) -> date | None:
    if valor is not None and valor > date.today():
        raise ValueError("A data de nascimento nao pode ser no futuro.")
    return valor


# ------------------------------------------------------------------ criancas
class CriancaSaida(ModeloDaApi):
    id: int
    nome: str
    nascimento: date
    responsavel: str
    projeto_id: int | None
    # Spec 004: familia com os responsaveis legais (opcional).
    familia_id: int | None = None
    ativo: bool


class CriancaCriacao(EntradaDaApi):
    """`familiaId` liga a crianca a familia (spec 004). Mesmo nome e mesmo
    nascimento de outra crianca respondem 409 `possivel_duplicidade`;
    reenviar com `confirmarDuplicidade: true` grava (gemeos, homonimos)."""

    nome: str = Field(min_length=1, max_length=TEXTO_CURTO)
    nascimento: date
    responsavel: str = Field(min_length=1, max_length=TEXTO_CURTO)
    projeto_id: int | None = None
    familia_id: int | None = None
    confirmar_duplicidade: bool = False

    _t = field_validator("nome", "responsavel")(_texto)
    _n = field_validator("nascimento")(_nascimento_valido)

    @model_validator(mode="after")
    def _sem_vazio(self) -> "CriancaCriacao":
        if not self.nome or not self.responsavel:
            raise ValueError("Informe o nome e o responsavel.")
        return self


class CriancaEdicao(EntradaDaApi):
    """Tudo opcional: so muda o que veio. `projetoId: null` tira do projeto.
    Desativar exige motivo (RN13) — crianca nunca e excluida."""

    nome: str | None = Field(default=None, min_length=1, max_length=TEXTO_CURTO)
    nascimento: date | None = None
    responsavel: str | None = Field(default=None, min_length=1, max_length=TEXTO_CURTO)
    projeto_id: int | None = None
    familia_id: int | None = None
    ativo: bool | None = None
    motivo: str | None = Field(default=None, max_length=1000)
    confirmar_duplicidade: bool = False

    _t = field_validator("nome", "responsavel", "motivo")(_texto)
    _n = field_validator("nascimento")(_nascimento_valido)

    @model_validator(mode="after")
    def _motivo_ao_desativar(self) -> "CriancaEdicao":
        if self.ativo is False and not self.motivo:
            raise ValueError("Informe o motivo da desativacao.")
        return self


# ------------------------------------------------------------------ eventos
class EventoSaida(ModeloDaApi):
    id: int
    data: date
    titulo: str
    projeto_id: int
    tipo: str


class EventoCriacao(EntradaDaApi):
    data: date
    titulo: str = Field(min_length=1, max_length=TEXTO_CURTO)
    projeto_id: int

    _t = field_validator("titulo")(_texto)


# ------------------------------------------------------------------ pedidos de acesso
class SolicitacaoSaida(ModeloDaApi):
    id: int
    usuario_id: int
    nome: str
    email: str
    acesso: str
    justificativa: str | None
    status: str
    papel_concedido: str | None
    criado_em: datetime


class SolicitacaoCriacao(EntradaDaApi):
    acesso: str
    justificativa: str | None = Field(default=None, max_length=500)

    _t = field_validator("justificativa")(_texto)

    @field_validator("acesso")
    @classmethod
    def _acesso_valido(cls, valor: str) -> str:
        if valor not in {p.value for p in PORTAIS_SOLICITAVEIS}:
            raise ValueError("Portal invalido.")
        return valor


class Aprovacao(EntradaDaApi):
    """Sem `papel`, vale o de menos privilegio do portal
    (`PAPEL_PADRAO_DO_PORTAL`)."""

    papel: str | None = Field(default=None, max_length=30)


# ------------------------------------------------------------------ fichas
class FichaSaida(ModeloDaApi):
    id: int
    modelo: str
    projeto_id: int | None
    alvos: list[int]
    valores: dict[str, Any]
    criado_por: int
    criado_em: datetime


class FichaCriacao(EntradaDaApi):
    modelo: str
    projeto_id: int | None = None
    alvos: list[int] = Field(default_factory=list, max_length=200)
    valores: dict[str, Any]

    @field_validator("modelo")
    @classmethod
    def _modelo_valido(cls, valor: str) -> str:
        if valor not in MODELOS_DE_FICHA:
            raise ValueError("Modelo de ficha desconhecido.")
        return valor

    @field_validator("valores")
    @classmethod
    def _valores_pequenos(cls, valor: dict[str, Any]) -> dict[str, Any]:
        # Ficha e formulario de texto: teto generoso, mas teto. Sem ele o
        # corpo vira um jeito de encher o banco do plano Free.
        if len(str(valor)) > 50_000:
            raise ValueError("A ficha passou do tamanho maximo.")
        if "\x00" in str(valor):
            raise ValueError("A ficha tem caractere invalido.")
        return valor


# ------------------------------------------------------------------ atendimentos
class AtendimentoSaida(ModeloDaApi):
    id: int
    data: date
    crianca: str
    psicologo_id: int
    psicologo: str
    projeto_id: int
    tipo: str
    status: str


class AtendimentoCriacao(EntradaDaApi):
    crianca: str = Field(min_length=1, max_length=80)
    projeto_id: int
    tipo: TipoAtendimento
    status: StatusAtendimento
    data: date | None = None

    _t = field_validator("crianca")(_texto)


class AtendimentoEdicao(EntradaDaApi):
    status: StatusAtendimento


# ------------------------------------------------------------------ equipe dos projetos
class MembroSaida(ModeloDaApi):
    projeto_id: int
    usuario_id: int
    nome: str
    email: str
    papeis: list[str]
    papel_no_projeto: str
    nascimento: date | None


class MembroCriacao(EntradaDaApi):
    usuario_id: int
    papel: str = Field(default="membro", max_length=20)
