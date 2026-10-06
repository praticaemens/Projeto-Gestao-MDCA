"""Rotas de projetos, ciclos e eixos (spec 002).

Permissoes, da tabela de `specs/002-projetos-e-ciclos/spec.md`:

| Recurso           | admin | coordenacao | educador | psicologo |
|-------------------|-------|-------------|----------|-----------|
| Projetos e ciclos | CRUD* | CRUD*       | leitura  | leitura   |
| Dias de atividade | CRUD  | CRUD        | leitura  | leitura   |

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
    AtualizacaoDeCiclo,
    AtualizacaoDeProjeto,
    CicloNaLista,
    CriacaoDeCiclo,
    CriacaoDeProjeto,
    DiaAtividadeNaLista,
    EixoNaLista,
    GradeDeDias,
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
    try:
        projeto = servico.criar_projeto(
            db,
            autor_id=usuario.id,
            nome=dados.nome,
            tipo=dados.tipo,
            eixo_atuacao_id=dados.eixo_atuacao_id,
            descricao=dados.descricao,
        )
    except servico.EixoInexistente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "codigo": "eixo_nao_encontrado",
                "mensagem": "Eixo de atuacao nao encontrado.",
            },
        ) from None
    db.commit()
    db.refresh(projeto)
    return ProjetoNaLista.model_validate(projeto)


@router.patch("/projetos/{projeto_id}", response_model=ProjetoNaLista, dependencies=[PodeEscrever])
def atualizar_projeto(
    projeto_id: int,
    dados: AtualizacaoDeProjeto,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ProjetoNaLista:
    # `ativo` e os demais campos sao duas acoes de auditoria distintas
    # (ver services/projetos.py) — podem vir juntas no mesmo PATCH.
    # Campos passados um a um, nao `**model_dump()`: um campo novo no schema
    # sem par no servico seria TypeError (500) em vez de erro de tipo no mypy.
    enviados = dados.model_fields_set - {"ativo"}
    try:
        projeto: Projeto | None = None
        if enviados:
            projeto, _mudou = servico.atualizar_dados(
                db,
                autor_id=usuario.id,
                projeto_id=projeto_id,
                nome=dados.nome,
                tipo=dados.tipo,
                eixo_atuacao_id=dados.eixo_atuacao_id,
                # `null` explicito limpa; ausente nao mexe.
                descricao=dados.descricao if "descricao" in enviados else servico.NAO_ENVIADO,
            )
        if dados.ativo is not None:
            projeto, _mudou = servico.definir_ativo(
                db, autor_id=usuario.id, projeto_id=projeto_id, ativo=dados.ativo
            )
        if projeto is None:
            # PATCH sem nenhum campo: so confere que o projeto existe.
            projeto = db.get(Projeto, projeto_id)
            if projeto is None:
                raise servico.ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    except servico.ProjetoNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        ) from None
    except servico.EixoInexistente:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "codigo": "eixo_nao_encontrado",
                "mensagem": "Eixo de atuacao nao encontrado.",
            },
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


@router.post(
    "/ciclos",
    response_model=CicloNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_ciclo(
    dados: CriacaoDeCiclo,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CicloNaLista:
    try:
        ciclo = servico.criar_ciclo(
            db,
            autor_id=usuario.id,
            projeto_id=dados.projeto_id,
            ano=dados.ano,
            data_inicio=dados.data_inicio,
            data_fim=dados.data_fim,
            vagas=dados.vagas,
            renovacao_de_ciclo_id=dados.renovacao_de_ciclo_id,
        )
    except servico.ProjetoNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
        ) from None
    except servico.CicloNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "codigo": "ciclo_de_renovacao_nao_encontrado",
                "mensagem": "O ciclo informado em renovacao_de_ciclo_id nao existe.",
            },
        ) from None
    except servico.CicloInvalido as erro:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"codigo": "ciclo_invalido", "mensagem": str(erro)},
        ) from None
    db.commit()
    db.refresh(ciclo)
    return CicloNaLista.model_validate(ciclo)


@router.patch("/ciclos/{ciclo_id}", response_model=CicloNaLista, dependencies=[PodeEscrever])
def atualizar_ciclo(
    ciclo_id: int,
    dados: AtualizacaoDeCiclo,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> CicloNaLista:
    try:
        ciclo, _mudou = servico.atualizar_ciclo(
            db,
            autor_id=usuario.id,
            ciclo_id=ciclo_id,
            data_inicio=dados.data_inicio,
            data_fim=dados.data_fim,
            vagas=dados.vagas,
            status=dados.status,
        )
    except servico.CicloNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "ciclo_nao_encontrado", "mensagem": "Ciclo nao encontrado."},
        ) from None
    except servico.CicloInvalido as erro:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"codigo": "ciclo_invalido", "mensagem": str(erro)},
        ) from None
    except servico.TransicaoDeStatusInvalida as erro:
        # 409, mesmo criterio de usuarios.py: o pedido e valido, o estado
        # atual do ciclo e que nao permite.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"codigo": "transicao_de_status_invalida", "mensagem": str(erro)},
        ) from None
    db.commit()
    db.refresh(ciclo)
    return CicloNaLista.model_validate(ciclo)


@router.get("/ciclos/{ciclo_id}/dias-de-atividade", response_model=list[DiaAtividadeNaLista])
def listar_dias_atividade(
    ciclo_id: int,
    _: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> list[DiaAtividadeNaLista]:
    """Leitura da grade para todos os papeis (tabela da spec 002). Lista
    curta e fechada (no maximo alguns horarios por semana), sem paginacao —
    mesmo formato de resposta do PUT, para o frontend preencher o formulario
    com o que recebe aqui e devolver no PUT."""
    try:
        dias = servico.listar_dias_atividade(db, ciclo_id=ciclo_id)
    except servico.CicloNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "ciclo_nao_encontrado", "mensagem": "Ciclo nao encontrado."},
        ) from None
    return [DiaAtividadeNaLista.model_validate(d) for d in dias]


@router.put(
    "/ciclos/{ciclo_id}/dias-de-atividade",
    response_model=list[DiaAtividadeNaLista],
    dependencies=[PodeEscrever],
)
def definir_dias_atividade(
    ciclo_id: int,
    grade: GradeDeDias,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> list[DiaAtividadeNaLista]:
    """Substitui a grade inteira (plano.md 2.3/5): nao e um PATCH de item,
    e a lista completa de dias que o ciclo passa a ter dali em diante."""
    try:
        dias = servico.definir_dias_atividade(
            db,
            autor_id=usuario.id,
            ciclo_id=ciclo_id,
            dias=[(d.dia_semana, d.hora_inicio, d.hora_fim) for d in grade.dias],
        )
    except servico.CicloNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "ciclo_nao_encontrado", "mensagem": "Ciclo nao encontrado."},
        ) from None
    except servico.DiaAtividadeSobreposto as erro:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"codigo": "dia_atividade_sobreposto", "mensagem": str(erro)},
        ) from None
    db.commit()
    for dia in dias:
        db.refresh(dia)
    return [DiaAtividadeNaLista.model_validate(d) for d in dias]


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
