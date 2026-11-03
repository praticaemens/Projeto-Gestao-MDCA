"""Trilha de auditoria: quem, quando, o que mudou (valores antigos e novos).

Grava na MESMA transacao da alteracao — se a alteracao for desfeita, o
registro tambem e; se o registro falhar, a alteracao nao acontece.
"""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.financeiro import Categoria, ContaFinanceira, Lancamento, LogAuditoria


def _json(v):
    if isinstance(v, Decimal):
        # Duas casas sempre: o valor recem-enviado (99.9) e o lido do banco
        # (99.90) nao podem parecer uma alteracao.
        return f"{v:.2f}"
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    return v


def foto_lancamento(lanc: Lancamento) -> dict:
    campos = (
        "tipo", "valor", "data", "vencimento", "descricao", "categoria_id", "status",
        "projeto_id", "conta_financeira_id", "fonte_recurso", "forma_pagamento",
        "contato", "observacoes", "excluido_em",
    )
    foto = {c: _json(getattr(lanc, c)) for c in campos}
    foto["comprovante"] = lanc.comprovante.nome if lanc.comprovante else None
    return foto


def foto_conta(c: ContaFinanceira) -> dict:
    return {"projeto_id": c.projeto_id, "nome": c.nome, "ativa": c.ativa}


def foto_categoria(c: Categoria) -> dict:
    return {"nome": c.nome, "tipo": c.tipo, "ativa": c.ativa}


def registrar(
    db: Session,
    *,
    usuario_id: int,
    acao: str,
    entidade: str,
    entidade_id: int,
    antes: dict | None = None,
    depois: dict | None = None,
) -> None:
    if antes is not None and depois is not None:
        # Guarda so o que mudou: o registro fica legivel e menor.
        mudou = {k for k in antes.keys() | depois.keys() if antes.get(k) != depois.get(k)}
        if not mudou:
            return
        antes = {k: antes.get(k) for k in mudou}
        depois = {k: depois.get(k) for k in mudou}
    db.add(
        LogAuditoria(
            usuario_id=usuario_id,
            acao=acao,
            entidade=entidade,
            entidade_id=entidade_id,
            antes=antes,
            depois=depois,
        )
    )
