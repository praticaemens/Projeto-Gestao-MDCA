"""Servico da fila de espera (spec 003).

A fila e separada do cadastro (RN02): o candidato so vira `crianca` na
promocao explicita, e e a promocao que passa pelas regras da spec 004
(duplicidade, auditoria da crianca). Candidato nunca e excluido — quem
desiste e encerrado com data e motivo.

Mesmo desenho dos outros servicos: auditoria na mesma transacao, nenhum
commit aqui, linha travada antes de ler o "antes".
"""

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.telas import Crianca
from app.models.fila_espera import FilaEspera
from app.models.projeto import Projeto
from app.services import familias
from app.services.auditoria import registrar

CAMPOS_EDITAVEIS = (
    "nome",
    "contato_responsavel",
    "projeto_interesse_id",
    "entrou_em",
    "aprovacao_externa",
    "aprovacao_externa_em",
    "aprovacao_externa_obs",
)


class ErroDaFila(Exception):
    codigo = "regra_violada"


class CandidatoNaoEncontrado(ErroDaFila):
    codigo = "candidato_nao_encontrado"


class ProjetoInexistente(ErroDaFila):
    codigo = "projeto_inexistente"


class SituacaoInvalida(ErroDaFila):
    """O candidato nao esta no estado que a operacao exige (ex.: promover
    quem ja foi admitido)."""

    codigo = "situacao_invalida"


class DataInvalida(ErroDaFila):
    codigo = "data_invalida"


def _para_json(valor: Any) -> Any:
    return valor.isoformat() if isinstance(valor, date) else valor


def _diff(objeto: Any, mudancas: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {
        campo: {"antes": _para_json(getattr(objeto, campo)), "depois": _para_json(valor)}
        for campo, valor in mudancas.items()
        if getattr(objeto, campo) != valor
    }


def _sem_futuro(data: date | None, campo: str, hoje: date) -> None:
    if data is not None and data > hoje:
        raise DataInvalida(f"{campo} nao pode ser no futuro.")


def _travar(db: Session, candidato_id: int) -> FilaEspera:
    candidato = db.execute(
        select(FilaEspera)
        .where(FilaEspera.id == candidato_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if candidato is None:
        raise CandidatoNaoEncontrado(f"Candidato {candidato_id} nao existe.")
    return candidato


def _garantir_projeto(db: Session, projeto_id: int | None) -> None:
    if projeto_id is not None and db.get(Projeto, projeto_id) is None:
        raise ProjetoInexistente("Projeto de interesse inexistente.")


def dias_de_espera(candidato: FilaEspera, hoje: date) -> int:
    """Ate hoje para quem aguarda; ate a admissao ou o encerramento para os
    demais — senao o "tempo de espera" de quem ja saiu cresceria para sempre."""
    fim = candidato.admitido_em or candidato.encerrado_em or hoje
    return max((fim - candidato.entrou_em).days, 0)


def pendencia_externa(db: Session, crianca_id: int) -> bool:
    """RN11: a crianca veio da fila com aprovacao externa ainda `aguardando`.
    Usada pela spec 005 para bloquear a matricula."""
    return (
        db.scalar(
            select(FilaEspera.id).where(
                FilaEspera.crianca_id == crianca_id,
                FilaEspera.aprovacao_externa == "aguardando",
            )
        )
        is not None
    )


def criar_candidato(
    db: Session,
    *,
    autor_id: int | None,
    nome: str,
    entrou_em: date | None = None,
    contato_responsavel: str | None = None,
    projeto_interesse_id: int | None = None,
    aprovacao_externa: str = "nao_depende",
    aprovacao_externa_em: date | None = None,
    aprovacao_externa_obs: str | None = None,
    hoje: date | None = None,
) -> FilaEspera:
    """US-09. So o nome e obrigatorio; a data de entrada e a do fato (padrao:
    hoje) e pode ser retroativa, nunca futura."""
    hoje = hoje or date.today()
    entrou_em = entrou_em or hoje
    _sem_futuro(entrou_em, "A data de entrada", hoje)
    _sem_futuro(aprovacao_externa_em, "A data da situacao externa", hoje)
    _garantir_projeto(db, projeto_interesse_id)

    campos = {
        "nome": nome,
        "contato_responsavel": contato_responsavel,
        "projeto_interesse_id": projeto_interesse_id,
        "entrou_em": entrou_em,
        "aprovacao_externa": aprovacao_externa,
        "aprovacao_externa_em": aprovacao_externa_em,
        "aprovacao_externa_obs": aprovacao_externa_obs,
    }
    candidato = FilaEspera(**campos)
    db.add(candidato)
    db.flush()
    registrar(
        db,
        autor_id,
        "criar",
        "fila_espera",
        candidato.id,
        {campo: _para_json(valor) for campo, valor in campos.items()},
    )
    return candidato


def atualizar_candidato(
    db: Session,
    *,
    autor_id: int | None,
    candidato_id: int,
    mudancas: dict[str, Any],
    hoje: date | None = None,
) -> tuple[FilaEspera, bool]:
    """Edita dados e situacao externa (US-10). `status` nao passa por aqui:
    muda so por `promover` e `encerrar`.

    Encerrado nao se edita. Admitido so muda a situacao externa: e o caminho
    para resolver ou dispensar a pendencia que bloqueia a matricula (RN11)."""
    desconhecidos = set(mudancas) - set(CAMPOS_EDITAVEIS)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")
    hoje = hoje or date.today()

    candidato = _travar(db, candidato_id)
    if candidato.status == "encerrado":
        raise SituacaoInvalida("Candidato encerrado nao pode ser editado.")
    if candidato.status == "admitido" and not set(mudancas) <= {
        "aprovacao_externa",
        "aprovacao_externa_em",
        "aprovacao_externa_obs",
    }:
        raise SituacaoInvalida(
            "Candidato admitido: so a situacao externa pode mudar. "
            "Os dados agora estao no cadastro da crianca."
        )
    _sem_futuro(mudancas.get("entrou_em"), "A data de entrada", hoje)
    _sem_futuro(mudancas.get("aprovacao_externa_em"), "A data da situacao externa", hoje)
    if "projeto_interesse_id" in mudancas:
        _garantir_projeto(db, mudancas["projeto_interesse_id"])

    diff = _diff(candidato, mudancas)
    if not diff:
        return candidato, False
    for campo, valor in mudancas.items():
        setattr(candidato, campo, valor)
    db.flush()
    registrar(db, autor_id, "atualizar", "fila_espera", candidato.id, diff)
    return candidato, True


def promover(
    db: Session,
    *,
    autor_id: int | None,
    candidato_id: int,
    familia_id: int,
    data_nascimento: date,
    nome: str | None = None,
    confirmar_duplicidade: bool = False,
    hoje: date | None = None,
) -> tuple[FilaEspera, Crianca]:
    """US-11. Cria a crianca com o nome da fila (ou o corrigido), pela regra
    da spec 004 — duplicidade e auditoria da crianca inclusas —, e marca o
    candidato `admitido`. Com pendencia externa, promove do mesmo jeito: o
    bloqueio da RN11 e na matricula, nao aqui."""
    hoje = hoje or date.today()
    candidato = _travar(db, candidato_id)
    if candidato.status != "aguardando":
        raise SituacaoInvalida(f"So candidato aguardando pode ser promovido ({candidato.status}).")

    crianca = familias.criar_crianca_da_familia(
        db,
        autor_id=autor_id,
        familia_id=familia_id,
        nome=nome or candidato.nome,
        nascimento=data_nascimento,
        confirmar_duplicidade=confirmar_duplicidade,
        hoje=hoje,
    )
    candidato.status = "admitido"
    candidato.crianca_id = crianca.id
    candidato.admitido_em = hoje
    db.flush()
    registrar(
        db,
        autor_id,
        "promover",
        "fila_espera",
        candidato.id,
        {
            "crianca_id": crianca.id,
            "admitido_em": hoje.isoformat(),
            "aprovacao_externa": candidato.aprovacao_externa,
        },
    )
    return candidato, crianca


def encerrar(
    db: Session,
    *,
    autor_id: int | None,
    candidato_id: int,
    encerrado_em: date,
    motivo: str,
    hoje: date | None = None,
) -> FilaEspera:
    """US-11: desistiu ou nao pode ser admitido. Sai da fila ativa, nao do
    banco."""
    hoje = hoje or date.today()
    candidato = _travar(db, candidato_id)
    if candidato.status != "aguardando":
        raise SituacaoInvalida(f"So candidato aguardando pode ser encerrado ({candidato.status}).")
    _sem_futuro(encerrado_em, "A data de encerramento", hoje)
    if encerrado_em < candidato.entrou_em:
        raise DataInvalida("O encerramento nao pode ser antes da entrada na fila.")

    candidato.status = "encerrado"
    candidato.encerrado_em = encerrado_em
    candidato.motivo_encerramento = motivo
    db.flush()
    registrar(
        db,
        autor_id,
        "encerrar",
        "fila_espera",
        candidato.id,
        {"encerrado_em": encerrado_em.isoformat(), "motivo_encerramento": motivo},
    )
    return candidato
