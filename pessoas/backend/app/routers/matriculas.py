"""Rotas de matriculas (spec 005).

| Recurso    | admin | coordenacao | educador | psicologo |
|------------|-------|-------------|----------|-----------|
| Matriculas | CRUD* | CRUD*       | —        | leitura   |

`CRUD*` = sem excluir: matricula sai com data e motivo e fica no historico.
O educador ve as matriculas do SEU ciclo pela chamada (spec 006), que e o
que a funcao dele exige; o resto segue a decisao provisoria da spec 004.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.ciclo import Ciclo
from app.models.matricula import Matricula
from app.schemas.auth import UsuarioAutenticado
from app.schemas.comum import Pagina
from app.schemas.matricula import (
    CandidatoARematricula,
    CriacaoDeMatricula,
    Desligamento,
    MatriculaComContexto,
    MatriculaNaLista,
    Rematricula,
    ResultadoDaTransferencia,
    Transferencia,
    VagasDoCiclo,
)
from app.services import matriculas as servico
from app.services.escopo import ve_projeto

router = APIRouter(tags=["matriculas"])

PodeLer = Depends(exige_papeis("admin", "coordenacao", "psicologo"))
PodeEscrever = Depends(exige_papeis("admin", "coordenacao"))

_NAO_ENCONTRADO = (servico.MatriculaNaoEncontrada, servico.CicloNaoEncontrado)
# Conflito com o estado atual: reenviar diferente (ou confirmando) resolve.
_CONFLITO = (servico.JaMatriculada, servico.CicloSemVagas, servico.SituacaoInvalida)


def _erro(codigo_http: int, codigo: str, mensagem: str, detalhes: list | None = None):
    detail: dict = {"codigo": codigo, "mensagem": mensagem}
    if detalhes:
        detail["detalhes"] = detalhes
    return HTTPException(status_code=codigo_http, detail=detail)


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    try:
        yield
    except _NAO_ENCONTRADO as erro:
        raise _erro(404, erro.codigo, str(erro)) from None
    except servico.CicloSemVagas as erro:
        raise _erro(
            409,
            erro.codigo,
            str(erro),
            [{"vagas": erro.vagas, "ocupadas": erro.ocupadas, "pedidas": erro.pedidas}],
        ) from None
    except _CONFLITO as erro:
        raise _erro(409, erro.codigo, str(erro)) from None
    except servico.ErroDeMatricula as erro:
        raise _erro(422, erro.codigo, str(erro)) from None


def _ciclo_no_escopo_ou_404(db: Session, usuario: UsuarioAutenticado, ciclo_id: int) -> Ciclo:
    """Ciclo que a pessoa nao ve responde 404, nao 403 — dizer "existe, mas
    nao e seu" ja entrega dado (mesma regra de `services/escopo.py`)."""
    ciclo = _ciclo_ou_404(db, ciclo_id)
    if not ve_projeto(db, usuario, ciclo.projeto_id):
        raise _erro(404, "ciclo_nao_encontrado", "Ciclo nao encontrado.")
    return ciclo


def _ciclo_ou_404(db: Session, ciclo_id: int) -> Ciclo:
    ciclo = db.get(Ciclo, ciclo_id)
    if ciclo is None:
        raise _erro(404, "ciclo_nao_encontrado", "Ciclo nao encontrado.")
    return ciclo


@router.post(
    "/matriculas",
    response_model=MatriculaNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def matricular(
    dados: CriacaoDeMatricula, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> MatriculaNaLista:
    """US-16/US-17. 409 `ciclo_sem_vagas` (com vagas e ocupadas) quando o
    ciclo esta cheio; reenviar com `confirmarSemVaga: true` grava. 422
    `aprovacao_externa_pendente` quando o CRAS ainda nao respondeu (RN11)."""
    with _traduzindo_erros():
        matricula = servico.matricular(db, autor_id=usuario.id, **dados.model_dump())
    db.commit()
    db.refresh(matricula)
    return MatriculaNaLista.model_validate(matricula)


@router.get("/matriculas/{matricula_id}", response_model=MatriculaNaLista, dependencies=[PodeLer])
def obter_matricula(
    matricula_id: int,
    usuario: Annotated[UsuarioAutenticado, PodeLer],
    db: Annotated[Session, Depends(get_db)],
) -> MatriculaNaLista:
    matricula = db.get(Matricula, matricula_id)
    if matricula is None:
        raise _erro(404, "matricula_nao_encontrada", "Matricula nao encontrada.")
    # Sem isto, bastava enumerar ids para colher nome da crianca, entrada,
    # saida e motivo de saida de qualquer projeto.
    _ciclo_no_escopo_ou_404(db, usuario, matricula.ciclo_id)
    return MatriculaNaLista.model_validate(matricula)


@router.post(
    "/matriculas/{matricula_id}/desligar",
    response_model=MatriculaNaLista,
    dependencies=[PodeEscrever],
)
def desligar(
    matricula_id: int,
    dados: Desligamento,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> MatriculaNaLista:
    """US-18: encerra com data e motivo; a vaga volta na hora."""
    with _traduzindo_erros():
        matricula = servico.desligar(
            db,
            autor_id=usuario.id,
            matricula_id=matricula_id,
            data_saida=dados.data_saida,
            motivo=dados.motivo,
        )
    db.commit()
    db.refresh(matricula)
    return MatriculaNaLista.model_validate(matricula)


@router.post(
    "/matriculas/{matricula_id}/transferir",
    response_model=ResultadoDaTransferencia,
    dependencies=[PodeEscrever],
)
def transferir(
    matricula_id: int,
    dados: Transferencia,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ResultadoDaTransferencia:
    """US-18: origem encerrada e destino criado num commit so."""
    with _traduzindo_erros():
        origem, destino = servico.transferir(
            db, autor_id=usuario.id, matricula_id=matricula_id, **dados.model_dump()
        )
    db.commit()
    db.refresh(origem)
    db.refresh(destino)
    return ResultadoDaTransferencia(
        origem=MatriculaNaLista.model_validate(origem),
        destino=MatriculaNaLista.model_validate(destino),
    )


@router.get(
    "/ciclos/{ciclo_id}/matriculas",
    response_model=Pagina[MatriculaComContexto],
    dependencies=[PodeLer],
)
def matriculas_do_ciclo(
    ciclo_id: int,
    usuario: Annotated[UsuarioAutenticado, PodeLer],
    db: Annotated[Session, Depends(get_db)],
    status_: Annotated[Literal["ativa", "encerrada"] | None, Query(alias="status")] = None,
) -> Pagina[MatriculaComContexto]:
    """Sem paginacao de verdade: um ciclo tem dezenas de matriculas, e a tela
    mostra todas. O envelope e o mesmo das outras listas."""
    _ciclo_no_escopo_ou_404(db, usuario, ciclo_id)
    itens = [
        MatriculaComContexto.model_validate(m)
        for m in servico.listar_com_contexto(db, ciclo_id=ciclo_id, status=status_)
    ]
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


@router.get("/ciclos/{ciclo_id}/vagas", response_model=VagasDoCiclo, dependencies=[PodeLer])
def vagas_do_ciclo(
    ciclo_id: int,
    usuario: Annotated[UsuarioAutenticado, PodeLer],
    db: Annotated[Session, Depends(get_db)],
) -> VagasDoCiclo:
    """US-17: totais, ocupadas (matriculas ativas) e disponiveis."""
    _ciclo_no_escopo_ou_404(db, usuario, ciclo_id)
    with _traduzindo_erros():
        contagem = servico.vagas(db, ciclo_id)
    return VagasDoCiclo(
        ciclo_id=ciclo_id,
        vagas=contagem.vagas,
        ocupadas=contagem.ocupadas,
        disponiveis=contagem.disponiveis,
    )


@router.get(
    "/ciclos/{ciclo_id}/rematricula",
    response_model=Pagina[CandidatoARematricula],
    dependencies=[PodeEscrever],
)
def candidatos_a_rematricula(
    ciclo_id: int, db: Annotated[Session, Depends(get_db)]
) -> Pagina[CandidatoARematricula]:
    """US-19: criancas do ciclo que este renova, ativas e ainda sem
    matricula aqui. Lista vazia se o ciclo nao renova nenhum."""
    with _traduzindo_erros():
        pares = servico.candidatos_a_rematricula(db, ciclo_id)
    itens = [
        CandidatoARematricula(
            crianca_id=crianca.id,
            crianca_nome=crianca.nome,
            matricula_anterior_id=matricula.id,
            situacao_anterior=matricula.status,
        )
        for matricula, crianca in pares
    ]
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


@router.post(
    "/ciclos/{ciclo_id}/rematricula",
    response_model=Pagina[MatriculaNaLista],
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def rematricular(
    ciclo_id: int,
    dados: Rematricula,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> Pagina[MatriculaNaLista]:
    """US-19: tudo ou nada — uma crianca fora da lista desfaz o lote."""
    with _traduzindo_erros():
        novas = servico.rematricular(
            db, autor_id=usuario.id, ciclo_id=ciclo_id, **dados.model_dump()
        )
    db.commit()
    itens = []
    for matricula in novas:
        db.refresh(matricula)
        itens.append(MatriculaNaLista.model_validate(matricula))
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))
