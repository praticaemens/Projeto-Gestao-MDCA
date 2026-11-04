"""Schemas de matricula (spec 005)."""

from datetime import date

from pydantic import Field, field_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo


def _aparar(valor: object) -> object:
    # Local, e nao importado de schemas/crianca: aquele modulo importa este
    # (a consulta da crianca traz as matriculas, US-13).
    return sem_byte_nulo(valor.strip()) if isinstance(valor, str) else valor


class MatriculaNaLista(ModeloDaApi):
    id: int
    crianca_id: int
    ciclo_id: int
    data_entrada: date
    data_saida: date | None
    status: str
    motivo_saida: str | None
    origem_matricula_id: int | None


class MatriculaComContexto(MatriculaNaLista):
    """Para a consulta da crianca (US-13) e do ciclo: o suficiente para a
    tela mostrar "Reforco escolar 2026" ou o nome da crianca sem outra
    requisicao."""

    crianca_nome: str
    projeto_id: int
    projeto_nome: str
    ciclo_ano: int


class CriacaoDeMatricula(EntradaDaApi):
    """US-16. `confirmarSemVaga` aceita matricular acima das vagas depois do
    aviso (US-17)."""

    crianca_id: int
    ciclo_id: int
    data_entrada: date
    confirmar_sem_vaga: bool = False


class Desligamento(EntradaDaApi):
    data_saida: date
    motivo: str = Field(min_length=1, max_length=500)

    _motivo = field_validator("motivo", mode="before")(_aparar)


class Transferencia(EntradaDaApi):
    """US-18: encerra a matricula e abre a do destino na mesma operacao,
    com a mesma data."""

    ciclo_destino_id: int
    data: date
    motivo: str = Field(min_length=1, max_length=500)
    confirmar_sem_vaga: bool = False

    _motivo = field_validator("motivo", mode="before")(_aparar)


class ResultadoDaTransferencia(ModeloDaApi):
    origem: MatriculaNaLista
    destino: MatriculaNaLista


class VagasDoCiclo(ModeloDaApi):
    ciclo_id: int
    vagas: int
    ocupadas: int
    disponiveis: int


class CandidatoARematricula(ModeloDaApi):
    crianca_id: int
    crianca_nome: str
    matricula_anterior_id: int
    situacao_anterior: str


class Rematricula(EntradaDaApi):
    crianca_ids: list[int] = Field(min_length=1, max_length=500)
    data_entrada: date
    confirmar_sem_vaga: bool = False
