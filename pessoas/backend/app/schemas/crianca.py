"""Schemas de familia, responsavel e crianca (spec 004).

Os limites espelham os CHECK e tamanhos da migration 0008. O banco continua
sendo a ultima linha; isto so devolve 422 legivel em vez de IntegrityError.

Texto chega aparado: "  Ana " vira "Ana", e campo opcional mandado como
string vazia vira `null` — senao `telefone: ""` contaria como forma de
contato e passaria pelo CHECK do banco sem contato nenhum.
"""

import re
from datetime import date, datetime

from pydantic import Field, field_validator, model_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo
from app.schemas.matricula import MatriculaComContexto

# Digitos, espaco e a pontuacao usual de telefone. Entre 8 (fixo sem DDD) e
# 15 digitos (maximo do E.164).
_CARACTERES_DE_TELEFONE = re.compile(r"^[0-9+() .-]+$")


def _aparar(valor: object) -> object:
    # `mode="before"`: chega o valor bruto. Nao-texto segue para a validacao
    # de tipo do Pydantic, que da o 422 certo.
    if not isinstance(valor, str):
        return valor
    return sem_byte_nulo(valor.strip())


def _aparar_opcional(valor: object) -> object:
    valor = _aparar(valor)
    return None if valor == "" else valor


def _telefone(valor: object) -> object:
    valor = _aparar_opcional(valor)
    if not isinstance(valor, str):
        return valor
    digitos = sum(c.isdigit() for c in valor)
    if not _CARACTERES_DE_TELEFONE.match(valor) or not 8 <= digitos <= 15:
        raise ValueError("Telefone invalido.")
    return valor


def _sem_nulos(modelo: EntradaDaApi, *obrigatorios: str) -> None:
    """Edicao parcial: campo ausente nao mexe; `null` explicito so onde o
    banco aceita NULL."""
    if not modelo.model_fields_set:
        raise ValueError("Envie ao menos um campo para alterar.")
    for campo in obrigatorios:
        if campo in modelo.model_fields_set and getattr(modelo, campo) is None:
            raise ValueError(f"{campo} nao pode ser nulo.")


# ------------------------------------------------------------------ familia
class FamiliaNaLista(ModeloDaApi):
    id: int
    nome_referencia: str
    endereco: str | None
    criado_em: datetime


class CriacaoDeFamilia(EntradaDaApi):
    """US-12. Endereco opcional e em texto livre — pergunta em aberto #2."""

    nome_referencia: str = Field(min_length=1, max_length=200)
    endereco: str | None = Field(default=None, max_length=300)

    _nome = field_validator("nome_referencia", mode="before")(_aparar)
    _endereco = field_validator("endereco", mode="before")(_aparar_opcional)


class AtualizacaoDeFamilia(EntradaDaApi):
    nome_referencia: str | None = Field(default=None, min_length=1, max_length=200)
    endereco: str | None = Field(default=None, max_length=300)

    _nome = field_validator("nome_referencia", mode="before")(_aparar)
    _endereco = field_validator("endereco", mode="before")(_aparar_opcional)

    @model_validator(mode="after")
    def _parcial(self) -> "AtualizacaoDeFamilia":
        _sem_nulos(self, "nome_referencia")
        return self


# -------------------------------------------------------------- responsavel
class ResponsavelNaLista(ModeloDaApi):
    id: int
    familia_id: int
    nome: str
    parentesco: str
    telefone: str | None
    email: str | None
    ativo: bool
    desativado_em: date | None
    motivo_desativacao: str | None


class CriacaoDeResponsavel(EntradaDaApi):
    """US-12: nome, parentesco e pelo menos uma forma de contato. O e-mail e
    normalizado no servico, com a mesma regra de `usuario.email`."""

    nome: str = Field(min_length=1, max_length=200)
    # Texto livre ate a MDCA responder a pergunta em aberto #3.
    parentesco: str = Field(min_length=1, max_length=50)
    telefone: str | None = Field(default=None, max_length=30)
    email: str | None = Field(default=None, max_length=320)

    _textos = field_validator("nome", "parentesco", mode="before")(_aparar)
    _email = field_validator("email", mode="before")(_aparar_opcional)
    _fone = field_validator("telefone", mode="before")(_telefone)

    @model_validator(mode="after")
    def _contato(self) -> "CriacaoDeResponsavel":
        if self.telefone is None and self.email is None:
            raise ValueError("Informe telefone ou e-mail do responsavel.")
        return self


class _CamposDeSituacao(EntradaDaApi):
    """US-15/RN07: `ativo: false` exige `desativadoEm` (data do FATO, nao do
    registro) e `motivoDesativacao`; `ativo: true` reativa e limpa os dois.
    A coerencia final (com o que ja esta gravado) e conferida no servico."""

    ativo: bool | None = None
    desativado_em: date | None = None
    motivo_desativacao: str | None = Field(default=None, max_length=500)

    _motivo = field_validator("motivo_desativacao", mode="before")(_aparar_opcional)


class AtualizacaoDeResponsavel(_CamposDeSituacao):
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    parentesco: str | None = Field(default=None, min_length=1, max_length=50)
    telefone: str | None = Field(default=None, max_length=30)
    email: str | None = Field(default=None, max_length=320)

    _textos = field_validator("nome", "parentesco", mode="before")(_aparar)
    _email = field_validator("email", mode="before")(_aparar_opcional)
    _fone = field_validator("telefone", mode="before")(_telefone)

    @model_validator(mode="after")
    def _parcial(self) -> "AtualizacaoDeResponsavel":
        _sem_nulos(self, "nome", "parentesco", "ativo")
        return self


# ------------------------------------------------------------------ crianca
class CriancaNaLista(ModeloDaApi):
    id: int
    familia_id: int
    nome: str
    data_nascimento: date
    ativo: bool
    desativado_em: date | None
    motivo_desativacao: str | None
    criado_em: datetime


class CriacaoDeCrianca(EntradaDaApi):
    """US-13. Nasce ativa. Mesmo nome (sem diferenca de caixa, acento ou
    espaco) e mesma data de nascimento de outra crianca responde 409
    `possivel_duplicidade`; reenviar com `confirmarDuplicidade: true` grava
    — e aviso, nao bloqueio (gemeos, homonimos)."""

    familia_id: int
    nome: str = Field(min_length=1, max_length=200)
    data_nascimento: date
    confirmar_duplicidade: bool = False

    _nome = field_validator("nome", mode="before")(_aparar)


class AtualizacaoDeCrianca(_CamposDeSituacao):
    """Edicao parcial. Trocar `familiaId` e permitido e auditado (pergunta em
    aberto #6). Mudar nome ou data de nascimento repassa pela checagem de
    duplicidade."""

    familia_id: int | None = None
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    data_nascimento: date | None = None
    confirmar_duplicidade: bool = False

    _nome = field_validator("nome", mode="before")(_aparar)

    @model_validator(mode="after")
    def _parcial(self) -> "AtualizacaoDeCrianca":
        if self.model_fields_set <= {"confirmar_duplicidade"}:
            raise ValueError("Envie ao menos um campo para alterar.")
        _sem_nulos(self, "familia_id", "nome", "data_nascimento", "ativo")
        return self


# ----------------------------------------------------------------- detalhes
class DetalheDeFamilia(FamiliaNaLista):
    """Responsaveis ativos e inativos (a tela precisa achar o inativo para
    reativa-lo) e criancas ativas e inativas — irmaos aparecem juntos."""

    responsaveis: list[ResponsavelNaLista]
    criancas: list[CriancaNaLista]


class DetalheDeCrianca(CriancaNaLista):
    """US-13: dados da crianca, da familia, dos responsaveis ATIVOS e das
    matriculas atuais e passadas em todos os projetos (spec 005)."""

    familia: FamiliaNaLista
    responsaveis: list[ResponsavelNaLista]
    matriculas: list[MatriculaComContexto] = []
