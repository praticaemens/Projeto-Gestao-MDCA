from datetime import datetime

from pydantic import Field, field_validator, model_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo
from app.schemas.projeto import EixoNaLista


class OrganizacaoNaTela(ModeloDaApi):
    """Os parametros institucionais (US-01). Linha unica — a MDCA."""

    id: int
    nome: str
    capacidade_maxima_atendimento: int
    horario_funcionamento: str | None
    eixos: list[EixoNaLista]
    atualizado_em: datetime


class AtualizacaoDeOrganizacao(EntradaDaApi):
    """Edicao parcial, so `admin`. `eixoIds` e o conjunto completo de eixos
    em que a organizacao atua — substitui o anterior, como a grade de dias
    do ciclo: e um conjunto pequeno, editado numa tela so."""

    nome: str | None = Field(default=None, min_length=1, max_length=200)
    capacidade_maxima_atendimento: int | None = Field(default=None, gt=0)
    horario_funcionamento: str | None = Field(default=None, max_length=200)
    eixo_ids: list[int] | None = Field(default=None, max_length=50)

    @field_validator("nome", "horario_funcionamento")
    @classmethod
    def _texto(cls, valor: str | None) -> str | None:
        return sem_byte_nulo(valor)

    @model_validator(mode="after")
    def _algum_campo(self) -> "AtualizacaoDeOrganizacao":
        if not self.model_fields_set:
            raise ValueError("Envie ao menos um campo para alterar.")
        # NOT NULL no banco; `horarioFuncionamento: null` e o unico apagavel.
        for campo in ("nome", "capacidade_maxima_atendimento", "eixo_ids"):
            if campo in self.model_fields_set and getattr(self, campo) is None:
                raise ValueError(f"{campo} nao pode ser nulo.")
        return self
