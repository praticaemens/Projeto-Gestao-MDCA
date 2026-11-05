"""Servico de frequencia (spec 006): educadores do ciclo, sessoes, chamada e
relatorio.

- RN06: presenca e sempre de uma sessao (data concreta).
- RN07: o momento do lancamento e do BANCO (`presenca.criado_em`); o atraso
  da chamada sai dele, nunca de um campo que a aplicacao preencha.
- US-06: ciclo encerrado e so leitura.
- Sessao e presenca nunca sao excluidas: sessao indevida e cancelada,
  presenca errada e corrigida.
"""

from dataclasses import dataclass, field
from datetime import date, time, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.ciclo import Ciclo
from app.models.crianca import Crianca
from app.models.dia_atividade import DiaAtividade
from app.models.frequencia import Presenca, Sessao, ciclo_educador
from app.models.matricula import Matricula
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.services.auditoria import registrar

# Perguntas em aberto #1 e #2 da spec 006: valores padrao, ajustaveis.
DIAS_PARA_ATRASO = 7
LIMITE_FALTAS_PADRAO = 3


class ErroDeFrequencia(Exception):
    codigo = "regra_violada"


class CicloNaoEncontrado(ErroDeFrequencia):
    codigo = "ciclo_nao_encontrado"


class SessaoNaoEncontrada(ErroDeFrequencia):
    codigo = "sessao_nao_encontrada"


class CicloEncerrado(ErroDeFrequencia):
    codigo = "ciclo_encerrado"


class EducadorInvalido(ErroDeFrequencia):
    codigo = "educador_invalido"


class SessaoInvalida(ErroDeFrequencia):
    codigo = "sessao_invalida"


class ChamadaInvalida(ErroDeFrequencia):
    codigo = "chamada_invalida"


# ------------------------------------------------------------ utilitarios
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


def _travar_sessao(db: Session, sessao_id: int) -> Sessao:
    sessao = db.execute(
        select(Sessao)
        .where(Sessao.id == sessao_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if sessao is None:
        raise SessaoNaoEncontrada(f"Sessao {sessao_id} nao existe.")
    return sessao


def _nao_encerrado(ciclo: Ciclo) -> None:
    if ciclo.status == "encerrado":
        raise CicloEncerrado("Ciclo encerrado e so leitura.")


def obter_sessao(db: Session, sessao_id: int) -> Sessao:
    sessao = db.get(Sessao, sessao_id)
    if sessao is None:
        raise SessaoNaoEncontrada(f"Sessao {sessao_id} nao existe.")
    return sessao


def e_educador_do_ciclo(db: Session, usuario_id: int, ciclo_id: int) -> bool:
    return (
        db.execute(
            select(ciclo_educador.c.usuario_id).where(
                ciclo_educador.c.ciclo_id == ciclo_id,
                ciclo_educador.c.usuario_id == usuario_id,
            )
        ).first()
        is not None
    )


# ------------------------------------------------------ educadores do ciclo
def listar_educadores(db: Session, ciclo_id: int) -> list[Usuario]:
    if db.get(Ciclo, ciclo_id) is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return list(
        db.scalars(
            select(Usuario)
            .join(ciclo_educador, ciclo_educador.c.usuario_id == Usuario.id)
            .where(ciclo_educador.c.ciclo_id == ciclo_id)
            .order_by(Usuario.nome, Usuario.id)
        ).all()
    )


def definir_educadores(
    db: Session, *, autor_id: int | None, ciclo_id: int, usuario_ids: list[int]
) -> tuple[list[Usuario], bool]:
    """Substitui a lista inteira (como a grade de dias). So entra conta
    ATIVA com papel `educador`: o vinculo e o que libera a chamada do ciclo.
    Ciclo encerrado e so leitura (US-06), como em toda escrita daqui."""
    _nao_encerrado(_travar_ciclo(db, ciclo_id))
    pedidos = sorted(set(usuario_ids))
    validos = set(
        db.scalars(
            select(Usuario.id)
            .join(usuario_papel, usuario_papel.c.usuario_id == Usuario.id)
            .join(Papel, Papel.id == usuario_papel.c.papel_id)
            .where(
                Usuario.id.in_(pedidos),
                Usuario.ativo.is_(True),
                Papel.codigo == "educador",
            )
        ).all()
    )
    invalidos = [u for u in pedidos if u not in validos]
    if invalidos:
        raise EducadorInvalido(
            f"So contas ativas com papel educador podem ser vinculadas: {invalidos}."
        )

    antes = sorted(
        db.scalars(
            select(ciclo_educador.c.usuario_id).where(ciclo_educador.c.ciclo_id == ciclo_id)
        ).all()
    )
    if antes == pedidos:
        return listar_educadores(db, ciclo_id), False

    db.execute(delete(ciclo_educador).where(ciclo_educador.c.ciclo_id == ciclo_id))
    if pedidos:
        db.execute(
            ciclo_educador.insert(),
            [{"ciclo_id": ciclo_id, "usuario_id": u} for u in pedidos],
        )
    db.flush()
    registrar(
        db,
        autor_id,
        "definir_educadores",
        "ciclo",
        ciclo_id,
        {"antes": antes, "depois": pedidos},
    )
    return listar_educadores(db, ciclo_id), True


# ------------------------------------------------------------------ sessoes
def listar_sessoes(
    db: Session,
    ciclo_id: int,
    de: date | None = None,
    ate: date | None = None,
    status: str | None = None,
) -> list[Sessao]:
    if db.get(Ciclo, ciclo_id) is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    consulta = select(Sessao).where(Sessao.ciclo_id == ciclo_id)
    if de is not None:
        consulta = consulta.where(Sessao.data >= de)
    if ate is not None:
        consulta = consulta.where(Sessao.data <= ate)
    if status is not None:
        consulta = consulta.where(Sessao.status == status)
    return list(db.scalars(consulta.order_by(Sessao.data, Sessao.hora_inicio)).all())


def sessoes_com_chamada(db: Session, sessao_ids: list[int]) -> set[int]:
    if not sessao_ids:
        return set()
    return set(
        db.scalars(
            select(Presenca.sessao_id).where(Presenca.sessao_id.in_(sessao_ids)).distinct()
        ).all()
    )


def gerar_sessoes(db: Session, *, autor_id: int | None, ciclo_id: int) -> int:
    """US-20/RN12: uma sessao para cada dia da grade na vigencia do ciclo.
    Idempotente (`ON CONFLICT DO NOTHING`) e so ACRESCENTA: mudar a grade e
    gerar de novo nao mexe em sessao existente (US-08). Devolve quantas
    nasceram."""
    ciclo = _travar_ciclo(db, ciclo_id)
    _nao_encerrado(ciclo)
    grade = db.scalars(select(DiaAtividade).where(DiaAtividade.ciclo_id == ciclo_id)).all()
    if not grade:
        raise SessaoInvalida("O ciclo nao tem dias de atividade definidos.")

    por_dia: dict[int, list[DiaAtividade]] = {}
    for dia in grade:
        por_dia.setdefault(dia.dia_semana, []).append(dia)

    linhas = []
    dia = ciclo.data_inicio
    while dia <= ciclo.data_fim:
        for horario in por_dia.get(dia.isoweekday(), []):
            linhas.append(
                {
                    "ciclo_id": ciclo_id,
                    "data": dia,
                    "hora_inicio": horario.hora_inicio,
                    "hora_fim": horario.hora_fim,
                }
            )
        dia += timedelta(days=1)

    criadas = 0
    if linhas:
        resultado = db.execute(
            insert(Sessao)
            .values(linhas)
            .on_conflict_do_nothing(index_elements=["ciclo_id", "data", "hora_inicio"])
            .returning(Sessao.id)
        )
        criadas = len(resultado.all())
    db.flush()
    if criadas:
        registrar(db, autor_id, "gerar_sessoes", "ciclo", ciclo_id, {"criadas": criadas})
    return criadas


def criar_sessao(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    data: date,
    hora_inicio: time,
    hora_fim: time,
) -> Sessao:
    """Sessao avulsa (reposicao, atividade fora da grade)."""
    ciclo = _travar_ciclo(db, ciclo_id)
    _nao_encerrado(ciclo)
    if not ciclo.data_inicio <= data <= ciclo.data_fim:
        raise SessaoInvalida("A sessao precisa estar dentro da vigencia do ciclo.")
    if hora_fim <= hora_inicio:
        raise SessaoInvalida("O horario de fim precisa ser depois do inicio.")
    existe = db.scalar(
        select(Sessao.id).where(
            Sessao.ciclo_id == ciclo_id, Sessao.data == data, Sessao.hora_inicio == hora_inicio
        )
    )
    if existe is not None:
        raise SessaoInvalida("Ja existe sessao neste ciclo, nesta data e horario.")
    sessao = Sessao(ciclo_id=ciclo_id, data=data, hora_inicio=hora_inicio, hora_fim=hora_fim)
    db.add(sessao)
    db.flush()
    registrar(
        db,
        autor_id,
        "criar",
        "sessao",
        sessao.id,
        {
            "ciclo_id": ciclo_id,
            "data": data.isoformat(),
            "hora_inicio": hora_inicio.isoformat(),
            "hora_fim": hora_fim.isoformat(),
        },
    )
    return sessao


def definir_situacao_sessao(
    db: Session,
    *,
    autor_id: int | None,
    sessao_id: int,
    status: str,
    motivo: str | None,
) -> tuple[Sessao, bool]:
    """US-20: cancelar (feriado) exige motivo; sessao com chamada nao se
    cancela. Voltar a `prevista` limpa o motivo."""
    sessao = _travar_sessao(db, sessao_id)
    _nao_encerrado(db.get(Ciclo, sessao.ciclo_id))

    if status == "cancelada":
        if not motivo:
            raise SessaoInvalida("Cancelar exige o motivo.")
        if sessoes_com_chamada(db, [sessao.id]):
            raise SessaoInvalida("Esta sessao ja tem chamada lancada e nao pode ser cancelada.")
    elif motivo:
        raise SessaoInvalida("Motivo so vale para cancelar.")

    novo_motivo = motivo if status == "cancelada" else None
    if sessao.status == status and sessao.motivo_cancelamento == novo_motivo:
        return sessao, False
    antes = {"status": sessao.status, "motivo_cancelamento": sessao.motivo_cancelamento}
    sessao.status = status
    sessao.motivo_cancelamento = novo_motivo
    db.flush()
    registrar(
        db,
        autor_id,
        "cancelar" if status == "cancelada" else "reativar",
        "sessao",
        sessao.id,
        {"antes": antes, "depois": {"status": status, "motivo_cancelamento": novo_motivo}},
    )
    return sessao, True


# ------------------------------------------------------------------ chamada
@dataclass
class LinhaDaChamada:
    matricula_id: int
    crianca_id: int
    nome: str
    status: str | None
    registrado_em: Any = None


def _matriculas_da_sessao(db: Session, sessao: Sessao) -> list[tuple[Matricula, Crianca]]:
    """US-21: so quem tinha matricula ativa NA DATA da sessao — desligado
    antes nao aparece, matriculado depois tambem nao."""
    return list(
        db.execute(
            select(Matricula, Crianca)
            .join(Crianca, Crianca.id == Matricula.crianca_id)
            .where(
                Matricula.ciclo_id == sessao.ciclo_id,
                Matricula.data_entrada <= sessao.data,
                (Matricula.data_saida.is_(None)) | (Matricula.data_saida > sessao.data),
            )
            .order_by(Crianca.nome, Matricula.id)
        ).all()
    )


def chamada(db: Session, sessao_id: int) -> tuple[Sessao, list[LinhaDaChamada]]:
    sessao = obter_sessao(db, sessao_id)
    presencas = {
        p.matricula_id: p
        for p in db.scalars(select(Presenca).where(Presenca.sessao_id == sessao_id)).all()
    }
    linhas = []
    for matricula, crianca in _matriculas_da_sessao(db, sessao):
        presenca = presencas.get(matricula.id)
        linhas.append(
            LinhaDaChamada(
                matricula_id=matricula.id,
                crianca_id=crianca.id,
                nome=crianca.nome,
                status=presenca.status if presenca else None,
                registrado_em=presenca.atualizado_em if presenca else None,
            )
        )
    return sessao, linhas


def registrar_chamada(
    db: Session,
    *,
    autor_id: int,
    sessao_id: int,
    registros: list[tuple[int, str]],
    hoje: date | None = None,
) -> tuple[Sessao, list[LinhaDaChamada], int]:
    """US-21/US-22. Grava ou corrige (`ON CONFLICT DO UPDATE`) e devolve os
    dias de atraso (data do lancamento pelo banco - data da sessao). O atraso
    e sinalizado, nunca impede (US-22)."""
    hoje = hoje or date.today()
    sessao = _travar_sessao(db, sessao_id)
    _nao_encerrado(db.get(Ciclo, sessao.ciclo_id))
    if sessao.status == "cancelada":
        raise ChamadaInvalida("Sessao cancelada nao tem chamada.")
    if sessao.data > hoje:
        raise ChamadaInvalida("Nao se lanca chamada de sessao futura.")

    permitidas = {m.id for m, _ in _matriculas_da_sessao(db, sessao)}
    ids = [m for m, _ in registros]
    if len(ids) != len(set(ids)):
        raise ChamadaInvalida("A mesma matricula aparece duas vezes na chamada.")
    fora = sorted(set(ids) - permitidas)
    if fora:
        raise ChamadaInvalida(
            f"Matriculas que nao estavam ativas nesta sessao: {fora}."
        )

    antes = {
        p.matricula_id: p.status
        for p in db.scalars(select(Presenca).where(Presenca.sessao_id == sessao_id)).all()
    }
    mudancas = {
        str(m): {"antes": antes.get(m), "depois": s} for m, s in registros if antes.get(m) != s
    }
    if registros:
        stmt = insert(Presenca).values(
            [
                {
                    "sessao_id": sessao_id,
                    "matricula_id": m,
                    "status": s,
                    "registrado_por_usuario_id": autor_id,
                }
                for m, s in registros
            ]
        )
        db.execute(
            stmt.on_conflict_do_update(
                index_elements=["sessao_id", "matricula_id"],
                set_={
                    "status": stmt.excluded.status,
                    "registrado_por_usuario_id": stmt.excluded.registrado_por_usuario_id,
                },
                # So reescreve quem mudou: assim `atualizado_em` e o autor
                # continuam dizendo quem lancou aquele valor.
                where=Presenca.status != stmt.excluded.status,
            )
        )
    db.flush()

    primeiro = db.scalar(
        select(Presenca.criado_em)
        .where(Presenca.sessao_id == sessao_id)
        .order_by(Presenca.criado_em)
        .limit(1)
    )
    atraso = (primeiro.date() - sessao.data).days if primeiro is not None else 0
    if mudancas:
        registrar(
            db,
            autor_id,
            "registrar_chamada",
            "sessao",
            sessao_id,
            {"data_sessao": sessao.data.isoformat(), "atraso_dias": atraso, "mudancas": mudancas},
        )
    _, linhas = chamada(db, sessao_id)
    return sessao, linhas, atraso


# ---------------------------------------------------------------- relatorio
@dataclass
class FrequenciaDaMatricula:
    matricula_id: int
    crianca_id: int
    nome: str
    presentes: int = 0
    faltas: int = 0
    faltas_justificadas: int = 0
    faltas_consecutivas: int = 0
    _sequencia: list[str] = field(default_factory=list, repr=False)

    @property
    def registradas(self) -> int:
        return self.presentes + self.faltas + self.faltas_justificadas

    @property
    def percentual(self) -> float | None:
        if not self.registradas:
            return None
        return round(100 * self.presentes / self.registradas, 1)


def relatorio(
    db: Session, ciclo_id: int, de: date | None = None, ate: date | None = None
) -> list[FrequenciaDaMatricula]:
    """US-24: por matricula do ciclo, contagens e percentual no periodo, na
    DATA DA SESSAO (lancamento retroativo conta no dia da atividade, US-22).

    `faltas_consecutivas` e a sequencia atual de `falta` contando da sessao
    mais recente para tras; `falta_justificada` nao entra na conta mas
    tambem nao zera — e uma ausencia explicada (pergunta em aberto #3)."""
    if db.get(Ciclo, ciclo_id) is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")

    por_matricula: dict[int, FrequenciaDaMatricula] = {}
    for matricula, crianca in db.execute(
        select(Matricula, Crianca)
        .join(Crianca, Crianca.id == Matricula.crianca_id)
        .where(Matricula.ciclo_id == ciclo_id)
        .order_by(Crianca.nome, Matricula.id)
    ).all():
        por_matricula[matricula.id] = FrequenciaDaMatricula(
            matricula_id=matricula.id, crianca_id=crianca.id, nome=crianca.nome
        )

    consulta = (
        select(Presenca.matricula_id, Presenca.status)
        .join(Sessao, Sessao.id == Presenca.sessao_id)
        .where(Sessao.ciclo_id == ciclo_id, Sessao.status == "prevista")
    )
    if de is not None:
        consulta = consulta.where(Sessao.data >= de)
    if ate is not None:
        consulta = consulta.where(Sessao.data <= ate)
    for matricula_id, status in db.execute(
        consulta.order_by(Sessao.data, Sessao.hora_inicio)
    ).all():
        linha = por_matricula.get(matricula_id)
        if linha is None:
            continue
        if status == "presente":
            linha.presentes += 1
        elif status == "falta":
            linha.faltas += 1
        else:
            linha.faltas_justificadas += 1
        linha._sequencia.append(status)

    for linha in por_matricula.values():
        seguidas = 0
        for status in reversed(linha._sequencia):
            if status == "presente":
                break
            if status == "falta":
                seguidas += 1
        linha.faltas_consecutivas = seguidas
    return list(por_matricula.values())
