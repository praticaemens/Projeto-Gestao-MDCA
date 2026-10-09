"""Rotas de projetos, ciclos, grade de dias e eixos (spec 002).

Permissoes, da tabela de `specs/002-projetos-e-ciclos/spec.md`:

| Recurso           | admin | coordenacao | educador | psicologo |
|-------------------|-------|-------------|----------|-----------|
| Projetos e ciclos | CRUD* | CRUD*       | leitura  | leitura   |
| Dias de atividade | CRUD  | CRUD        | leitura  | leitura   |

`CRUD*` e "CRUD sem excluir", literal: nao existe rota de exclusao, e a role
de banco nao tem `DELETE` em `projeto` nem em `ciclo`. A grade de dias e
reescrita inteira por `PUT`, nunca apagada linha a linha por rota.
"""

from collections.abc import Iterator
from contextlib import contextmanager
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
    AtualizacaoDeCiclo,
    AtualizacaoDeProjeto,
    CicloNaLista,
    CriacaoDeCiclo,
    CriacaoDeProjeto,
    DiaDeAtividade,
    EixoNaLista,
    GradeDeDias,
    ProjetoNaLista,
)
from app.services import projetos as servico

router = APIRouter(tags=["projetos"])

# Leitura e de todos os papeis; escrita e de admin e coordenacao.
PodeEscrever = Depends(exige_papeis("admin", "coordenacao"))


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    """Erro de regra do servico -> envelope do contrato. "Nao encontrado" e
    404; o resto e 422, porque o pedido e que nao pode ser atendido como veio."""
    try:
        yield
    except servico.ProjetoNaoEncontrado:
        # Mesma mensagem de antes destas rotas existirem: a tela pode exibi-la.
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        ) from None
    except servico.CicloNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "ciclo_nao_encontrado", "mensagem": "Ciclo nao encontrado."},
        ) from None
    except servico.ErroDeProjeto as erro:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"codigo": erro.codigo, "mensagem": str(erro)},
        ) from None


def _pagina_de_ciclos(
    db: Session, pag: Paginacao, projeto_id: int | None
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


# ------------------------------------------------------------------ projetos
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


@router.post(
    "/projetos",
    response_model=ProjetoNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_projeto(
    dados: CriacaoDeProjeto,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ProjetoNaLista:
    with _traduzindo_erros():
        projeto = servico.criar_projeto(
            db,
            autor_id=usuario.id,
            nome=dados.nome,
            tipo=dados.tipo,
            eixo_atuacao_id=dados.eixo_atuacao_id,
            descricao=dados.descricao,
        )
    db.commit()
    db.refresh(projeto)
    return ProjetoNaLista.model_validate(projeto)


@router.get("/projetos/{projeto_id}", response_model=ProjetoNaLista)
def obter_projeto(
    projeto_id: int, _: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> ProjetoNaLista:
    projeto = db.get(Projeto, projeto_id)
    if projeto is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        )
    return ProjetoNaLista.model_validate(projeto)


@router.patch("/projetos/{projeto_id}", response_model=ProjetoNaLista, dependencies=[PodeEscrever])
def atualizar_projeto(
    projeto_id: int,
    dados: AtualizacaoDeProjeto,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ProjetoNaLista:
    """Edicao parcial. `ativo` continua aceito sozinho, como antes — e o que
    a lista de projetos usa para desativar/reativar."""
    enviados = dados.model_dump(include=dados.model_fields_set)
    ativo = enviados.pop("ativo", None)

    with _traduzindo_erros():
        if enviados:
            servico.atualizar_projeto(
                db, autor_id=usuario.id, projeto_id=projeto_id, mudancas=enviados
            )
        if ativo is not None:
            servico.definir_ativo(db, autor_id=usuario.id, projeto_id=projeto_id, ativo=ativo)
    db.commit()
    projeto = db.get(Projeto, projeto_id)
    assert projeto is not None  # acabou de ser travado nesta transacao
    db.refresh(projeto)
    return ProjetoNaLista.model_validate(projeto)


@router.get("/projetos/{projeto_id}/ciclos", response_model=Pagina[CicloNaLista])
def listar_ciclos_do_projeto(
    projeto_id: int,
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
) -> Pagina[CicloNaLista]:
    """Igual a `GET /ciclos?projeto_id=`, mas responde 404 para projeto
    inexistente em vez de lista vazia — e o que a tela de detalhe precisa."""
    if db.get(Projeto, projeto_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        )
    return _pagina_de_ciclos(db, pag, projeto_id)


@router.post(
    "/projetos/{projeto_id}/ciclos",
    response_model=CicloNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_ciclo(
    projeto_id: int,
    dados: CriacaoDeCiclo,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CicloNaLista:
    """Abre um ciclo (US-06) ou, com `renovacaoDeCicloId`, renova (US-07)."""
    with _traduzindo_erros():
        ciclo = servico.criar_ciclo(
            db,
            autor_id=usuario.id,
            projeto_id=projeto_id,
            ano=dados.ano,
            data_inicio=dados.data_inicio,
            data_fim=dados.data_fim,
            vagas=dados.vagas,
            renovacao_de_ciclo_id=dados.renovacao_de_ciclo_id,
        )
    db.commit()
    db.refresh(ciclo)
    return CicloNaLista.model_validate(ciclo)


# -------------------------------------------------------------------- ciclos
@router.get("/ciclos", response_model=Pagina[CicloNaLista])
def listar_ciclos(
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    projeto_id: Annotated[int | None, Query()] = None,
) -> Pagina[CicloNaLista]:
    return _pagina_de_ciclos(db, pag, projeto_id)


@router.get("/ciclos/{ciclo_id}", response_model=CicloNaLista)
def obter_ciclo(
    ciclo_id: int, _: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> CicloNaLista:
    ciclo = db.get(Ciclo, ciclo_id)
    if ciclo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "ciclo_nao_encontrado", "mensagem": "Ciclo nao encontrado."},
        )
    return CicloNaLista.model_validate(ciclo)


@router.patch("/ciclos/{ciclo_id}", response_model=CicloNaLista, dependencies=[PodeEscrever])
def atualizar_ciclo(
    ciclo_id: int,
    dados: AtualizacaoDeCiclo,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CicloNaLista:
    with _traduzindo_erros():
        ciclo, _mudou = servico.atualizar_ciclo(
            db,
            autor_id=usuario.id,
            ciclo_id=ciclo_id,
            mudancas=dados.model_dump(include=dados.model_fields_set),
        )
    db.commit()
    db.refresh(ciclo)
    return CicloNaLista.model_validate(ciclo)


@router.get("/ciclos/{ciclo_id}/dias", response_model=Pagina[DiaDeAtividade])
def listar_dias(
    ciclo_id: int, _: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> Pagina[DiaDeAtividade]:
    """Grade semanal do ciclo (RN12). Poucas linhas: o envelope existe so
    para a resposta ter o mesmo formato das outras listas."""
    with _traduzindo_erros():
        dias = servico.listar_dias(db, ciclo_id)
    return Pagina(
        itens=[DiaDeAtividade.model_validate(d) for d in dias],
        total=len(dias),
        pagina=1,
        tamanho=len(dias),
    )


@router.put(
    "/ciclos/{ciclo_id}/dias",
    response_model=Pagina[DiaDeAtividade],
    dependencies=[PodeEscrever],
)
def definir_dias(
    ciclo_id: int,
    dados: GradeDeDias,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> Pagina[DiaDeAtividade]:
    """Substitui a grade inteira (US-08). `PUT` e nao `PATCH`: o corpo e o
    conjunto completo, e quem manda lista vazia esta tirando o ciclo da grade."""
    with _traduzindo_erros():
        dias, _mudou = servico.definir_dias_atividade(
            db,
            autor_id=usuario.id,
            ciclo_id=ciclo_id,
            dias=[(d.dia_semana, d.hora_inicio, d.hora_fim) for d in dados.dias],
        )
        itens = [DiaDeAtividade.model_validate(d) for d in dias]
    db.commit()
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


# --------------------------------------------------------------------- eixos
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
