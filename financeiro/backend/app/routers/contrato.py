"""Leitura da superficie do contrato com o modulo pessoas.

Isto NAO e dominio financeiro — e o consumo da fronteira descrita em
`../../CONTRATO-PROJETO-CICLO.md`. Lancamento, rubrica e prestacao de contas
sao deste time e precisam de spec propria antes de virar codigo.

Estas rotas existem por dois motivos praticos:

1. O financeiro precisa escolher um projeto/ciclo REAL ao amarrar orcamento —
   e e exatamente isso que o contrato promete poder ler.
2. Elas provam a cadeia inteira funcionando: token emitido por pessoas,
   validado aqui, usado para ler `pessoas.projeto` com a role `financeiro_app`.

**Somente leitura, e nunca escrita.** A role de banco tambem nao permite — ha
asserção de catalogo do lado de pessoas garantindo isso
(`scripts/testa_privilegios.py`).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado
from app.core.db import get_db
from app.schemas.auth import UsuarioAutenticado
from app.schemas.comum import ModeloDaApi, Pagina

router = APIRouter(tags=["contrato"])

TAMANHO_MAXIMO = 200


class ProjetoDoContrato(ModeloDaApi):
    """So os campos que o contrato garante. Nao acrescente campo aqui sem
    conferir a superficie publica — o que nao esta la pode mudar sem aviso."""

    id: int
    nome: str
    tipo: str
    ativo: bool


class CicloDoContrato(ModeloDaApi):
    id: int
    projeto_id: int
    ano: int
    data_inicio: str
    data_fim: str
    status: str
    renovacao_de_ciclo_id: int | None


@router.get("/auth/eu", response_model=UsuarioAutenticado)
def eu(usuario: UsuarioLogado) -> UsuarioAutenticado:
    """Quem este servico acha que voce e.

    Existe para diagnostico: se o login funciona no portal de pessoas mas
    nao aqui, esta rota diz de qual lado esta o problema.
    """
    return usuario


@router.get("/projetos-disponiveis", response_model=Pagina[ProjetoDoContrato])
def projetos_disponiveis(
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    apenas_ativos: Annotated[bool, Query()] = True,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=TAMANHO_MAXIMO)] = 20,
) -> Pagina[ProjetoDoContrato]:
    filtro = "WHERE ativo" if apenas_ativos else ""
    total = db.execute(text(f"SELECT count(*) FROM pessoas.projeto {filtro}")).scalar_one()
    linhas = db.execute(
        text(
            f"""
            SELECT id, nome, tipo, ativo FROM pessoas.projeto {filtro}
            ORDER BY nome, id LIMIT :limite OFFSET :deslocamento
            """
        ),
        {"limite": tamanho, "deslocamento": (pagina - 1) * tamanho},
    ).all()
    return Pagina(
        itens=[ProjetoDoContrato.model_validate(linha._mapping) for linha in linhas],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
    )


@router.get("/ciclos-disponiveis", response_model=Pagina[CicloDoContrato])
def ciclos_disponiveis(
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    projeto_id: Annotated[int | None, Query()] = None,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamanho: Annotated[int, Query(ge=1, le=TAMANHO_MAXIMO)] = 20,
) -> Pagina[CicloDoContrato]:
    """Ciclos de um projeto, ou todos. O financeiro amarra verba ao ciclo, e a
    continuidade entre edicoes e `renovacao_de_ciclo_id`, nunca o `ano`
    (RN04 do modulo pessoas)."""
    filtro = "WHERE projeto_id = :p" if projeto_id is not None else ""
    parametros: dict[str, int] = {"p": projeto_id} if projeto_id is not None else {}
    total = db.execute(
        text(f"SELECT count(*) FROM pessoas.ciclo {filtro}"), parametros
    ).scalar_one()
    # Paginado como `projetos-disponiveis`. Sem isto, chamar sem `projeto_id`
    # serializava a tabela inteira (cresce com projetos x anos), e o envelope
    # devolvia `tamanho=0` quando nao havia ciclo — divisao por zero em
    # qualquer cliente que calcule numero de paginas.
    linhas = db.execute(
        text(
            f"""
            SELECT id, projeto_id, ano, data_inicio::text, data_fim::text,
                   status, renovacao_de_ciclo_id
            FROM pessoas.ciclo {filtro}
            ORDER BY ano DESC, id LIMIT :limite OFFSET :deslocamento
            """
        ),
        parametros | {"limite": tamanho, "deslocamento": (pagina - 1) * tamanho},
    ).all()
    return Pagina(
        itens=[CicloDoContrato.model_validate(linha._mapping) for linha in linhas],
        total=total,
        pagina=pagina,
        tamanho=tamanho,
    )
