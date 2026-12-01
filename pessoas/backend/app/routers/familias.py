"""Rotas de familias, responsaveis e da ficha da crianca (spec 004).

| Recurso                | admin | coordenacao | educador           | psicologo |
|------------------------|-------|-------------|--------------------|-----------|
| Familia e responsaveis | CRUD* | CRUD*       | 403                | leitura   |
| Ficha da crianca       | sim   | sim         | seus projetos, sem familia | seus projetos |

`CRUD*` e "CRUD sem excluir": nao existe rota de exclusao, e a role de banco
nao tem `DELETE` nessas tabelas. O cadastro basico da crianca (listar, criar,
editar, desativar) e o da spec 016, em routers/criancas.py.

O educador ve a ficha das criancas dos projetos de que e membro (regra das
telas, `ver_criancas`), mas **sem familia e responsaveis**: contato e
endereco da familia sao da coordenacao (minimizacao, pergunta em aberto #1
da spec 004).
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeVerCriancas, UsuarioLogado, exige_papeis
from app.auth.permissoes import ve_tudo
from app.core.db import get_db
from app.core.security import EmailInvalido
from app.models.familia import Familia
from app.models.responsavel import Responsavel
from app.models.telas import Crianca
from app.schemas.auth import UsuarioAutenticado
from app.schemas.comum import Pagina
from app.schemas.familia import (
    AtualizacaoDeFamilia,
    AtualizacaoDeResponsavel,
    CriacaoDeFamilia,
    CriacaoDeResponsavel,
    CriancaDaFamilia,
    DetalheDeCrianca,
    DetalheDeFamilia,
    FamiliaNaLista,
    ResponsavelNaLista,
)
from app.schemas.paginacao import Paginacao, paginacao
from app.services import familias as servico
from app.services import matriculas
from app.services.escopo import projetos_visiveis, ve_projeto

router = APIRouter(tags=["familias"])

PodeLer = Depends(exige_papeis("admin", "coordenacao", "psicologo"))
PodeEscrever = Depends(exige_papeis("admin", "coordenacao"))

_NAO_ENCONTRADO = {
    servico.FamiliaNaoEncontrada: ("familia_nao_encontrada", "Familia nao encontrada."),
    servico.ResponsavelNaoEncontrado: ("responsavel_nao_encontrado", "Responsavel nao encontrado."),
}


def _erro(codigo_http: int, codigo: str, mensagem: str):
    return HTTPException(status_code=codigo_http, detail={"codigo": codigo, "mensagem": mensagem})


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    try:
        yield
    except tuple(_NAO_ENCONTRADO) as erro:
        codigo, mensagem = _NAO_ENCONTRADO[type(erro)]
        raise _erro(404, codigo, mensagem) from None
    except servico.ErroDeCadastro as erro:
        raise _erro(422, erro.codigo, str(erro)) from None
    except EmailInvalido:
        raise _erro(422, "email_invalido", "E-mail invalido.") from None


def _contendo(coluna, busca: str):
    """`busca` vira substring literal: `%` e `_` digitados nao sao curinga."""
    escapada = busca.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return coluna.ilike(f"%{escapada}%", escape="\\")


def _responsaveis(db: Session, familia_id: int, so_ativos: bool) -> list[ResponsavelNaLista]:
    consulta = select(Responsavel).where(Responsavel.familia_id == familia_id)
    if so_ativos:
        consulta = consulta.where(Responsavel.ativo.is_(True))
    linhas = db.scalars(consulta.order_by(Responsavel.ativo.desc(), Responsavel.nome, Responsavel.id)).all()
    return [ResponsavelNaLista.model_validate(r) for r in linhas]


def _detalhe_de_familia(
    db: Session, familia: Familia, visiveis: set[int] | None = None
) -> DetalheDeFamilia:
    """`visiveis` e o escopo de quem pergunta (`services/escopo.py`): `None`
    ve tudo. Quem so ve os proprios projetos recebe apenas as criancas da
    familia que estao neles — a mesma regra que `GET /criancas/{id}` aplica.

    PERGUNTA EM ABERTO (spec 004): um psicologo que acompanha uma crianca
    deveria enxergar os irmaos que estao em projetos de que ele nao e membro?
    Aqui fica a leitura restritiva, que e a do CONTEXTO_MDCA. Se a MDCA
    decidir que a familia e indivisivel, muda aqui num lugar so.
    """
    if visiveis is not None and not visiveis:
        criancas = []
    else:
        consulta = select(Crianca).where(Crianca.familia_id == familia.id)
        if visiveis is not None:
            consulta = consulta.where(Crianca.projeto_id.in_(visiveis))
        criancas = db.scalars(consulta.order_by(Crianca.nascimento, Crianca.id)).all()
    return DetalheDeFamilia(
        **FamiliaNaLista.model_validate(familia).model_dump(),
        responsaveis=_responsaveis(db, familia.id, so_ativos=False),
        criancas=[CriancaDaFamilia.model_validate(c) for c in criancas],
    )


def detalhe_de_crianca(
    db: Session,
    crianca: Crianca,
    com_familia: bool = True,
    visiveis: set[int] | None = None,
) -> DetalheDeCrianca:
    """Publica: a promocao da fila (routers/fila.py) devolve o mesmo detalhe.

    `visiveis` limita o historico de matricula ao escopo de quem pergunta:
    sem isso, esconder a familia de um educador nao adiantava, porque as
    matriculas entregavam nome de projeto e ano de ciclo de todo lugar.
    """
    familia = db.get(Familia, crianca.familia_id) if crianca.familia_id and com_familia else None
    return DetalheDeCrianca(
        id=crianca.id,
        nome=crianca.nome,
        nascimento=crianca.nascimento,
        responsavel=crianca.responsavel,
        projeto_id=crianca.projeto_id,
        familia_id=crianca.familia_id,
        ativo=crianca.ativo,
        desativada_em=crianca.desativada_em,
        motivo_desativacao=crianca.motivo_desativacao,
        familia=FamiliaNaLista.model_validate(familia) if familia else None,
        responsaveis=_responsaveis(db, familia.id, so_ativos=True) if familia else [],
        matriculas=matriculas.listar_com_contexto(
            db, crianca_id=crianca.id, projetos_visiveis=visiveis
        ),
    )


# ------------------------------------------------------------------ familias
@router.get("/familias", response_model=Pagina[FamiliaNaLista], dependencies=[PodeLer])
def listar_familias(
    usuario: Annotated[UsuarioAutenticado, PodeLer],
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    busca: Annotated[str | None, Query(max_length=200)] = None,
) -> Pagina[FamiliaNaLista]:
    visiveis = projetos_visiveis(db, usuario)
    if visiveis is not None and not visiveis:
        return Pagina(itens=[], total=0, pagina=pag.pagina, tamanho=pag.tamanho)
    consulta = select(Familia)
    if visiveis is not None:
        # Familia nao tem projeto; a visibilidade vem das criancas dela. Sem
        # este filtro, um psicologo sem projeto nenhum lia endereco de toda
        # familia e telefone de todo responsavel — dado que a mesma conta
        # recebe 404 em `GET /criancas/{id}`.
        consulta = consulta.where(
            select(Crianca.id)
            .where(Crianca.familia_id == Familia.id, Crianca.projeto_id.in_(visiveis))
            .exists()
        )
    if busca and busca.strip():
        consulta = consulta.where(_contendo(Familia.nome_referencia, busca.strip()))
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    itens = db.scalars(
        consulta.order_by(Familia.nome_referencia, Familia.id).limit(pag.tamanho).offset(pag.deslocamento)
    ).all()
    return Pagina(
        itens=[FamiliaNaLista.model_validate(f) for f in itens],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


@router.post(
    "/familias",
    response_model=FamiliaNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_familia(
    dados: CriacaoDeFamilia, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> FamiliaNaLista:
    familia = servico.criar_familia(
        db, autor_id=usuario.id, nome_referencia=dados.nome_referencia, endereco=dados.endereco
    )
    db.commit()
    db.refresh(familia)
    return FamiliaNaLista.model_validate(familia)


@router.get("/familias/{familia_id}", response_model=DetalheDeFamilia, dependencies=[PodeLer])
def obter_familia(
    familia_id: int,
    usuario: Annotated[UsuarioAutenticado, PodeLer],
    db: Annotated[Session, Depends(get_db)],
) -> DetalheDeFamilia:
    familia = db.get(Familia, familia_id)
    if familia is None:
        raise _erro(404, "familia_nao_encontrada", "Familia nao encontrada.")
    visiveis = projetos_visiveis(db, usuario)
    if visiveis is not None:
        # Familia de projeto que a pessoa nao ve responde 404, nao 403.
        tem = db.scalar(
            select(Crianca.id)
            .where(Crianca.familia_id == familia.id, Crianca.projeto_id.in_(visiveis))
            .limit(1)
        ) if visiveis else None
        if tem is None:
            raise _erro(404, "familia_nao_encontrada", "Familia nao encontrada.")
    return _detalhe_de_familia(db, familia, visiveis)


@router.patch("/familias/{familia_id}", response_model=FamiliaNaLista, dependencies=[PodeEscrever])
def atualizar_familia(
    familia_id: int,
    dados: AtualizacaoDeFamilia,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> FamiliaNaLista:
    with _traduzindo_erros():
        familia, _mudou = servico.atualizar_familia(
            db,
            autor_id=usuario.id,
            familia_id=familia_id,
            mudancas=dados.model_dump(include=dados.model_fields_set),
        )
    db.commit()
    db.refresh(familia)
    return FamiliaNaLista.model_validate(familia)


@router.post(
    "/familias/{familia_id}/responsaveis",
    response_model=ResponsavelNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_responsavel(
    familia_id: int,
    dados: CriacaoDeResponsavel,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ResponsavelNaLista:
    with _traduzindo_erros():
        responsavel = servico.criar_responsavel(
            db,
            autor_id=usuario.id,
            familia_id=familia_id,
            nome=dados.nome,
            parentesco=dados.parentesco,
            telefone=dados.telefone,
            email=dados.email,
        )
    db.commit()
    db.refresh(responsavel)
    return ResponsavelNaLista.model_validate(responsavel)


# -------------------------------------------------------------- responsaveis
@router.patch(
    "/responsaveis/{responsavel_id}", response_model=ResponsavelNaLista, dependencies=[PodeEscrever]
)
def atualizar_responsavel(
    responsavel_id: int,
    dados: AtualizacaoDeResponsavel,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ResponsavelNaLista:
    """Contato e dados; `ativo: false` com `desativadoEm` e
    `motivoDesativacao` desativa, `ativo: true` reativa."""
    with _traduzindo_erros():
        responsavel, _mudou = servico.atualizar_responsavel(
            db,
            autor_id=usuario.id,
            responsavel_id=responsavel_id,
            mudancas=dados.model_dump(include=dados.model_fields_set),
        )
    db.commit()
    db.refresh(responsavel)
    return ResponsavelNaLista.model_validate(responsavel)


# ---------------------------------------------------------- ficha da crianca
@router.get("/criancas/{crianca_id}", response_model=DetalheDeCrianca)
def obter_crianca(
    crianca_id: int, usuario: PodeVerCriancas, db: Annotated[Session, Depends(get_db)]
) -> DetalheDeCrianca:
    """US-13: crianca, familia, responsaveis ativos e matriculas. Fora do
    escopo do usuario e 404, nao 403 (dizer "existe, mas nao e seu" ja
    entrega dado)."""
    crianca = db.get(Crianca, crianca_id)
    if crianca is None or not ve_projeto(db, usuario, crianca.projeto_id):
        raise _erro(404, "crianca_nao_encontrada", "Crianca nao encontrada.")
    return detalhe_de_crianca(
        db, crianca, com_familia=_ve_familia(usuario), visiveis=projetos_visiveis(db, usuario)
    )


def _ve_familia(usuario: UsuarioAutenticado) -> bool:
    return ve_tudo(usuario.papeis) or "psicologo" in usuario.papeis
