"""Filtros de lancamento — os mesmos da tela (`filtrarLancamentosPorCampos`
em `features/financeiro/modelo.js`), com os mesmos nomes.

`projeto` aceita o id, `geral` (sem projeto) ou `todos`/ausente, como o
`<select>` da tela.
"""

from dataclasses import dataclass
from datetime import date
from typing import Annotated

from fastapi import Query
from sqlalchemy import Select, case, or_, select

from app.core.erros import invalido
from app.models.dominio import FonteRecurso, FormaPagamento, StatusLancamento, TipoLancamento
from app.models.financeiro import Categoria, ContaFinanceira, Lancamento
from app.models.compartilhado import projeto as projeto_pessoas

TODOS = {"", "todos", "todas"}


@dataclass(frozen=True)
class FiltroProjeto:
    """`None` em `projeto_id` com `geral=True` e o financeiro geral."""

    todos: bool = True
    geral: bool = False
    projeto_id: int | None = None
    # None significa sem restrição de projeto. Tupla vazia é escopo sem
    # projetos e uma tupla preenchida é o vínculo atual da coordenação.
    projetos_permitidos: tuple[int, ...] | None = None


def ler_projeto(valor: str | None) -> FiltroProjeto:
    if valor is None or valor.strip().lower() in TODOS:
        return FiltroProjeto()
    if valor.strip().lower() == "geral":
        return FiltroProjeto(todos=False, geral=True)
    try:
        return FiltroProjeto(todos=False, projeto_id=int(valor))
    except ValueError:
        raise invalido(
            [{"campo": "projeto", "erro": "Use o id do projeto, 'geral' ou 'todos'."}]
        ) from None


def aplicar_projeto(consulta: Select, filtro: FiltroProjeto) -> Select:
    if filtro.geral:
        return consulta.where(Lancamento.projeto_id.is_(None))
    if filtro.projeto_id is not None:
        return consulta.where(Lancamento.projeto_id == filtro.projeto_id)
    if filtro.projetos_permitidos is not None:
        return consulta.where(Lancamento.projeto_id.in_(filtro.projetos_permitidos))
    return consulta


def conferir_periodo(inicio: date | None, fim: date | None) -> None:
    if inicio and fim and inicio > fim:
        raise invalido([{"campo": "inicio", "erro": "O inicio deve ser anterior ao fim."}])


@dataclass(frozen=True)
class FiltrosLancamento:
    projeto: FiltroProjeto
    conta: int | None
    tipo: TipoLancamento | None
    status: StatusLancamento | None
    categoria: str | None
    fonte: FonteRecurso | None
    pagamento: FormaPagamento | None
    inicio: date | None
    fim: date | None
    busca: str | None

    def aplicar(self, consulta: Select) -> Select:
        """Espera uma consulta que ja faz JOIN com `Categoria` e
        `ContaFinanceira` (ver `services/lancamentos.base`)."""
        consulta = aplicar_projeto(consulta.where(Lancamento.excluido_em.is_(None)), self.projeto)
        if self.conta is not None:
            consulta = consulta.where(Lancamento.conta_financeira_id == self.conta)
        if self.tipo:
            consulta = consulta.where(Lancamento.tipo == self.tipo)
        if self.status:
            consulta = consulta.where(Lancamento.status == self.status)
        if self.categoria:
            consulta = consulta.where(Categoria.nome.ilike(escapar_like(self.categoria), escape="\\"))
        if self.fonte:
            consulta = consulta.where(
                Lancamento.tipo == TipoLancamento.ENTRADA,
                Lancamento.fonte_recurso == self.fonte,
            )
        if self.pagamento:
            consulta = consulta.where(Lancamento.forma_pagamento == self.pagamento)
        if self.inicio:
            consulta = consulta.where(Lancamento.data >= self.inicio)
        if self.fim:
            consulta = consulta.where(Lancamento.data <= self.fim)
        if self.busca:
            termo = f"%{escapar_like(self.busca)}%"
            projetos_com_nome = select(projeto_pessoas.c.id).where(
                projeto_pessoas.c.nome.ilike(termo, escape="\\")
            )
            consulta = consulta.where(
                or_(
                    Lancamento.descricao.ilike(termo, escape="\\"),
                    Lancamento.contato_nome.ilike(termo, escape="\\"),
                    Lancamento.status.ilike(termo, escape="\\"),
                    Categoria.nome.ilike(termo, escape="\\"),
                    ContaFinanceira.nome.ilike(termo, escape="\\"),
                    Lancamento.projeto_id.in_(projetos_com_nome),
                )
            )
        return consulta


def escapar_like(texto: str) -> str:
    """Escapa os curingas do LIKE: buscar "50%" acha "50%", nao tudo."""
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def filtros_lancamento(
    projeto: Annotated[str | None, Query(description="id, 'geral' ou 'todos'")] = None,
    conta: Annotated[int | None, Query()] = None,
    tipo: Annotated[str | None, Query(description="'entrada', 'saida' ou 'todos'")] = None,
    status: Annotated[str | None, Query()] = None,
    categoria: Annotated[str | None, Query(description="nome da categoria")] = None,
    fonte: Annotated[str | None, Query()] = None,
    pagamento: Annotated[str | None, Query()] = None,
    inicio: Annotated[date | None, Query()] = None,
    fim: Annotated[date | None, Query()] = None,
    busca: Annotated[str | None, Query(max_length=100)] = None,
) -> FiltrosLancamento:
    """Aceita 'todos'/'todas' em qualquer campo, como os `<select>` da tela
    mandam, e trata como ausente."""
    conferir_periodo(inicio, fim)
    erros: list[dict] = []

    def enum(campo: str, valor: str | None, tipo_enum):
        if valor is None or valor.strip().lower() in TODOS:
            return None
        try:
            return tipo_enum(valor)
        except ValueError:
            erros.append({"campo": campo, "erro": f"Valor desconhecido: {valor!r}."})
            return None

    filtros = FiltrosLancamento(
        projeto=ler_projeto(projeto),
        conta=conta,
        tipo=enum("tipo", tipo, TipoLancamento),
        status=enum("status", status, StatusLancamento),
        categoria=None if categoria is None or categoria.strip().lower() in TODOS else categoria.strip(),
        fonte=enum("fonte", fonte, FonteRecurso),
        pagamento=enum("pagamento", pagamento, FormaPagamento),
        inicio=inicio,
        fim=fim,
        busca=(busca or "").strip() or None,
    )
    if erros:
        raise invalido(erros)
    return filtros


def valor_com_sinal():
    """Saida negativa, entrada positiva — em SQL."""
    return case((Lancamento.tipo == TipoLancamento.ENTRADA, Lancamento.valor), else_=-Lancamento.valor)


def so_entradas():
    return case((Lancamento.tipo == TipoLancamento.ENTRADA, Lancamento.valor), else_=0)


def so_saidas():
    return case((Lancamento.tipo == TipoLancamento.SAIDA, Lancamento.valor), else_=0)

