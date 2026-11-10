"""Rotas de projetos, ciclos e eixos (spec 002).

Permissoes, da tabela de `specs/002-projetos-e-ciclos/spec.md`:

| Recurso           | admin | coordenacao | educador | psicologo |
|-------------------|-------|-------------|----------|-----------|
| Projetos e ciclos | CRUD* | CRUD*       | leitura  | leitura   |

`CRUD*` e "CRUD sem excluir", literal: nao existe rota de exclusao, e a role
de banco nao tem `DELETE` em `projeto` nem em `ciclo`.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.ciclo import Ciclo
from app.models.eixo_atuacao import EixoAtuacao
from app.models.projeto import Projeto
from app.schemas.comum import Pagina
from app.schemas.paginacao import Paginacao, paginacao
from app.schemas.projeto import (
    AtualizacaoDeProjeto,
    CicloNaLista,
    EixoNaLista,
    ProjetoNaLista,
)
from app.services import projetos as servico

router = APIRouter(tags=["projetos"])

# Leitura e de todos os papeis; escrita e de admin e coordenacao.
PodeEscrever = Depends(exige_papeis("admin", "coordenacao"))


@router.get("/projetos", response_model=Pagina[ProjetoNaLista])
def listar_projetos(
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    ativo: Annotated[bool | None, Query(description="Filtra por situacao")] = None,
) -> Pagina[ProjetoNaLista]:
    consulta = select(Projeto)
    if ativo is not None:
        consulta = consulta.where(Projeto.ativo.is_(ativo))

    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    itens = db.scalars(
        # Ordem estavel: sem o `id` no fim, dois projetos de mesmo nome podem
        # trocar de lugar entre paginas e um deles nunca aparecer.
        consulta.order_by(Projeto.nome, Projeto.id).limit(pag.tamanho).offset(pag.deslocamento)
    ).all()

    return Pagina(
        itens=[ProjetoNaLista.model_validate(p) for p in itens],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


@router.patch("/projetos/{projeto_id}", response_model=ProjetoNaLista, dependencies=[PodeEscrever])
def atualizar_projeto(
    projeto_id: int,
    dados: AtualizacaoDeProjeto,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ProjetoNaLista:
    try:
        projeto, _mudou = servico.definir_ativo(
            db, autor_id=usuario.id, projeto_id=projeto_id, ativo=dados.ativo
        )
    except servico.ProjetoNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        ) from None
    db.commit()
    db.refresh(projeto)
    return ProjetoNaLista.model_validate(projeto)


@router.get("/ciclos", response_model=Pagina[CicloNaLista])
def listar_ciclos(
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    projeto_id: Annotated[int | None, Query()] = None,
) -> Pagina[CicloNaLista]:
    consulta = select(Ciclo)
    if projeto_id is not None:
        consulta = consulta.where(Ciclo.projeto_id == projeto_id)

    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    itens = db.scalars(
        consulta.order_by(Ciclo.ano.desc(), Ciclo.id)
        .limit(pag.tamanho)
        .offset(pag.deslocamento)
    ).all()

    return Pagina(
        itens=[CicloNaLista.model_validate(c) for c in itens],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


@router.get("/eixos-de-atuacao", response_model=Pagina[EixoNaLista])
def listar_eixos(
    _: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> Pagina[EixoNaLista]:
    """Lista fechada e pequena (tres linhas hoje), semeada pela migration
    0001. Sem paginacao de verdade: o envelope existe so para a resposta ter
    o mesmo formato das outras listas."""
    itens = db.scalars(select(EixoAtuacao).order_by(EixoAtuacao.nome)).all()
    return Pagina(
        itens=[EixoNaLista.model_validate(e) for e in itens],
        total=len(itens),
        pagina=1,
        tamanho=len(itens),
    )
