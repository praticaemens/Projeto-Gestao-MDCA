"""Schemas de frequencia (spec 006)."""

from datetime import date, datetime, time
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi
from app.schemas.crianca import _aparar_opcional

StatusDePresenca = Literal["presente", "falta", "falta_justificada"]


class EducadorDoCiclo(ModeloDaApi):
    id: int
    nome: str
    email: str


class EducadoresDoCiclo(EntradaDaApi):
    """A lista inteira; substitui a anterior. Vazia tira todo mundo."""

    usuario_ids: list[int] = Field(max_length=50)


class SessaoNaLista(ModeloDaApi):
    id: int
    ciclo_id: int
    data: date
    hora_inicio: time
    hora_fim: time
    status: str
    motivo_cancelamento: str | None
    chamada_feita: bool = False


class NovaSessao(EntradaDaApi):
    data: date
    hora_inicio: time
    hora_fim: time


class SituacaoDaSessao(EntradaDaApi):
    """`cancelada` exige `motivoCancelamento`; `prevista` reativa."""

    status: Literal["prevista", "cancelada"]
    motivo_cancelamento: str | None = Field(default=None, max_length=500)

    _motivo = field_validator("motivo_cancelamento", mode="before")(_aparar_opcional)


class SessoesGeradas(ModeloDaApi):
    criadas: int
    total: int


class LinhaDaChamada(ModeloDaApi):
    matricula_id: int
    crianca_id: int
    nome: str
    status: str | None
    registrado_em: datetime | None


class Chamada(ModeloDaApi):
    sessao: SessaoNaLista
    criancas: list[LinhaDaChamada]
    # US-22: lancamento com atraso e sinalizado, nunca impedido.
    atraso_dias: int = 0
    lancamento_atrasado: bool = False


class RegistroDePresenca(EntradaDaApi):
    matricula_id: int
    status: StatusDePresenca


class LancamentoDeChamada(EntradaDaApi):
    registros: list[RegistroDePresenca] = Field(min_length=1, max_length=500)

    @model_validator(mode="after")
    def _sem_repetidos(self) -> "LancamentoDeChamada":
        ids = [r.matricula_id for r in self.registros]
        if len(ids) != len(set(ids)):
            raise ValueError("A mesma matricula aparece duas vezes.")
        return self


class FrequenciaDaCrianca(ModeloDaApi):
    matricula_id: int
    crianca_id: int
    nome: str
    presentes: int
    faltas: int
    faltas_justificadas: int
    registradas: int
    percentual: float | None
    faltas_consecutivas: int
    # US-24: destaque para a coordenacao agir antes da evasao.
    em_alerta: bool


class RelatorioDeFrequencia(ModeloDaApi):
    ciclo_id: int
    de: date | None
    ate: date | None
    limite_faltas: int
    criancas: list[FrequenciaDaCrianca]
