"""Schemas da fila de espera (spec 003)."""

from datetime import date, datetime
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi
from app.schemas.crianca import DetalheDeCrianca, _aparar, _aparar_opcional, _sem_nulos

AprovacaoExterna = Literal["nao_depende", "aguardando", "aprovada", "dispensada"]


class CandidatoNaLista(ModeloDaApi):
    id: int
    nome: str
    contato_responsavel: str | None
    projeto_interesse_id: int | None
    entrou_em: date
    aprovacao_externa: str
    aprovacao_externa_em: date | None
    aprovacao_externa_obs: str | None
    status: str
    crianca_id: int | None
    admitido_em: date | None
    encerrado_em: date | None
    motivo_encerramento: str | None
    criado_em: datetime
    # US-09: o tempo de espera visivel. Calculado, nao gravado.
    dias_de_espera: int


class _CamposDoCandidato(EntradaDaApi):
    _textos = field_validator("nome", mode="before", check_fields=False)(_aparar)
    _opcionais = field_validator(
        "contato_responsavel", "aprovacao_externa_obs", mode="before", check_fields=False
    )(_aparar_opcional)


class CriacaoDeCandidato(_CamposDoCandidato):
    """US-09: so o nome e obrigatorio — o cliente disse que basta.
    `entrouEm` e a data do fato (padrao: hoje)."""

    nome: str = Field(min_length=1, max_length=200)
    contato_responsavel: str | None = Field(default=None, max_length=200)
    projeto_interesse_id: int | None = None
    entrou_em: date | None = None
    aprovacao_externa: AprovacaoExterna = "nao_depende"
    aprovacao_externa_em: date | None = None
    aprovacao_externa_obs: str | None = Field(default=None, max_length=500)


class AtualizacaoDeCandidato(_CamposDoCandidato):
    """Edicao parcial. Para o candidato admitido, so a situacao externa
    muda — e o caminho para resolver ou dispensar a pendencia (RN11)."""

    nome: str | None = Field(default=None, min_length=1, max_length=200)
    contato_responsavel: str | None = Field(default=None, max_length=200)
    projeto_interesse_id: int | None = None
    entrou_em: date | None = None
    aprovacao_externa: AprovacaoExterna | None = None
    aprovacao_externa_em: date | None = None
    aprovacao_externa_obs: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _parcial(self) -> "AtualizacaoDeCandidato":
        _sem_nulos(self, "nome", "entrou_em", "aprovacao_externa")
        return self


class Promocao(EntradaDaApi):
    """US-11: os dados que a fila nao tem e o cadastro exige. `nome` so se
    precisar corrigir o da fila."""

    familia_id: int
    data_nascimento: date
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    confirmar_duplicidade: bool = False

    _nome = field_validator("nome", mode="before")(_aparar_opcional)


class ResultadoDaPromocao(ModeloDaApi):
    candidato: CandidatoNaLista
    crianca: DetalheDeCrianca
    # US-10: a vaga foi oferecida com a pendencia externa aberta. A matricula
    # fica bloqueada ate resolver ou dispensar (RN11).
    pendencia_externa: bool


class Encerramento(EntradaDaApi):
    encerrado_em: date
    motivo: str = Field(min_length=1, max_length=500)

    _motivo = field_validator("motivo", mode="before")(_aparar)
