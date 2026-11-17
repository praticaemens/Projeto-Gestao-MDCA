from datetime import date, datetime

from pydantic import Field, field_validator

from app.schemas.comum import EntradaDaApi, ModeloDaApi, sem_byte_nulo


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
    # Da equipe do projeto (`projeto_membro` com papel `coordenador`), spec 016.
    coordenador_id: int | None = None
    coordenador: str | None = None


def _texto(valor: str | None) -> str | None:
    sem_byte_nulo(valor)
    return valor.strip() if isinstance(valor, str) else valor


class CriacaoDeProjeto(EntradaDaApi):
    """Spec 016 (tela "Novo projeto"). `tipo` comeca `a_definir` quando a tela
    nao pergunta."""

    nome: str = Field(min_length=1, max_length=200)
    tipo: str = Field(default="a_definir", max_length=30)
    eixo_atuacao_id: int
    descricao: str | None = Field(default=None, max_length=2000)
    coordenador_id: int | None = None

    _t = field_validator("nome", "descricao")(_texto)


class AtualizacaoDeProjeto(ModeloDaApi):
    """RN01/RN03: projeto nao e excluido — vira inativo e continua
    referenciavel pelo financeiro, inclusive anos depois. Os outros campos sao
    da tela "Configuracoes do projeto" (spec 016); so muda o que vier."""

    ativo: bool | None = Field(default=None, description="false tira das listas de selecao; o registro fica")
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    tipo: str | None = Field(default=None, max_length=30)
    eixo_atuacao_id: int | None = None
    descricao: str | None = Field(default=None, max_length=2000)
    coordenador_id: int | None = None

    _t = field_validator("nome", "descricao")(_texto)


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
