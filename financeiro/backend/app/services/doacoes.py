"""Consultas de doações com filtros, totais e escopo aplicados no SQL."""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models.dominio import FormaPagamento, TipoLancamento
from app.models.financeiro import Categoria, Lancamento
from app.schemas.auth import UsuarioAutenticado
from app.schemas.doacao import DoacaoSaida, PaginaDoacoes, TotaisDoacoes
from app.services.acesso_projeto import aplicar_escopo
from app.services.filtros import FiltroProjeto, ler_projeto


@dataclass(frozen=True)
class FiltroDoacoes:
    projeto: FiltroProjeto
    inicio: date | None = None
    fim: date | None = None
    doador: str | None = None
    valor_minimo: Decimal | None = None
    valor_maximo: Decimal | None = None
    pagamento: FormaPagamento | None = None


def base(filtros: FiltroDoacoes, usuario: UsuarioAutenticado) -> Select:
    """A mesma seleção alimenta a página, os agregados e o CSV."""
    consulta = (
        select(Lancamento)
        .join(Categoria, Categoria.id == Lancamento.categoria_id)
        .where(
            Lancamento.tipo == TipoLancamento.ENTRADA,
            Lancamento.fonte_recurso == "Doações",
            Lancamento.excluido_em.is_(None),
        )
    )
    consulta = aplicar_escopo(consulta, Lancamento.projeto_id, usuario)
    consulta = _aplicar_filtros(consulta, filtros)
    return consulta


def _aplicar_filtros(consulta: Select, filtros: FiltroDoacoes) -> Select:
    projeto = filtros.projeto
    # `projeto` já chega escopado pela rota. Mantemos todos os predicados no
    # mesmo statement antes de agregação e paginação.
    if projeto.geral:
        consulta = consulta.where(Lancamento.projeto_id.is_(None))
    elif projeto.projeto_id is not None:
        consulta = consulta.where(Lancamento.projeto_id == projeto.projeto_id)
    elif projeto.projetos_permitidos is not None:
        consulta = consulta.where(Lancamento.projeto_id.in_(projeto.projetos_permitidos))
    if filtros.inicio:
        consulta = consulta.where(Lancamento.data >= filtros.inicio)
    if filtros.fim:
        consulta = consulta.where(Lancamento.data <= filtros.fim)
    if filtros.doador:
        consulta = consulta.where(Lancamento.tipo_doador == filtros.doador)
    if filtros.valor_minimo is not None:
        consulta = consulta.where(Lancamento.valor >= filtros.valor_minimo)
    if filtros.valor_maximo is not None:
        consulta = consulta.where(Lancamento.valor <= filtros.valor_maximo)
    if filtros.pagamento:
        consulta = consulta.where(Lancamento.forma_pagamento == filtros.pagamento)
    return consulta


def listar(
    db: Session,
    usuario: UsuarioAutenticado,
    filtros: FiltroDoacoes,
    *,
    pagina: int,
    tamanho: int,
) -> PaginaDoacoes:
    consulta = base(filtros, usuario)
    agregados = consulta.with_only_columns(
        func.count(Lancamento.id), func.coalesce(func.sum(Lancamento.valor), 0)
    ).order_by(None)
    quantidade, total_valor = db.execute(agregados).one()
    registros = db.scalars(
        consulta.order_by(Lancamento.data.desc(), Lancamento.id.desc())
        .limit(tamanho)
        .offset((pagina - 1) * tamanho)
    ).unique()
    pode_identificar = "admin" in usuario.papeis or "tesouraria" in usuario.papeis
    itens = []
    for lanc in registros:
        tipo = lanc.tipo_doador or "nao_informado"
        identificavel = pode_identificar and tipo != "anonimo" and not lanc.doador_anonimo
        itens.append(
            DoacaoSaida(
                id=lanc.id,
                data=lanc.data,
                valor=lanc.valor,
                descricao="Doação anônima" if tipo == "anonimo" or lanc.doador_anonimo else lanc.descricao,
                categoria=lanc.categoria.nome,
                projeto_id=lanc.projeto_id,
                pagamento=lanc.forma_pagamento,
                tipo_doador=tipo,
                nome_doador=lanc.contato_nome if identificavel else None,
                documento_doador=lanc.contato_documento if identificavel else None,
            )
        )
    return PaginaDoacoes(
        itens=itens,
        total=quantidade,
        pagina=pagina,
        tamanho=tamanho,
        totais=TotaisDoacoes(valor_total=Decimal(total_valor or 0), quantidade=quantidade),
    )


def selecionar_csv(db: Session, usuario: UsuarioAutenticado, filtros: FiltroDoacoes):
    return db.scalars(base(filtros, usuario).order_by(Lancamento.data.desc(), Lancamento.id.desc())).unique()


def filtros_doacoes(
    *, projeto: str | None, inicio: date | None, fim: date | None,
    doador: str | None, valor_minimo: Decimal | None, valor_maximo: Decimal | None,
    pagamento: FormaPagamento | None,
) -> FiltroDoacoes:
    if inicio and fim and inicio > fim:
        from app.core.erros import invalido
        raise invalido([{"campo": "inicio", "erro": "O início deve ser anterior ao fim."}])
    if valor_minimo is not None and valor_maximo is not None and valor_minimo > valor_maximo:
        from app.core.erros import invalido
        raise invalido([{"campo": "valorMinimo", "erro": "O valor mínimo deve ser menor ou igual ao máximo."}])
    tipos = {"pessoa", "instituicao", "anonimo", "nao_informado"}
    if doador and doador not in tipos:
        from app.core.erros import invalido
        raise invalido([{"campo": "doador", "erro": "Use pessoa, instituicao, anonimo ou nao_informado."}])
    return FiltroDoacoes(
        projeto=ler_projeto(projeto), inicio=inicio, fim=fim, doador=doador,
        valor_minimo=valor_minimo, valor_maximo=valor_maximo, pagamento=pagamento,
    )
