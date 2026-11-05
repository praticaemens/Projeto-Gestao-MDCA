"""Rotas de familias, responsaveis e criancas (spec 004).

Permissoes, da tabela de `specs/004-cadastro-crianca-familia/spec.md`:

| Recurso                | admin | coordenacao | educador | psicologo |
|------------------------|-------|-------------|----------|-----------|
| Familia e responsaveis | CRUD* | CRUD*       | 403      | leitura   |
| Crianca                | CRUD* | CRUD*       | 403      | leitura   |

`CRUD*` e "CRUD sem excluir", literal: nao existe rota de exclusao, e a role
de banco nao tem `DELETE` nessas tabelas.

O `educador` fica de fora ate existir o vinculo educador <-> ciclo: a US-02
diz que ele ve SO as criancas dos seus ciclos, e sem o vinculo "leitura"
seria leitura de todas. E a opcao mais restritiva, provisoria (pergunta em
aberto #1 da spec).
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.core.security import EmailInvalido
from app.models.crianca import Crianca
from app.models.familia import Familia
from app.models.responsavel import Responsavel
from app.schemas.comum import Pagina
from app.schemas.crianca import (
    AtualizacaoDeCrianca,
    AtualizacaoDeFamilia,
    AtualizacaoDeResponsavel,
    CriacaoDeCrianca,
    CriacaoDeFamilia,
    CriacaoDeResponsavel,
    CriancaNaLista,
    DetalheDeCrianca,
    DetalheDeFamilia,
    FamiliaNaLista,
    ResponsavelNaLista,
)
from app.schemas.paginacao import Paginacao, paginacao
from app.services import criancas as servico
from app.services import matriculas

router = APIRouter(tags=["criancas"])

PodeLer = Depends(exige_papeis("admin", "coordenacao", "psicologo"))
PodeEscrever = Depends(exige_papeis("admin", "coordenacao"))

_NAO_ENCONTRADO = {
    servico.FamiliaNaoEncontrada: ("familia_nao_encontrada", "Familia nao encontrada."),
    servico.ResponsavelNaoEncontrado: (
        "responsavel_nao_encontrado",
        "Responsavel nao encontrado.",
    ),
    servico.CriancaNaoEncontrada: ("crianca_nao_encontrada", "Crianca nao encontrada."),
}


def _erro(codigo_http: int, codigo: str, mensagem: str, detalhes: list | None = None):
    detail = {"codigo": codigo, "mensagem": mensagem}
    if detalhes:
        detail["detalhes"] = detalhes
    return HTTPException(status_code=codigo_http, detail=detail)


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    """Erro de regra do servico -> envelope do contrato. "Nao encontrado" e
    404; possivel duplicidade e 409 (o pedido conflita com um cadastro que
    existe, e reenviar confirmando resolve); o resto e 422."""
    try:
        yield
    except tuple(_NAO_ENCONTRADO) as erro:
        codigo, mensagem = _NAO_ENCONTRADO[type(erro)]
        raise _erro(404, codigo, mensagem) from None
    except servico.PossivelDuplicidade as erro:
        raise _erro(
            409, erro.codigo, str(erro), [{"criancaId": ident} for ident in erro.ids]
        ) from None
    except servico.ErroDeCadastro as erro:
        raise _erro(422, erro.codigo, str(erro)) from None
    except matriculas.ErroDeMatricula as erro:
        # Desativar a crianca encerra as matriculas ativas (spec 005).
        raise _erro(422, erro.codigo, str(erro)) from None
    except EmailInvalido:
        raise _erro(422, "email_invalido", "E-mail invalido.") from None


def _contendo(coluna, busca: str):
    """`busca` vira substring literal: `%` e `_` digitados nao sao curinga."""
    escapada = busca.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return coluna.ilike(f"%{escapada}%", escape="\\")


def _pagina(db: Session, consulta, ordem, pag: Paginacao, esquema) -> Pagina:
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    itens = db.scalars(
        # `id` no fim: ordem estavel entre paginas para nomes repetidos.
        consulta.order_by(*ordem).limit(pag.tamanho).offset(pag.deslocamento)
    ).all()
    return Pagina(
        itens=[esquema.model_validate(i) for i in itens],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


def _responsaveis(db: Session, familia_id: int, so_ativos: bool) -> list[ResponsavelNaLista]:
    consulta = select(Responsavel).where(Responsavel.familia_id == familia_id)
    if so_ativos:
        consulta = consulta.where(Responsavel.ativo.is_(True))
    linhas = db.scalars(
        consulta.order_by(Responsavel.ativo.desc(), Responsavel.nome, Responsavel.id)
    ).all()
    return [ResponsavelNaLista.model_validate(r) for r in linhas]


def _detalhe_de_familia(db: Session, familia: Familia) -> DetalheDeFamilia:
    criancas = db.scalars(
        select(Crianca)
        .where(Crianca.familia_id == familia.id)
        .order_by(Crianca.data_nascimento, Crianca.id)
    ).all()
    return DetalheDeFamilia(
        **FamiliaNaLista.model_validate(familia).model_dump(),
        responsaveis=_responsaveis(db, familia.id, so_ativos=False),
        criancas=[CriancaNaLista.model_validate(c) for c in criancas],
    )


def detalhe_de_crianca(db: Session, crianca: Crianca) -> DetalheDeCrianca:
    """Publica: a promocao da fila (routers/fila.py) devolve o mesmo detalhe."""
    familia = db.get(Familia, crianca.familia_id)
    assert familia is not None  # FK NOT NULL
    return DetalheDeCrianca(
        **CriancaNaLista.model_validate(crianca).model_dump(),
        familia=FamiliaNaLista.model_validate(familia),
        responsaveis=_responsaveis(db, familia.id, so_ativos=True),
        matriculas=matriculas.listar_com_contexto(db, crianca_id=crianca.id),
    )


# ------------------------------------------------------------------ familias
@router.get("/familias", response_model=Pagina[FamiliaNaLista], dependencies=[PodeLer])
def listar_familias(
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    busca: Annotated[str | None, Query(max_length=200)] = None,
) -> Pagina[FamiliaNaLista]:
    consulta = select(Familia)
    if busca and busca.strip():
        consulta = consulta.where(_contendo(Familia.nome_referencia, busca.strip()))
    return _pagina(db, consulta, (Familia.nome_referencia, Familia.id), pag, FamiliaNaLista)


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
def obter_familia(familia_id: int, db: Annotated[Session, Depends(get_db)]) -> DetalheDeFamilia:
    familia = db.get(Familia, familia_id)
    if familia is None:
        raise _erro(404, "familia_nao_encontrada", "Familia nao encontrada.")
    return _detalhe_de_familia(db, familia)


@router.patch(
    "/familias/{familia_id}", response_model=FamiliaNaLista, dependencies=[PodeEscrever]
)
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
    "/responsaveis/{responsavel_id}",
    response_model=ResponsavelNaLista,
    dependencies=[PodeEscrever],
)
def atualizar_responsavel(
    responsavel_id: int,
    dados: AtualizacaoDeResponsavel,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> ResponsavelNaLista:
    """Edita contato e dados; `ativo: false` com `desativadoEm` e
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


# ------------------------------------------------------------------ criancas
@router.get("/criancas", response_model=Pagina[CriancaNaLista], dependencies=[PodeLer])
def listar_criancas(
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    ativo: Annotated[bool | None, Query(description="Filtra por situacao")] = None,
    busca: Annotated[str | None, Query(max_length=200)] = None,
    familia_id: Annotated[int | None, Query()] = None,
) -> Pagina[CriancaNaLista]:
    """`?ativo=true` e a listagem de ativos da US-15: desativada some dela."""
    consulta = select(Crianca)
    if ativo is not None:
        consulta = consulta.where(Crianca.ativo.is_(ativo))
    if familia_id is not None:
        consulta = consulta.where(Crianca.familia_id == familia_id)
    if busca and busca.strip():
        consulta = consulta.where(_contendo(Crianca.nome, busca.strip()))
    return _pagina(db, consulta, (Crianca.nome, Crianca.id), pag, CriancaNaLista)


@router.post(
    "/criancas",
    response_model=DetalheDeCrianca,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_crianca(
    dados: CriacaoDeCrianca, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> DetalheDeCrianca:
    """US-13. 409 `possivel_duplicidade`, com os ids parecidos em `detalhes`,
    quando ha cadastro com o mesmo nome e data de nascimento; reenviar com
    `confirmarDuplicidade: true` grava."""
    with _traduzindo_erros():
        crianca = servico.criar_crianca(
            db,
            autor_id=usuario.id,
            familia_id=dados.familia_id,
            nome=dados.nome,
            data_nascimento=dados.data_nascimento,
            confirmar_duplicidade=dados.confirmar_duplicidade,
        )
    db.commit()
    db.refresh(crianca)
    return detalhe_de_crianca(db, crianca)


@router.get("/criancas/{crianca_id}", response_model=DetalheDeCrianca, dependencies=[PodeLer])
def obter_crianca(crianca_id: int, db: Annotated[Session, Depends(get_db)]) -> DetalheDeCrianca:
    crianca = db.get(Crianca, crianca_id)
    if crianca is None:
        raise _erro(404, "crianca_nao_encontrada", "Crianca nao encontrada.")
    return detalhe_de_crianca(db, crianca)


@router.patch(
    "/criancas/{crianca_id}", response_model=DetalheDeCrianca, dependencies=[PodeEscrever]
)
def atualizar_crianca(
    crianca_id: int,
    dados: AtualizacaoDeCrianca,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> DetalheDeCrianca:
    """Edita dados; `ativo: false` com `desativadoEm` e `motivoDesativacao`
    desativa (US-15); `ativo: true` reativa e mantem a auditoria anterior."""
    mudancas = dados.model_dump(include=dados.model_fields_set - {"confirmar_duplicidade"})
    with _traduzindo_erros():
        crianca, _mudou = servico.atualizar_crianca(
            db,
            autor_id=usuario.id,
            crianca_id=crianca_id,
            mudancas=mudancas,
            confirmar_duplicidade=dados.confirmar_duplicidade,
        )
    db.commit()
    db.refresh(crianca)
    return detalhe_de_crianca(db, crianca)
