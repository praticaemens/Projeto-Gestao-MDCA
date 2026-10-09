"""Servico de projetos, ciclos e grade de dias (spec 002).

Regra que molda este arquivo: **projeto nunca e excluido** (RN01/RN03). Ele
e desativado, continua no historico e continua sendo referenciado pelos
ciclos ja criados e pelo modulo financeiro, que le `pessoas.projeto` direto
no banco, inclusive anos depois. Por isso nao existe funcao de exclusao aqui
— e a role `pessoas_app` tambem nao tem `DELETE` nessa tabela (migration
0002), entao nem por engano. O mesmo vale para `ciclo`.

Mesmo desenho da spec 001: toda escrita chama `registrar()` na mesma
transacao, e nenhuma funcao daqui chama commit() — quem chama faz um so.

Toda alteracao trava a linha (`FOR UPDATE`) antes de ler o valor atual: sem
isso duas edicoes simultaneas comparam contra o mesmo "antes", e a auditoria
de uma delas descreve uma mudanca que nao foi a que aconteceu.
"""

from datetime import date, time
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.ciclo import Ciclo
from app.models.dia_atividade import DiaAtividade
from app.models.eixo_atuacao import EixoAtuacao
from app.models.projeto import Projeto
from app.services.auditoria import registrar

CAMPOS_DE_PROJETO = ("nome", "tipo", "eixo_atuacao_id", "descricao")
CAMPOS_DE_CICLO = ("ano", "data_inicio", "data_fim", "vagas", "status")


class ErroDeProjeto(Exception):
    """Regra violada; a mensagem e segura para mostrar. `codigo` e o que o
    frontend le (PADROES_TECNICOS.md secao 2)."""

    codigo = "regra_violada"


class ProjetoNaoEncontrado(ErroDeProjeto):
    codigo = "projeto_nao_encontrado"


class CicloNaoEncontrado(ErroDeProjeto):
    codigo = "ciclo_nao_encontrado"


class EixoInexistente(ErroDeProjeto):
    codigo = "eixo_inexistente"


class VigenciaInvalida(ErroDeProjeto):
    codigo = "vigencia_invalida"


class RenovacaoInvalida(ErroDeProjeto):
    codigo = "renovacao_invalida"


def _para_json(valor: Any) -> Any:
    # `detalhes_json` e JSONB: date/time nao serializam sozinhos.
    if isinstance(valor, date | time):
        return valor.isoformat()
    return valor


def _diff(objeto: Any, mudancas: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """So o que de fato muda, no formato `{campo: {antes, depois}}` que a
    spec 001 (US-03) pede para a consulta de auditoria."""
    return {
        campo: {"antes": _para_json(getattr(objeto, campo)), "depois": _para_json(valor)}
        for campo, valor in mudancas.items()
        if getattr(objeto, campo) != valor
    }


def _garantir_eixo(db: Session, eixo_atuacao_id: int) -> None:
    # Sem isto a FK estoura como IntegrityError, que vira 500.
    if db.get(EixoAtuacao, eixo_atuacao_id) is None:
        raise EixoInexistente("Eixo de atuacao inexistente.")


def _travar_projeto(db: Session, projeto_id: int) -> Projeto:
    projeto = db.execute(
        select(Projeto)
        .where(Projeto.id == projeto_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if projeto is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    return projeto


def _travar_ciclo(db: Session, ciclo_id: int) -> Ciclo:
    ciclo = db.execute(
        select(Ciclo)
        .where(Ciclo.id == ciclo_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if ciclo is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return ciclo


def _validar_vigencia(data_inicio: date, data_fim: date) -> None:
    if data_fim < data_inicio:
        raise VigenciaInvalida("A data de fim nao pode ser anterior a de inicio.")


# ------------------------------------------------------------------ projeto
def criar_projeto(
    db: Session,
    *,
    autor_id: int | None,
    nome: str,
    tipo: str,
    eixo_atuacao_id: int,
    descricao: str | None = None,
) -> Projeto:
    """US-05. Nasce ativo e pode receber ciclos."""
    _garantir_eixo(db, eixo_atuacao_id)
    projeto = Projeto(
        nome=nome, tipo=tipo, eixo_atuacao_id=eixo_atuacao_id, descricao=descricao
    )
    db.add(projeto)
    db.flush()
    registrar(
        db,
        autor_id,
        "criar",
        "projeto",
        projeto.id,
        {
            "nome": nome,
            "tipo": tipo,
            "eixo_atuacao_id": eixo_atuacao_id,
            "descricao": descricao,
        },
    )
    return projeto


def atualizar_projeto(
    db: Session, *, autor_id: int | None, projeto_id: int, mudancas: dict[str, Any]
) -> tuple[Projeto, bool]:
    """Edita nome, tipo, eixo e descricao. Devolve o projeto e se houve
    mudanca. `ativo` nao passa por aqui: e `definir_ativo`, que audita como
    ativar/desativar."""
    desconhecidos = set(mudancas) - set(CAMPOS_DE_PROJETO)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")

    projeto = _travar_projeto(db, projeto_id)
    if "eixo_atuacao_id" in mudancas:
        _garantir_eixo(db, mudancas["eixo_atuacao_id"])

    diff = _diff(projeto, mudancas)
    if not diff:
        return projeto, False

    for campo, valor in mudancas.items():
        setattr(projeto, campo, valor)
    db.flush()
    registrar(db, autor_id, "atualizar", "projeto", projeto.id, diff)
    return projeto, True


def definir_ativo(
    db: Session, *, autor_id: int | None, projeto_id: int, ativo: bool
) -> tuple[Projeto, bool]:
    """Liga ou desliga um projeto. Devolve o projeto e se houve mudanca.

    Trava a linha antes de decidir (`FOR UPDATE`), pelo mesmo motivo de
    `usuarios.definir_ativo`: ler o valor e comparar perde a corrida com uma
    operacao concorrente — a desativacao ve "ja esta como eu quero", responde
    "sem mudanca", e o projeto continua ativo sem auditoria nenhuma.

    Nao precisa do advisory lock de admins: nao ha contagem minima a
    preservar aqui, so a linha em si.
    """
    projeto = _travar_projeto(db, projeto_id)

    if projeto.ativo == ativo:
        return projeto, False

    projeto.ativo = ativo
    db.flush()
    registrar(
        db,
        autor_id,
        "ativar" if ativo else "desativar",
        "projeto",
        projeto.id,
        {"nome": projeto.nome, "ativo": ativo},
    )
    return projeto, True


# -------------------------------------------------------------------- ciclo
def criar_ciclo(
    db: Session,
    *,
    autor_id: int | None,
    projeto_id: int,
    ano: int,
    data_inicio: date,
    data_fim: date,
    vagas: int,
    renovacao_de_ciclo_id: int | None = None,
) -> Ciclo:
    """US-06 e, com `renovacao_de_ciclo_id`, US-07. Nasce `planejado`."""
    if db.get(Projeto, projeto_id) is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    _validar_vigencia(data_inicio, data_fim)

    if renovacao_de_ciclo_id is not None:
        anterior = db.get(Ciclo, renovacao_de_ciclo_id)
        if anterior is None:
            raise RenovacaoInvalida("O ciclo que esta sendo renovado nao existe.")
        # RN04: renovar e continuar o MESMO projeto. Um ciclo que "renova"
        # outro projeto quebraria a continuidade que o financeiro le.
        if anterior.projeto_id != projeto_id:
            raise RenovacaoInvalida("Um ciclo so pode renovar outro ciclo do mesmo projeto.")

    ciclo = Ciclo(
        projeto_id=projeto_id,
        ano=ano,
        data_inicio=data_inicio,
        data_fim=data_fim,
        vagas=vagas,
        status="planejado",
        renovacao_de_ciclo_id=renovacao_de_ciclo_id,
    )
    db.add(ciclo)
    db.flush()
    registrar(
        db,
        autor_id,
        "renovar" if renovacao_de_ciclo_id is not None else "criar",
        "ciclo",
        ciclo.id,
        {
            "projeto_id": projeto_id,
            "ano": ano,
            "data_inicio": data_inicio.isoformat(),
            "data_fim": data_fim.isoformat(),
            "vagas": vagas,
            "renovacao_de_ciclo_id": renovacao_de_ciclo_id,
        },
    )
    return ciclo


def atualizar_ciclo(
    db: Session, *, autor_id: int | None, ciclo_id: int, mudancas: dict[str, Any]
) -> tuple[Ciclo, bool]:
    """Edita ano, vigencia, vagas e status. A vigencia e conferida com o
    valor FINAL (o que veio somado ao que ja estava), senao mandar so
    `dataFim` passaria por cima de um `dataInicio` posterior.

    Status: aceita qualquer um dos tres. A maquina de estados (quem move,
    se volta atras) e pergunta em aberto do plano.md 002 secao 7 — nao e
    decidida aqui."""
    desconhecidos = set(mudancas) - set(CAMPOS_DE_CICLO)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")

    ciclo = _travar_ciclo(db, ciclo_id)
    _validar_vigencia(
        mudancas.get("data_inicio", ciclo.data_inicio),
        mudancas.get("data_fim", ciclo.data_fim),
    )

    diff = _diff(ciclo, mudancas)
    if not diff:
        return ciclo, False

    for campo, valor in mudancas.items():
        setattr(ciclo, campo, valor)
    db.flush()
    registrar(db, autor_id, "atualizar", "ciclo", ciclo.id, diff)
    return ciclo, True


# ------------------------------------------------------------ dia_atividade
def _como_dict(dias: list[tuple[int, time, time]]) -> list[dict[str, Any]]:
    return [
        {"dia_semana": d, "hora_inicio": i.isoformat(), "hora_fim": f.isoformat()}
        for d, i, f in sorted(dias)
    ]


def listar_dias(db: Session, ciclo_id: int) -> list[DiaAtividade]:
    if db.get(Ciclo, ciclo_id) is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return list(
        db.scalars(
            select(DiaAtividade)
            .where(DiaAtividade.ciclo_id == ciclo_id)
            .order_by(DiaAtividade.dia_semana, DiaAtividade.hora_inicio)
        ).all()
    )


def definir_dias_atividade(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    dias: list[tuple[int, time, time]],
) -> tuple[list[DiaAtividade], bool]:
    """US-08/RN12. Substitui a grade inteira (`DELETE` + `INSERT`) e audita
    uma vez, com a grade anterior e a nova (plano.md 002 secao 5).

    Trava o CICLO, nao as linhas da grade: duas reescritas simultaneas
    precisam se enfileirar, e as linhas que uma delas apaga nao servem de
    ponto de encontro. `entidade_id` na auditoria e o ciclo — a grade nao tem
    id proprio, mesma convencao de `usuario_papel` (plano.md 001 secao 2.6).
    """
    _travar_ciclo(db, ciclo_id)

    atuais = db.scalars(select(DiaAtividade).where(DiaAtividade.ciclo_id == ciclo_id)).all()
    antes = _como_dict([(d.dia_semana, d.hora_inicio, d.hora_fim) for d in atuais])
    depois = _como_dict(dias)
    if antes == depois:
        return listar_dias(db, ciclo_id), False

    db.execute(delete(DiaAtividade).where(DiaAtividade.ciclo_id == ciclo_id))
    db.add_all(
        DiaAtividade(ciclo_id=ciclo_id, dia_semana=d, hora_inicio=i, hora_fim=f)
        for d, i, f in dias
    )
    db.flush()
    registrar(
        db,
        autor_id,
        "definir_grade",
        "dia_atividade",
        ciclo_id,
        {"antes": antes, "depois": depois},
    )
    return listar_dias(db, ciclo_id), True
