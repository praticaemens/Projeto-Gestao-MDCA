from datetime import date, datetime, time
from typing import ClassVar

from pydantic import Field, model_validator

from app.models.ciclo import STATUS
from app.models.projeto import TIPOS
from app.schemas.comum import ModeloDaApi


class EixoNaLista(ModeloDaApi):
    id: int
    codigo: str
    nome: str


class ProjetoNaLista(ModeloDaApi):
    id: int
    nome: str
    tipo: str
    eixo_atuacao_id: int
    # None so em projeto criado antes da migration 0008 (US-05).
    responsavel_id: int | None
    descricao: str | None
    ativo: bool
    criado_em: datetime


class CriacaoDeProjeto(ModeloDaApi):
    nome: str = Field(min_length=1, max_length=200)
    tipo: str
    eixo_atuacao_id: int
    # US-05: obrigatorio. Id de um usuario ativo.
    responsavel_id: int
    descricao: str | None = None

    @model_validator(mode="after")
    def _tipo_valido(self) -> "CriacaoDeProjeto":
        if self.tipo not in TIPOS:
            raise ValueError(f"tipo deve ser um de {sorted(TIPOS)}")
        return self


class AtualizacaoDeProjeto(ModeloDaApi):
    """RN01/RN03: projeto nao e excluido — vira inativo e continua
    referenciavel pelo financeiro, inclusive anos depois.

    Todos os campos sao opcionais (PATCH parcial): manda so o que quer
    mudar. `ativo` e os demais campos sao auditados como acoes distintas
    (ver `services/projetos.py::atualizar_dados` vs `definir_ativo`) — e
    possivel mandar os dois juntos no mesmo request.

    `descricao: null` explicito limpa a descricao; omitir o campo nao mexe.
    Nos campos que nao podem ficar vazios (`nome`, `tipo`, `eixoAtuacaoId`,
    `responsavelId`), `null` explicito da 422 — antes era ignorado em
    silencio (revisao do PR #1, S-1-1, e do PR #12, D-12-1), e o cliente
    achava que tinha limpado o campo.
    """

    CAMPOS_NAO_ANULAVEIS: ClassVar[frozenset[str]] = frozenset(
        {"nome", "tipo", "eixo_atuacao_id", "responsavel_id"}
    )

    nome: str | None = Field(default=None, min_length=1, max_length=200)
    tipo: str | None = None
    eixo_atuacao_id: int | None = None
    # Troca o responsavel. `null` da 422: o projeto nao fica sem responsavel
    # (provisorio ate a P-5b da spec 002).
    responsavel_id: int | None = None
    descricao: str | None = None
    ativo: bool | None = Field(
        default=None, description="false tira das listas de selecao; o registro fica"
    )

    @model_validator(mode="after")
    def _campos_validos(self) -> "AtualizacaoDeProjeto":
        nulos = sorted(
            campo
            for campo in self.CAMPOS_NAO_ANULAVEIS & self.model_fields_set
            if getattr(self, campo) is None
        )
        if nulos:
            raise ValueError(f"campo(s) nao aceitam null: {', '.join(nulos)}")
        if self.tipo is not None and self.tipo not in TIPOS:
            raise ValueError(f"tipo deve ser um de {sorted(TIPOS)}")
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
    # US-06: encerrado e ninguem o renovou ainda (ver models/ciclo.py).
    pendente_renovacao: bool


class CriacaoDeCiclo(ModeloDaApi):
    projeto_id: int
    ano: int = Field(ge=2000, le=2100)
    data_inicio: date
    data_fim: date
    vagas: int = Field(gt=0)
    renovacao_de_ciclo_id: int | None = None

    @model_validator(mode="after")
    def _vigencia_valida(self) -> "CriacaoDeCiclo":
        # Mesmo CHECK de ck_ciclo_vigencia (plano.md 2.2), conferido aqui
        # tambem para dar 422 no envelope do projeto, nao um 500 do banco.
        if self.data_fim < self.data_inicio:
            raise ValueError("data_fim nao pode ser anterior a data_inicio")
        return self


class RenovacaoDeCiclo(ModeloDaApi):
    """US-07: o ciclo novo. Projeto e ciclo anterior vem da URL, nao daqui."""

    ano: int = Field(ge=2000, le=2100)
    data_inicio: date
    data_fim: date
    vagas: int = Field(gt=0)

    @model_validator(mode="after")
    def _vigencia_valida(self) -> "RenovacaoDeCiclo":
        if self.data_fim < self.data_inicio:
            raise ValueError("data_fim nao pode ser anterior a data_inicio")
        return self


class AtualizacaoDeCiclo(ModeloDaApi):
    """Todos opcionais (PATCH parcial). A combinacao final de datas e
    conferida no servico, nao aqui — um request so com `data_fim` nao tem
    como saber, sozinho, se o resultado respeita `data_fim >= data_inicio`
    contra o `data_inicio` que ja esta salvo. O mesmo vale para `status`: a
    transicao permitida depende do status atual (maquina de estados no
    servico)."""

    data_inicio: date | None = None
    data_fim: date | None = None
    vagas: int | None = Field(default=None, gt=0)
    status: str | None = None

    @model_validator(mode="after")
    def _status_valido(self) -> "AtualizacaoDeCiclo":
        if self.status is not None and self.status not in STATUS:
            raise ValueError(f"status deve ser um de {sorted(STATUS)}")
        return self


class DiaDaGrade(ModeloDaApi):
    """Um item da grade semanal enviada em `PUT .../dias-de-atividade`."""

    dia_semana: int = Field(ge=1, le=7, description="ISO 8601: 1=segunda ... 7=domingo")
    hora_inicio: time
    hora_fim: time

    @model_validator(mode="after")
    def _horario_valido(self) -> "DiaDaGrade":
        # Horario de parede, sem fuso: a coluna e `time` sem fuso, e misturar
        # "14:00:00-03:00" com horarios sem fuso faz a comparacao e a
        # ordenacao da grade estourarem TypeError (500).
        if self.hora_inicio.tzinfo is not None or self.hora_fim.tzinfo is not None:
            raise ValueError("horaInicio e horaFim nao aceitam fuso horario")
        if self.hora_fim <= self.hora_inicio:
            raise ValueError("hora_fim deve ser depois de hora_inicio")
        return self


class GradeDeDias(ModeloDaApi):
    dias: list[DiaDaGrade]


class DiaAtividadeNaLista(ModeloDaApi):
    id: int
    ciclo_id: int
    dia_semana: int
    hora_inicio: time
    hora_fim: time
