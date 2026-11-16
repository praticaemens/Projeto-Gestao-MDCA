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

from app.auth.dependencies import PodeGerir, UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.core.erros import invalido, nao_encontrado
from app.models.ciclo import Ciclo
from app.models.eixo_atuacao import EixoAtuacao
from app.models.papel import Papel
from app.models.projeto import Projeto
from app.models.projeto_membro import ProjetoMembro
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.schemas.comum import Pagina
from app.schemas.paginacao import Paginacao, paginacao
from app.schemas.projeto import (
    AtualizacaoDeProjeto,
    CicloNaLista,
    CriacaoDeProjeto,
    EixoNaLista,
    ProjetoNaLista,
)
from app.schemas.telas import MembroCriacao, MembroSaida
from app.services import escopo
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
        itens=_com_coordenador(db, itens),
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


def _com_coordenador(db: Session, projetos) -> list[ProjetoNaLista]:
    """Coordenacao de cada projeto numa consulta so (sem N+1)."""
    ids = [p.id for p in projetos]
    coord = {
        pid: (uid, nome)
        for pid, uid, nome in db.execute(
            select(ProjetoMembro.projeto_id, Usuario.id, Usuario.nome)
            .join(Usuario, Usuario.id == ProjetoMembro.usuario_id)
            .where(ProjetoMembro.projeto_id.in_(ids or [-1]), ProjetoMembro.papel == "coordenador")
        ).all()
    }
    saida = []
    for p in projetos:
        item = ProjetoNaLista.model_validate(p)
        if p.id in coord:
            item.coordenador_id, item.coordenador = coord[p.id]
        saida.append(item)
    return saida


def _projeto_404() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"codigo": "projeto_nao_encontrado", "mensagem": "Projeto nao encontrado."},
    )


def _dado_invalido(db: Session, erro: Exception) -> HTTPException:
    db.rollback()
    mensagem = str(erro) or "Dado invalido."
    return invalido([{"campo": "", "erro": mensagem}], mensagem)


@router.post("/projetos", response_model=ProjetoNaLista, status_code=status.HTTP_201_CREATED)
def criar_projeto(
    dados: CriacaoDeProjeto, usuario: PodeGerir, db: Annotated[Session, Depends(get_db)]
) -> ProjetoNaLista:
    """Spec 016 (tela "Novo projeto"). Admin e coordenacao, como o resto da
    escrita de projeto."""
    try:
        projeto = servico.criar(
            db, autor_id=usuario.id, nome=dados.nome, tipo=dados.tipo,
            eixo_atuacao_id=dados.eixo_atuacao_id, descricao=dados.descricao,
        )
        if dados.coordenador_id is not None:
            servico.definir_coordenador(
                db, autor_id=usuario.id, projeto_id=projeto.id, usuario_id=dados.coordenador_id
            )
    except (servico.DadoInvalido, servico.UsuarioNaoEncontrado) as erro:
        raise _dado_invalido(db, erro) from None
    db.commit()
    db.refresh(projeto)
    return _com_coordenador(db, [projeto])[0]


@router.patch("/projetos/{projeto_id}", response_model=ProjetoNaLista, dependencies=[PodeEscrever])
def atualizar_projeto(
    projeto_id: int,
    dados: AtualizacaoDeProjeto,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ProjetoNaLista:
    """`ativo` (RN01: desativar, nunca excluir) e, desde a spec 016, os dados
    da tela "Configuracoes do projeto" e a coordenacao. So muda o que vier."""
    enviados = dados.model_fields_set
    try:
        if dados.ativo is not None:
            servico.definir_ativo(db, autor_id=usuario.id, projeto_id=projeto_id, ativo=dados.ativo)
        campos = {
            c: getattr(dados, c) for c in ("nome", "tipo", "eixo_atuacao_id", "descricao") if c in enviados
        }
        if campos:
            servico.editar(db, autor_id=usuario.id, projeto_id=projeto_id, campos=campos)
        projeto = db.get(Projeto, projeto_id)
        if projeto is None:
            raise servico.ProjetoNaoEncontrado()
        if "coordenador_id" in enviados:
            servico.definir_coordenador(
                db, autor_id=usuario.id, projeto_id=projeto_id, usuario_id=dados.coordenador_id
            )
    except servico.ProjetoNaoEncontrado:
        raise _projeto_404() from None
    except (servico.DadoInvalido, servico.UsuarioNaoEncontrado) as erro:
        raise _dado_invalido(db, erro) from None
    db.commit()
    db.refresh(projeto)
    return _com_coordenador(db, [projeto])[0]


# ------------------------------------------------------------------ equipe (spec 016)
@router.get("/projetos/membros", response_model=list[MembroSaida])
def listar_membros(
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    projeto_id: Annotated[int | None, Query()] = None,
) -> list[MembroSaida]:
    """Equipe dos projetos que a pessoa ve: todos para admin e coordenacao,
    so os proprios para os demais. E daqui que a tela monta "Meus projetos" e
    a equipe do detalhe de projeto."""
    consulta = (
        select(ProjetoMembro, Usuario)
        .join(Usuario, Usuario.id == ProjetoMembro.usuario_id)
        .where(Usuario.ativo)
        .order_by(Usuario.nome, ProjetoMembro.projeto_id)
    )
    visiveis = escopo.projetos_visiveis(db, usuario)
    if visiveis is not None:
        consulta = consulta.where(ProjetoMembro.projeto_id.in_(visiveis or {-1}))
    if projeto_id is not None:
        consulta = consulta.where(ProjetoMembro.projeto_id == projeto_id)
    linhas = db.execute(consulta).all()
    ids = list({u.id for _, u in linhas})
    papeis: dict[int, list[str]] = {i: [] for i in ids}
    for uid, codigo in db.execute(
        select(usuario_papel.c.usuario_id, Papel.codigo)
        .join(Papel, Papel.id == usuario_papel.c.papel_id)
        .where(usuario_papel.c.usuario_id.in_(ids or [-1]))
    ).all():
        papeis[uid].append(codigo)
    return [
        MembroSaida(
            projeto_id=m.projeto_id, usuario_id=u.id, nome=u.nome, email=u.email,
            papeis=sorted(papeis.get(u.id, [])), papel_no_projeto=m.papel, nascimento=u.nascimento,
        )
        for m, u in linhas
    ]


@router.post("/projetos/{projeto_id}/membros", status_code=status.HTTP_204_NO_CONTENT)
def adicionar_membro(
    projeto_id: int, dados: MembroCriacao, usuario: PodeGerir, db: Annotated[Session, Depends(get_db)]
) -> None:
    try:
        servico.adicionar_membro(
            db, autor_id=usuario.id, projeto_id=projeto_id, usuario_id=dados.usuario_id, papel=dados.papel
        )
    except servico.ProjetoNaoEncontrado:
        raise _projeto_404() from None
    except servico.UsuarioNaoEncontrado:
        raise nao_encontrado("Usuario") from None
    except servico.DadoInvalido as erro:
        raise _dado_invalido(db, erro) from None
    db.commit()


@router.delete("/projetos/{projeto_id}/membros/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover_membro(
    projeto_id: int, usuario_id: int, usuario: PodeGerir, db: Annotated[Session, Depends(get_db)]
) -> None:
    """Sair do projeto apaga o vinculo, nunca a pessoa (RN01)."""
    servico.remover_membro(db, autor_id=usuario.id, projeto_id=projeto_id, usuario_id=usuario_id)
    db.commit()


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
