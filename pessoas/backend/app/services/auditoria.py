"""Unico ponto de escrita em log_auditoria (RN09/RN14) — plano.md 001 secao 5.

Nenhum router ou service instancia LogAuditoria fora deste arquivo. E nada
aqui chama commit(): quem chama faz um commit so, cobrindo a escrita de
negocio e o registro de auditoria.

Vocabulario de `acao` em uso (texto livre por decisao do plano, secao 2.7):
criar, atualizar, conceder_papel, revogar_papel, revogar_acesso,
reativar_acesso. As acoes de projeto e ciclo vem com o PR #1/#12.
"""

from datetime import date, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models.log_auditoria import LogAuditoria

# Specs futuras IMPORTAM a constante, nunca reescrevem a string: erro de
# digitacao vira erro de import, nao vazamento silencioso (RN08).
ENTIDADE_ATENDIMENTO_CONTEUDO = "atendimento_conteudo"
# Ficha de Evolucao (spec 016): conteudo psicossocial, auditoria so do metadado.
ENTIDADE_FICHA_PSICOSSOCIAL = "ficha_psicossocial"
ENTIDADES_CONFIDENCIAIS = frozenset({ENTIDADE_ATENDIMENTO_CONTEUDO, ENTIDADE_FICHA_PSICOSSOCIAL})

# Fragmentos de nome de campo, nao nomes exatos: a revisao adversarial
# mostrou que uma rota futura de troca de senha passaria `senha` ou
# `nova_senha` num diff generico e gravaria a senha em claro numa tabela
# retida por 20 anos. Comparado em minusculas, sem espacos em volta.
CAMPOS_NUNCA_LOGADOS = ("senha", "password", "token", "segredo", "secret")


def _nunca_logado(chave: object) -> bool:
    if not isinstance(chave, str):
        return False
    limpa = chave.strip().lower()
    return any(fragmento in limpa for fragmento in CAMPOS_NUNCA_LOGADOS)


def _sem_campos_nunca_logados(valor: Any) -> Any:
    # Recursivo: um diff no formato {"antes": {...}, "depois": {...}}
    # esconderia senha_hash um nivel abaixo de um filtro so de topo.
    if isinstance(valor, dict):
        return {
            chave: _sem_campos_nunca_logados(item)
            for chave, item in valor.items()
            if not _nunca_logado(chave)
        }
    if isinstance(valor, list | tuple):
        return [_sem_campos_nunca_logados(item) for item in valor]
    return valor


def registrar(
    db: Session,
    usuario_id: int | None,
    acao: str,
    entidade: str,
    entidade_id: int,
    detalhes: dict[str, Any] | None = None,
) -> None:
    """`usuario_id=None` = acao de sistema, sem operador humano (hoje, so o
    bootstrap do primeiro admin). Usa a `db` recebida, nunca abre sessao
    propria."""
    entidade = entidade.strip().lower()
    if entidade in ENTIDADES_CONFIDENCIAIS:
        detalhes = None
    elif detalhes:
        detalhes = _sem_campos_nunca_logados(detalhes)

    db.add(
        LogAuditoria(
            usuario_id=usuario_id,
            acao=acao,
            entidade=entidade,
            entidade_id=entidade_id,
            detalhes_json=detalhes or None,
        )
    )


def _json(valor: Any) -> Any:
    if isinstance(valor, (date, datetime)):
        return valor.isoformat()
    return valor


def foto(objeto: Any, campos: tuple[str, ...]) -> dict[str, Any]:
    """Os campos de um registro, prontos para `antes`/`depois`."""
    return {campo: _json(getattr(objeto, campo)) for campo in campos}


def registrar_mudanca(
    db: Session,
    usuario_id: int | None,
    acao: str,
    entidade: str,
    entidade_id: int,
    *,
    antes: dict[str, Any] | None = None,
    depois: dict[str, Any] | None = None,
) -> None:
    """Mesmo formato da trilha do financeiro (`financeiro/backend/app/services/
    auditoria.py`): valores antigos e novos em `antes`/`depois`, so do que
    mudou. Sem mudanca nenhuma, nao registra. Mesmas protecoes de `registrar`:
    entidade confidencial (RN08) fica so com o metadado, e campo de senha nunca
    entra."""
    entidade = entidade.strip().lower()
    if antes is not None and depois is not None:
        mudou = {k for k in antes.keys() | depois.keys() if antes.get(k) != depois.get(k)}
        if not mudou:
            return
        antes = {k: antes.get(k) for k in mudou}
        depois = {k: depois.get(k) for k in mudou}
    if entidade in ENTIDADES_CONFIDENCIAIS:
        antes = depois = None
    else:
        antes = _sem_campos_nunca_logados(antes) if antes else None
        depois = _sem_campos_nunca_logados(depois) if depois else None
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
