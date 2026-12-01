"""Projetos: leitura de `pessoas.projeto` (contrato) somada aos totais
deste modulo. Nunca escreve em `pessoas`."""

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.dominio import STATUS_CONCLUIDOS
from app.models.financeiro import Lancamento
from app.models.compartilhado import projeto
from app.schemas.auth import UsuarioAutenticado
from app.schemas.cadastros import ProjetoResumo
from app.services.acesso_projeto import aplicar_escopo
from app.services.filtros import escapar_like, so_entradas, so_saidas, valor_com_sinal


def projeto_existe(db: Session, projeto_id: int) -> bool:
    return db.scalar(select(projeto.c.id).where(projeto.c.id == projeto_id)) is not None


def nome_do_projeto(db: Session, projeto_id: int) -> str | None:
    return db.scalar(select(projeto.c.nome).where(projeto.c.id == projeto_id))


def _totais(db: Session, ids: list[int] | None = None) -> dict[int, dict]:
    consulta = (
        select(
            Lancamento.projeto_id,
            func.count(),
            func.coalesce(func.sum(so_entradas()), 0),
            func.coalesce(func.sum(so_saidas()), 0),
            func.coalesce(
                func.sum(valor_com_sinal()).filter(Lancamento.status.in_(STATUS_CONCLUIDOS)), 0
            ),
        )
        .where(Lancamento.excluido_em.is_(None), Lancamento.projeto_id.is_not(None))
        .group_by(Lancamento.projeto_id)
    )
    if ids is not None:
        consulta = consulta.where(Lancamento.projeto_id.in_(ids))
    return {
        pid: {
            "lancamentos": n,
            "entradas": Decimal(e),
            "saidas": Decimal(s),
            "saldo": Decimal(e) - Decimal(s),
            "saldo_realizado": Decimal(r),
        }
        for pid, n, e, s, r in db.execute(consulta).all()
    }


def listar(db: Session, usuario: UsuarioAutenticado, *, apenas_ativos: bool, busca: str | None) -> list[ProjetoResumo]:
    consulta = select(projeto.c.id, projeto.c.nome, projeto.c.tipo, projeto.c.ativo)
    consulta = aplicar_escopo(consulta, projeto.c.id, usuario)
    if apenas_ativos:
        consulta = consulta.where(projeto.c.ativo)
    if busca:
        consulta = consulta.where(projeto.c.nome.ilike(f"%{escapar_like(busca)}%", escape="\\"))
    linhas = db.execute(consulta.order_by(projeto.c.nome, projeto.c.id)).all()
    totais = _totais(db, [linha.id for linha in linhas])
    return [ProjetoResumo(**linha._mapping, **totais.get(linha.id, {})) for linha in linhas]


def obter(db: Session, projeto_id: int, usuario: UsuarioAutenticado) -> ProjetoResumo | None:
    from app.services.acesso_projeto import exigir_projeto

    exigir_projeto(usuario, projeto_id)
    linha = db.execute(
        select(projeto.c.id, projeto.c.nome, projeto.c.tipo, projeto.c.ativo).where(
            projeto.c.id == projeto_id
        )
    ).first()
    if linha is None:
        return None
    return ProjetoResumo(**linha._mapping, **_totais(db, [projeto_id]).get(projeto_id, {}))
