"""Rotas da fila de espera (spec 003).

| Recurso        | admin | coordenacao | educador | psicologo |
|----------------|-------|-------------|----------|-----------|
| Fila de espera | CRUD* | CRUD*       | —        | —         |

`CRUD*` = sem excluir: candidato que desiste e encerrado, e a role de banco
nem tem DELETE em `fila_espera`.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.fila_espera import FilaEspera
from app.routers.criancas import _detalhe_de_crianca
from app.schemas.comum import Pagina
from app.schemas.fila import (
    AtualizacaoDeCandidato,
    CandidatoNaLista,
    CriacaoDeCandidato,
    Encerramento,
    Promocao,
    ResultadoDaPromocao,
)
from app.schemas.paginacao import Paginacao, paginacao
from app.services import criancas, fila

router = APIRouter(tags=["fila de espera"])

PodeUsar = Depends(exige_papeis("admin", "coordenacao"))


def _erro(codigo_http: int, codigo: str, mensagem: str, detalhes: list | None = None):
    detail: dict = {"codigo": codigo, "mensagem": mensagem}
    if detalhes:
        detail["detalhes"] = detalhes
    return HTTPException(status_code=codigo_http, detail=detail)


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    try:
        yield
    except fila.CandidatoNaoEncontrado:
        raise _erro(404, "candidato_nao_encontrado", "Candidato nao encontrado.") from None
    except fila.SituacaoInvalida as erro:
        raise _erro(409, erro.codigo, str(erro)) from None
    except fila.ErroDaFila as erro:
        raise _erro(422, erro.codigo, str(erro)) from None
    # A promocao cria a crianca pela regra da spec 004.
    except criancas.PossivelDuplicidade as erro:
        raise _erro(
            409, erro.codigo, str(erro), [{"criancaId": ident} for ident in erro.ids]
        ) from None
    except criancas.ErroDeCadastro as erro:
        raise _erro(422, erro.codigo, str(erro)) from None


def _saida(candidato: FilaEspera, hoje: date | None = None) -> CandidatoNaLista:
    return CandidatoNaLista.model_validate(
        {
            **{c.key: getattr(candidato, c.key) for c in FilaEspera.__table__.columns},
            "dias_de_espera": fila.dias_de_espera(candidato, hoje or date.today()),
        }
    )


@router.get("/fila-espera", response_model=Pagina[CandidatoNaLista], dependencies=[PodeUsar])
def listar_fila(
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    status_: Annotated[
        Literal["aguardando", "admitido", "encerrado"] | None, Query(alias="status")
    ] = None,
    projeto_id: Annotated[int | None, Query()] = None,
    busca: Annotated[str | None, Query(max_length=200)] = None,
) -> Pagina[CandidatoNaLista]:
    """US-09: por data de entrada, o mais antigo primeiro. `?status=aguardando`
    e a fila ativa."""
    consulta = select(FilaEspera)
    if status_ is not None:
        consulta = consulta.where(FilaEspera.status == status_)
    if projeto_id is not None:
        consulta = consulta.where(FilaEspera.projeto_interesse_id == projeto_id)
    if busca and busca.strip():
        escapada = busca.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        consulta = consulta.where(FilaEspera.nome.ilike(f"%{escapada}%", escape="\\"))

    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    itens = db.scalars(
        consulta.order_by(FilaEspera.entrou_em, FilaEspera.id)
        .limit(pag.tamanho)
        .offset(pag.deslocamento)
    ).all()
    hoje = date.today()
    return Pagina(
        itens=[_saida(c, hoje) for c in itens],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


@router.post(
    "/fila-espera",
    response_model=CandidatoNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeUsar],
)
def registrar_candidato(
    dados: CriacaoDeCandidato, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> CandidatoNaLista:
    with _traduzindo_erros():
        candidato = fila.criar_candidato(db, autor_id=usuario.id, **dados.model_dump())
    db.commit()
    db.refresh(candidato)
    return _saida(candidato)


@router.get(
    "/fila-espera/{candidato_id}", response_model=CandidatoNaLista, dependencies=[PodeUsar]
)
def obter_candidato(
    candidato_id: int, db: Annotated[Session, Depends(get_db)]
) -> CandidatoNaLista:
    candidato = db.get(FilaEspera, candidato_id)
    if candidato is None:
        raise _erro(404, "candidato_nao_encontrado", "Candidato nao encontrado.")
    return _saida(candidato)


@router.patch(
    "/fila-espera/{candidato_id}", response_model=CandidatoNaLista, dependencies=[PodeUsar]
)
def atualizar_candidato(
    candidato_id: int,
    dados: AtualizacaoDeCandidato,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CandidatoNaLista:
    """Dados e situacao externa (US-10). Resolver ou dispensar a pendencia
    (`aprovacaoExterna: aprovada | dispensada`) libera a matricula (RN11)."""
    with _traduzindo_erros():
        candidato, _mudou = fila.atualizar_candidato(
            db,
            autor_id=usuario.id,
            candidato_id=candidato_id,
            mudancas=dados.model_dump(include=dados.model_fields_set),
        )
    db.commit()
    db.refresh(candidato)
    return _saida(candidato)


@router.post(
    "/fila-espera/{candidato_id}/promover",
    response_model=ResultadoDaPromocao,
    dependencies=[PodeUsar],
)
def promover_candidato(
    candidato_id: int,
    dados: Promocao,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ResultadoDaPromocao:
    """US-11: cria o cadastro da crianca com o nome da fila e admite o
    candidato. 409 `possivel_duplicidade` como no `POST /criancas`."""
    with _traduzindo_erros():
        candidato, crianca = fila.promover(
            db, autor_id=usuario.id, candidato_id=candidato_id, **dados.model_dump()
        )
    db.commit()
    db.refresh(candidato)
    db.refresh(crianca)
    return ResultadoDaPromocao(
        candidato=_saida(candidato),
        crianca=_detalhe_de_crianca(db, crianca),
        pendencia_externa=candidato.aprovacao_externa == "aguardando",
    )


@router.post(
    "/fila-espera/{candidato_id}/encerrar",
    response_model=CandidatoNaLista,
    dependencies=[PodeUsar],
)
def encerrar_candidato(
    candidato_id: int,
    dados: Encerramento,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CandidatoNaLista:
    with _traduzindo_erros():
        candidato = fila.encerrar(
            db,
            autor_id=usuario.id,
            candidato_id=candidato_id,
            encerrado_em=dados.encerrado_em,
            motivo=dados.motivo,
        )
    db.commit()
    db.refresh(candidato)
    return _saida(candidato)
