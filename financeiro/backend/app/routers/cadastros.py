"""Quem sou eu, opcoes da tela, projetos, contas financeiras e categorias."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import PodeAdministrar, PodeLancar, PodeVer, UsuarioLogado
from app.core.db import get_db
from app.core.erros import conflito, invalido, nao_encontrado
from app.models.dominio import (
    CONTAS_PADRAO,
    STATUS_CADASTRO,
    STATUS_CONCLUIDOS,
    STATUS_PENDENTES,
    STATUS_POR_TIPO,
    FonteRecurso,
    FormaPagamento,
    TipoCategoria,
    TipoLancamento,
)
from app.models.financeiro import Categoria, ContaFinanceira, Item, Lancamento
from app.schemas.auth import UsuarioAutenticado
from app.schemas.cadastros import (
    CategoriaCriacao,
    CategoriaEdicao,
    CategoriaSaida,
    ContaFinanceiraCriacao,
    ContaFinanceiraEdicao,
    ContaFinanceiraSaida,
    ContasPadraoPedido,
    Opcoes,
    PorTipo,
    ProjetoResumo,
    RemocaoCategoria,
)
from app.services import auditoria, projetos
from app.services.acesso_projeto import aplicar_escopo, exigir_projeto
from app.services.filtros import ler_projeto, valor_com_sinal

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]


# ------------------------------------------------------------------ eu
@router.get("/auth/eu", response_model=UsuarioAutenticado, tags=["auth"])
def eu(usuario: UsuarioLogado) -> UsuarioAutenticado:
    """Quem este servico acha que voce e, e o que voce pode fazer aqui.
    Responde mesmo sem acesso ao portal: a tela usa `permissoes.ver` para
    mostrar o estado "acesso restrito"."""
    return usuario


# ------------------------------------------------------------------ opcoes
@router.get("/opcoes", response_model=Opcoes, tags=["cadastros"])
def opcoes(_: PodeVer, db: Db) -> Opcoes:
    categorias = db.execute(
        select(Categoria.nome, Categoria.tipo).where(Categoria.ativa).order_by(Categoria.id)
    ).all()
    return Opcoes(
        status_por_tipo=PorTipo(**{t.value: [s.value for s in v] for t, v in STATUS_POR_TIPO.items()}),
        status_cadastro=PorTipo(**{t.value: [s.value for s in v] for t, v in STATUS_CADASTRO.items()}),
        status_concluidos=[s.value for s in STATUS_CONCLUIDOS],
        status_pendentes=[s.value for s in STATUS_PENDENTES],
        fontes_recurso=[f.value for f in FonteRecurso],
        formas_pagamento=[f.value for f in FormaPagamento],
        categorias=PorTipo(
            entrada=[n for n, t in categorias if t == TipoLancamento.ENTRADA],
            saida=[n for n, t in categorias if t == TipoLancamento.SAIDA],
        ),
    )


# ------------------------------------------------------------------ projetos
@router.get("/projetos", response_model=list[ProjetoResumo], tags=["projetos"])
def listar_projetos(
    usuario: PodeVer,
    db: Db,
    apenas_ativos: Annotated[bool, Query()] = True,
    busca: Annotated[str | None, Query(max_length=100)] = None,
) -> list[ProjetoResumo]:
    """Projetos de `pessoas.projeto` com os totais financeiros de cada um.
    Lista inteira, sem pagina: sao dezenas, e a tela usa em todo `<select>`."""
    return projetos.listar(
        db, usuario, apenas_ativos=apenas_ativos, busca=(busca or "").strip() or None
    )


@router.get("/projetos/{projeto_id}", response_model=ProjetoResumo, tags=["projetos"])
def obter_projeto(projeto_id: int, usuario: PodeVer, db: Db) -> ProjetoResumo:
    projeto = projetos.obter(db, projeto_id, usuario)
    if projeto is None:
        raise nao_encontrado("Projeto")
    return projeto


# ------------------------------------------------------------------ contas
def _saldos(db: Session, ids: list[int]) -> dict[int, object]:
    if not ids:
        return {}
    return dict(
        db.execute(
            select(Lancamento.conta_financeira_id, func.sum(valor_com_sinal()))
            .where(
                Lancamento.conta_financeira_id.in_(ids),
                Lancamento.excluido_em.is_(None),
                Lancamento.status.in_(STATUS_CONCLUIDOS),
            )
            .group_by(Lancamento.conta_financeira_id)
        ).all()
    )


def _conta_saida(db: Session, contas: list[ContaFinanceira]) -> list[ContaFinanceiraSaida]:
    saldos = _saldos(db, [c.id for c in contas])
    return [
        ContaFinanceiraSaida(id=c.id, projeto_id=c.projeto_id, nome=c.nome, ativa=c.ativa, saldo=saldos.get(c.id, 0))
        for c in contas
    ]


def _nome_repetido() -> Exception:
    return conflito("nome_repetido", "Ja existe uma conta com este nome neste projeto.")


@router.get("/contas-financeiras", response_model=list[ContaFinanceiraSaida], tags=["contas"])
def listar_contas(
    usuario: PodeVer,
    db: Db,
    projeto: Annotated[str | None, Query(description="id, 'geral' ou 'todos'")] = None,
    incluir_inativas: Annotated[bool, Query()] = False,
) -> list[ContaFinanceiraSaida]:
    filtro = ler_projeto(projeto)
    if filtro.geral:
        exigir_projeto(usuario, None)
    elif filtro.projeto_id is not None:
        exigir_projeto(usuario, filtro.projeto_id)
    consulta = select(ContaFinanceira)
    if filtro.geral:
        consulta = consulta.where(ContaFinanceira.projeto_id.is_(None))
    elif filtro.projeto_id is not None:
        consulta = consulta.where(ContaFinanceira.projeto_id == filtro.projeto_id)
    elif filtro.todos:
        consulta = aplicar_escopo(consulta, ContaFinanceira.projeto_id, usuario)
    if not incluir_inativas:
        consulta = consulta.where(ContaFinanceira.ativa)
    contas = list(db.scalars(consulta.order_by(ContaFinanceira.projeto_id.nulls_last(), ContaFinanceira.id)))
    return _conta_saida(db, contas)


@router.post(
    "/contas-financeiras",
    response_model=ContaFinanceiraSaida,
    status_code=status.HTTP_201_CREATED,
    tags=["contas"],
)
def criar_conta(dados: ContaFinanceiraCriacao, usuario: PodeLancar, db: Db) -> ContaFinanceiraSaida:
    exigir_projeto(usuario, dados.projeto_id, escrita=True)
    if dados.projeto_id is not None and not projetos.projeto_existe(db, dados.projeto_id):
        raise invalido([{"campo": "projetoId", "erro": "Projeto nao encontrado."}])
    conta = ContaFinanceira(projeto_id=dados.projeto_id, nome=dados.nome.strip())
    db.add(conta)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise _nome_repetido() from None
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="criar", entidade="conta_financeira",
        entidade_id=conta.id, depois=auditoria.foto_conta(conta),
    )
    db.commit()
    return _conta_saida(db, [conta])[0]


@router.post("/contas-financeiras/padrao", response_model=list[ContaFinanceiraSaida], tags=["contas"])
def criar_contas_padrao(dados: ContasPadraoPedido, usuario: PodeLancar, db: Db) -> list[ContaFinanceiraSaida]:
    """Conta corrente, poupanca e caixa de um projeto — o que a tela cria ao
    cadastrar projeto. Idempotente: so cria as que faltam."""
    exigir_projeto(usuario, dados.projeto_id, escrita=True)
    nome_projeto = projetos.nome_do_projeto(db, dados.projeto_id)
    if nome_projeto is None:
        raise invalido([{"campo": "projetoId", "erro": "Projeto nao encontrado."}])
    existentes = {
        n.lower()
        for n in db.scalars(select(ContaFinanceira.nome).where(ContaFinanceira.projeto_id == dados.projeto_id))
    }
    for tipo in CONTAS_PADRAO:
        nome = f"{tipo} — {nome_projeto}"[:120]
        if nome.lower() in existentes:
            continue
        conta = ContaFinanceira(projeto_id=dados.projeto_id, nome=nome)
        db.add(conta)
        db.flush()
        auditoria.registrar(
            db, usuario_id=usuario.id, acao="criar", entidade="conta_financeira",
            entidade_id=conta.id, depois=auditoria.foto_conta(conta),
        )
    db.commit()
    contas = list(
        db.scalars(
            select(ContaFinanceira)
            .where(ContaFinanceira.projeto_id == dados.projeto_id, ContaFinanceira.ativa)
            .order_by(ContaFinanceira.id)
        )
    )
    return _conta_saida(db, contas)


@router.patch("/contas-financeiras/{conta_id}", response_model=ContaFinanceiraSaida, tags=["contas"])
def editar_conta(
    conta_id: int, dados: ContaFinanceiraEdicao, usuario: PodeLancar, db: Db
) -> ContaFinanceiraSaida:
    """Renomear ou desativar. Nunca apaga: lancamento antigo continua
    apontando para a conta, e a conta desativada sai dos `<select>`."""
    conta = db.get(ContaFinanceira, conta_id)
    if conta is None:
        raise nao_encontrado("Conta financeira")
    exigir_projeto(usuario, conta.projeto_id, escrita=True)
    antes = auditoria.foto_conta(conta)
    if dados.nome is not None:
        conta.nome = dados.nome.strip()
    if dados.ativa is not None:
        conta.ativa = dados.ativa
    conta.atualizado_em = func.now()
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise _nome_repetido() from None
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="editar", entidade="conta_financeira",
        entidade_id=conta.id, antes=antes, depois=auditoria.foto_conta(conta),
    )
    db.commit()
    return _conta_saida(db, [conta])[0]


# ------------------------------------------------------------------ categorias
def _categoria_repetida() -> Exception:
    return conflito("nome_repetido", "Ja existe uma categoria com este nome.")


@router.get("/categorias", response_model=list[CategoriaSaida], tags=["categorias"])
def listar_categorias(
    _: PodeVer,
    db: Db,
    tipo: Annotated[TipoCategoria | None, Query()] = None,
    incluir_inativas: Annotated[bool, Query()] = False,
) -> list[Categoria]:
    consulta = select(Categoria)
    if tipo:
        consulta = consulta.where(Categoria.tipo == tipo)
    if not incluir_inativas:
        consulta = consulta.where(Categoria.ativa)
    return list(db.scalars(consulta.order_by(Categoria.tipo.desc(), Categoria.id)))


@router.post(
    "/categorias", response_model=CategoriaSaida, status_code=status.HTTP_201_CREATED, tags=["categorias"]
)
def criar_categoria(dados: CategoriaCriacao, usuario: PodeAdministrar, db: Db) -> Categoria:
    categoria = Categoria(nome=dados.nome.strip(), tipo=dados.tipo)
    db.add(categoria)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise _categoria_repetida() from None
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="criar", entidade="categoria",
        entidade_id=categoria.id, depois=auditoria.foto_categoria(categoria),
    )
    db.commit()
    return categoria


@router.patch("/categorias/{categoria_id}", response_model=CategoriaSaida, tags=["categorias"])
def editar_categoria(categoria_id: int, dados: CategoriaEdicao, usuario: PodeAdministrar, db: Db) -> Categoria:
    """Renomear muda o nome em todos os lancamentos de uma vez (eles apontam
    para a categoria, nao para o texto). O tipo nao muda: lancamento ja feito
    deixaria de bater com a categoria."""
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise nao_encontrado("Categoria")
    antes = auditoria.foto_categoria(categoria)
    if dados.nome is not None:
        categoria.nome = dados.nome.strip()
    if dados.ativa is not None:
        categoria.ativa = dados.ativa
    categoria.atualizado_em = func.now()
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise _categoria_repetida() from None
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="editar", entidade="categoria",
        entidade_id=categoria.id, antes=antes, depois=auditoria.foto_categoria(categoria),
    )
    db.commit()
    db.refresh(categoria)
    return categoria


@router.delete("/categorias/{categoria_id}", response_model=RemocaoCategoria, tags=["categorias"])
def remover_categoria(categoria_id: int, usuario: PodeAdministrar, db: Db) -> RemocaoCategoria:
    """Sem lancamento vinculado (nem excluido), apaga. Com vinculo, so
    inativa — o historico continua apontando para ela."""
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise nao_encontrado("Categoria")
    antes = auditoria.foto_categoria(categoria)
    em_uso = db.scalar(select(Lancamento.id).where(Lancamento.categoria_id == categoria_id).limit(1))
    if em_uso is None:
        em_uso = db.scalar(select(Item.id).where(Item.categoria_id == categoria_id).limit(1))
    saida_ = CategoriaSaida.model_validate(categoria)
    if em_uso is None:
        db.delete(categoria)
        resultado = "removida"
        depois = None
    else:
        categoria.ativa = False
        categoria.atualizado_em = func.now()
        resultado = "inativada"
        saida_ = saida_.model_copy(update={"ativa": False})
        depois = {**antes, "ativa": False}
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="remover" if em_uso is None else "inativar",
        entidade="categoria", entidade_id=categoria_id, antes=antes, depois=depois,
    )
    db.commit()
    return RemocaoCategoria(resultado=resultado, categoria=saida_)
