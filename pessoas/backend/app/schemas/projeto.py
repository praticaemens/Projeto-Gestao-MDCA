from datetime import date, datetime

from pydantic import Field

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
    descricao: str | None
    ativo: bool
    criado_em: datetime


class AtualizacaoDeProjeto(ModeloDaApi):
    """RN01/RN03: projeto nao e excluido — vira inativo e continua
    referenciavel pelo financeiro, inclusive anos depois."""

    ativo: bool = Field(description="false tira das listas de selecao; o registro fica")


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
