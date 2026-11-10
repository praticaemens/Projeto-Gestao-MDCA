"""Projetos (leitura de pessoas), contas financeiras, categorias, opcoes e
acessos."""

from datetime import datetime
from typing import Literal

from pydantic import Field

from app.models.dominio import PapelFinanceiro, TipoLancamento
from app.schemas.comum import Dinheiro, ModeloDaApi


# ------------------------------------------------------------------ projetos
class ProjetoResumo(ModeloDaApi):
    """Projeto da superficie do contrato (`id`, `nome`, `tipo`, `ativo`) mais
    os totais deste modulo — o que `ProjetosScreen` e `ProjetoDetalhe` mostram.

    `entradas`/`saidas`/`saldo` somam todos os lancamentos nao excluidos,
    realizados ou previstos (como a tela faz); `saldo_realizado` so os
    concluidos (Pago/Recebido)."""

    id: int
    nome: str
    tipo: str
    ativo: bool
    lancamentos: int = 0
    entradas: Dinheiro = 0
    saidas: Dinheiro = 0
    saldo: Dinheiro = 0
    saldo_realizado: Dinheiro = 0


# ------------------------------------------------------------------ contas
class ContaFinanceiraSaida(ModeloDaApi):
    id: int
    projeto_id: int | None
    nome: str
    ativa: bool
    # Soma dos lancamentos concluidos na conta.
    saldo: Dinheiro = 0


class ContaFinanceiraCriacao(ModeloDaApi):
    projeto_id: int | None = None
    nome: str = Field(min_length=1, max_length=120)


class ContaFinanceiraEdicao(ModeloDaApi):
    nome: str | None = Field(default=None, min_length=1, max_length=120)
    ativa: bool | None = None


class ContasPadraoPedido(ModeloDaApi):
    projeto_id: int


# ------------------------------------------------------------------ categorias
class CategoriaSaida(ModeloDaApi):
    id: int
    nome: str
    tipo: TipoLancamento
    ativa: bool


class CategoriaCriacao(ModeloDaApi):
    nome: str = Field(min_length=1, max_length=80)
    tipo: TipoLancamento


class CategoriaEdicao(ModeloDaApi):
    nome: str | None = Field(default=None, min_length=1, max_length=80)
    ativa: bool | None = None


class RemocaoCategoria(ModeloDaApi):
    """`removida` quando nao havia lancamento; `inativada` quando havia."""

    resultado: Literal["removida", "inativada"]
    categoria: CategoriaSaida


# ------------------------------------------------------------------ opcoes
class PorTipo(ModeloDaApi):
    entrada: list[str]
    saida: list[str]


class Opcoes(ModeloDaApi):
    """Tudo que a tela hoje fixa em `src/demo/financeiro.js`, vindo do
    servidor: o vocabulario fechado e as categorias ativas."""

    status_por_tipo: PorTipo
    status_cadastro: PorTipo
    status_concluidos: list[str]
    status_pendentes: list[str]
    fontes_recurso: list[str]
    formas_pagamento: list[str]
    categorias: PorTipo


# ------------------------------------------------------------------ acessos
class AcessoSaida(ModeloDaApi):
    """Quem tem papel do financeiro (`tesouraria`/`diretoria`). O `admin`
    geral nao aparece aqui: ele vem do modulo pessoas."""

    usuario_id: int
    nome: str
    email: str
    ativo: bool
    papeis: list[PapelFinanceiro]
    concedido_em: datetime


class AcessoPedido(ModeloDaApi):
    """Os papeis do financeiro que a pessoa passa a ter — substitui os atuais."""

    papeis: list[PapelFinanceiro] = Field(min_length=1, max_length=2)


# ------------------------------------------------------------------ auditoria
class RegistroAuditoria(ModeloDaApi):
    id: int
    ocorrido_em: datetime
    usuario_id: int | None
    usuario_nome: str | None
    acao: str
    entidade: str
    entidade_id: int
    antes: dict | None
    depois: dict | None
