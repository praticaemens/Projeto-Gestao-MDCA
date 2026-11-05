from datetime import date, datetime, time
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo

# Espelham os CHECK da migration 0006 (app/models/projeto.py e ciclo.py). O
# banco continua sendo a ultima linha; isto so devolve 422 legivel em vez de
# IntegrityError.
TipoDeProjeto = Literal["edital_externo", "projeto_da_casa", "a_definir"]
StatusDeCiclo = Literal["planejado", "em_execucao", "encerrado"]


class EixoNaLista(ModeloDaApi):
    id: int
    codigo: str
    nome: str


class ProjetoNaLista(ModeloDaApi):
    id: int
    nome: str
    tipo: str
    eixo_atuacao_id: int
    descricao: str | None
    ativo: bool
    criado_em: datetime


class _CamposDeProjeto(EntradaDaApi):
    @field_validator("nome", "descricao", check_fields=False)
    @classmethod
    def _texto(cls, valor: str | None) -> str | None:
        return sem_byte_nulo(valor)


class CriacaoDeProjeto(_CamposDeProjeto):
    """US-05. Nasce ativo; `ativo` nao entra aqui."""

    nome: str = Field(min_length=1, max_length=200)
    tipo: TipoDeProjeto
    eixo_atuacao_id: int
    descricao: str | None = None


class AtualizacaoDeProjeto(_CamposDeProjeto):
    """Edicao parcial: so os campos enviados mudam. `descricao: null` apaga a
    descricao; campo ausente nao mexe nela.

    RN01/RN03: projeto nao e excluido — `ativo: false` tira das listas de
    selecao e o registro continua referenciavel pelo financeiro."""

    nome: str | None = Field(default=None, min_length=1, max_length=200)
    tipo: TipoDeProjeto | None = None
    eixo_atuacao_id: int | None = None
    descricao: str | None = None
    ativo: bool | None = Field(
        default=None, description="false tira das listas de selecao; o registro fica"
    )

    @model_validator(mode="after")
    def _algum_campo(self) -> "AtualizacaoDeProjeto":
        if not self.model_fields_set:
            raise ValueError("Envie ao menos um campo para alterar.")
        # Os NOT NULL do banco: `null` explicito so faz sentido em descricao.
        for campo in ("nome", "tipo", "eixo_atuacao_id", "ativo"):
            if campo in self.model_fields_set and getattr(self, campo) is None:
                raise ValueError(f"{campo} nao pode ser nulo.")
        return self


class CicloNaLista(ModeloDaApi):
    id: int
    projeto_id: int
    ano: int
    data_inicio: date
    data_fim: date
    vagas: int
    status: str
    # RN04: a continuidade entre edicoes e esta referencia, nunca o ano.
    renovacao_de_ciclo_id: int | None


class CriacaoDeCiclo(EntradaDaApi):
    """US-06/US-07. O ciclo nasce `planejado` (spec 002), por isso `status`
    nao entra aqui. Renovar (RN04) e criar um ciclo novo no MESMO projeto
    apontando o anterior em `renovacaoDeCicloId`."""

    ano: int = Field(ge=2000, le=2100)
    data_inicio: date
    data_fim: date
    vagas: int = Field(gt=0)
    renovacao_de_ciclo_id: int | None = None

    @model_validator(mode="after")
    def _vigencia(self) -> "CriacaoDeCiclo":
        if self.data_fim < self.data_inicio:
            raise ValueError("dataFim nao pode ser anterior a dataInicio.")
        return self


class AtualizacaoDeCiclo(EntradaDaApi):
    """Edicao parcial. A vigencia final (o que veio + o que ja estava) e
    conferida no servico, porque aqui so se ve metade dela.

    `renovacaoDeCicloId` nao e editavel: e o registro de qual edicao esta
    continua (RN04), e deixar trocar abriria renovacao em circulo (A -> B -> A),
    que o banco nao pega (plano.md 002 secao 2.2)."""

    ano: int | None = Field(default=None, ge=2000, le=2100)
    data_inicio: date | None = None
    data_fim: date | None = None
    vagas: int | None = Field(default=None, gt=0)
    status: StatusDeCiclo | None = None

    @model_validator(mode="after")
    def _algum_campo(self) -> "AtualizacaoDeCiclo":
        if not self.model_fields_set:
            raise ValueError("Envie ao menos um campo para alterar.")
        for campo in self.model_fields_set:
            if getattr(self, campo) is None:
                raise ValueError(f"{campo} nao pode ser nulo.")
        # Quando as duas datas vem no corpo, da para recusar aqui com
        # mensagem clara; com uma so, o servico confere contra o gravado.
        if self.data_inicio and self.data_fim and self.data_fim < self.data_inicio:
            raise ValueError("dataFim nao pode ser anterior a dataInicio.")
        return self


class DiaDeAtividade(ModeloDaApi):
    """RN12. `diaSemana` e ISO 8601: 1 = segunda ... 7 = domingo."""

    dia_semana: int = Field(ge=1, le=7)
    hora_inicio: time
    hora_fim: time


class EntradaDeDia(DiaDeAtividade, EntradaDaApi):
    @model_validator(mode="after")
    def _horario(self) -> "EntradaDeDia":
        if self.hora_fim <= self.hora_inicio:
            raise ValueError("horaFim precisa ser depois de horaInicio.")
        return self


class GradeDeDias(EntradaDaApi):
    """A grade inteira do ciclo. Substitui a anterior — e um conjunto, nao
    linhas com vida propria (plano.md 002 secao 5). Lista vazia e valida:
    tira o ciclo da grade."""

    dias: list[EntradaDeDia] = Field(max_length=50)

    @model_validator(mode="after")
    def _sem_repetidos(self) -> "GradeDeDias":
        chaves = [(d.dia_semana, d.hora_inicio) for d in self.dias]
        if len(chaves) != len(set(chaves)):
            # Mesma regra do UNIQUE (ciclo_id, dia_semana, hora_inicio).
            raise ValueError("Ha dois horarios iguais no mesmo dia da semana.")
        return self
