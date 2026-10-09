"""Servico dos parametros institucionais (spec 001, US-01).

`organizacao` e uma linha so, criada pela migration 0001 (plano.md 001 secao
2.2): aqui so existe UPDATE, nunca INSERT — a `pessoas_app` nem tem `INSERT`
nessa tabela (migration 0004). Os eixos vivem em `organizacao_eixo`, uma das
tres tabelas em que a aplicacao pode apagar linha (migration 0002).

Nenhuma funcao daqui chama commit(); a auditoria cai na mesma transacao.
"""

from typing import Any

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.models.eixo_atuacao import EixoAtuacao
from app.models.organizacao import Organizacao
from app.models.organizacao_eixo import organizacao_eixo
from app.services.auditoria import registrar

CAMPOS_EDITAVEIS = ("nome", "capacidade_maxima_atendimento", "horario_funcionamento")


class ErroDeOrganizacao(Exception):
    codigo = "regra_violada"


class OrganizacaoAusente(ErroDeOrganizacao):
    """A migration 0001 cria a linha; se ela sumiu, o banco esta fora do
    estado esperado — nao e algo que a rota deva "consertar" criando outra."""

    codigo = "organizacao_ausente"


class EixoInexistente(ErroDeOrganizacao):
    codigo = "eixo_inexistente"


def obter(db: Session) -> Organizacao:
    organizacao = db.scalar(select(Organizacao).limit(1))
    if organizacao is None:
        raise OrganizacaoAusente("Os dados da organizacao nao foram inicializados.")
    return organizacao


def eixos_de(db: Session, organizacao_id: int) -> list[EixoAtuacao]:
    return list(
        db.scalars(
            select(EixoAtuacao)
            .join(organizacao_eixo, organizacao_eixo.c.eixo_atuacao_id == EixoAtuacao.id)
            .where(organizacao_eixo.c.organizacao_id == organizacao_id)
            .order_by(EixoAtuacao.nome)
        ).all()
    )


def atualizar(
    db: Session,
    *,
    autor_id: int | None,
    mudancas: dict[str, Any],
    eixo_ids: list[int] | None = None,
) -> tuple[Organizacao, bool]:
    """Edita os campos enviados e, se `eixo_ids` vier, substitui o conjunto de
    eixos. Uma auditoria so, com `antes`/`depois` de tudo o que mudou."""
    desconhecidos = set(mudancas) - set(CAMPOS_EDITAVEIS)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")

    # FOR UPDATE: duas edicoes simultaneas da tela de configuracoes se
    # enfileiram, e cada auditoria descreve o "antes" que de fato existia.
    organizacao = db.execute(
        select(Organizacao).limit(1).with_for_update().execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if organizacao is None:
        raise OrganizacaoAusente("Os dados da organizacao nao foram inicializados.")

    diff: dict[str, Any] = {
        campo: {"antes": getattr(organizacao, campo), "depois": valor}
        for campo, valor in mudancas.items()
        if getattr(organizacao, campo) != valor
    }

    if eixo_ids is not None:
        pedidos = set(eixo_ids)
        existentes = set(
            db.scalars(select(EixoAtuacao.id).where(EixoAtuacao.id.in_(pedidos))).all()
        )
        if existentes != pedidos:
            raise EixoInexistente("Eixo de atuacao inexistente.")

        atuais = {e.id: e.codigo for e in eixos_de(db, organizacao.id)}
        if set(atuais) != pedidos:
            novos = dict(
                db.execute(
                    select(EixoAtuacao.id, EixoAtuacao.codigo).where(
                        EixoAtuacao.id.in_(pedidos)
                    )
                ).all()
            )
            db.execute(
                delete(organizacao_eixo).where(
                    organizacao_eixo.c.organizacao_id == organizacao.id
                )
            )
            if pedidos:
                db.execute(
                    insert(organizacao_eixo),
                    [
                        {"organizacao_id": organizacao.id, "eixo_atuacao_id": i}
                        for i in sorted(pedidos)
                    ],
                )
            # Codigos, nao ids: e o que alguem lendo a auditoria entende.
            diff["eixos"] = {
                "antes": sorted(atuais.values()),
                "depois": sorted(novos.values()),
            }

    if not diff:
        return organizacao, False

    for campo, valor in mudancas.items():
        setattr(organizacao, campo, valor)
    db.flush()
    registrar(db, autor_id, "atualizar", "organizacao", organizacao.id, diff)
    return organizacao, True
