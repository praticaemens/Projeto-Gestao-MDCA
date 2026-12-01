"""Servico de matriculas (spec 005).

Matricula nunca e excluida: sai com data e motivo e continua no historico
(RN01 estendida, constituicao secao 4). `pessoas_app` nem tem DELETE.

Concorrencia das vagas: toda operacao que ocupa vaga TRAVA O CICLO de
destino antes de contar as matriculas ativas. Sem isso, duas matriculas
simultaneas no ultimo lugar contam "1 vaga" cada e o ciclo estoura sem
aviso nenhum.
"""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.ciclo import Ciclo
from app.models.telas import Crianca
from app.models.matricula import Matricula
from app.models.projeto import Projeto
from app.services import fila
from app.services.auditoria import registrar


class ErroDeMatricula(Exception):
    codigo = "regra_violada"


class MatriculaNaoEncontrada(ErroDeMatricula):
    codigo = "matricula_nao_encontrada"


class CicloNaoEncontrado(ErroDeMatricula):
    codigo = "ciclo_nao_encontrado"


class CriancaInexistente(ErroDeMatricula):
    codigo = "crianca_inexistente"


class CriancaInativa(ErroDeMatricula):
    codigo = "crianca_inativa"


class CicloEncerrado(ErroDeMatricula):
    """US-06: ciclo encerrado e so leitura."""

    codigo = "ciclo_encerrado"


class AprovacaoExternaPendente(ErroDeMatricula):
    """RN11: a crianca veio da fila com aprovacao externa (CRAS) pendente."""

    codigo = "aprovacao_externa_pendente"


class JaMatriculada(ErroDeMatricula):
    codigo = "ja_matriculada"


class DataInvalida(ErroDeMatricula):
    codigo = "data_invalida"


class SituacaoInvalida(ErroDeMatricula):
    codigo = "situacao_invalida"


class CicloSemVagas(ErroDeMatricula):
    """US-17: alerta, nao bloqueio — reenviar com `confirmar_sem_vaga` grava."""

    codigo = "ciclo_sem_vagas"

    def __init__(self, vagas: int, ocupadas: int, pedidas: int = 1) -> None:
        super().__init__(
            f"O ciclo tem {vagas} vagas e {ocupadas} ja estao ocupadas. "
            "Confirme para matricular acima do limite."
        )
        self.vagas, self.ocupadas, self.pedidas = vagas, ocupadas, pedidas


@dataclass
class Vagas:
    vagas: int
    ocupadas: int

    @property
    def disponiveis(self) -> int:
        return max(self.vagas - self.ocupadas, 0)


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


def _travar_matricula(db: Session, matricula_id: int) -> Matricula:
    matricula = db.execute(
        select(Matricula)
        .where(Matricula.id == matricula_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if matricula is None:
        raise MatriculaNaoEncontrada(f"Matricula {matricula_id} nao existe.")
    return matricula


def _ocupadas(db: Session, ciclo_id: int) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Matricula)
            .where(Matricula.ciclo_id == ciclo_id, Matricula.status == "ativa")
        )
        or 0
    )


def listar_com_contexto(
    db: Session,
    *,
    crianca_id: int | None = None,
    ciclo_id: int | None = None,
    status: str | None = None,
    projetos_visiveis: set[int] | None = None,
) -> list[dict]:
    """Matriculas com o nome da crianca, do projeto e o ano do ciclo — o que
    a consulta da crianca (US-13) e a lista do ciclo mostram. Uma consulta
    so, em vez de uma por linha.

    `projetos_visiveis` e o escopo de quem pergunta (`services/escopo.py`):
    `None` significa "ve tudo" (admin, coordenacao). Quem so ve os proprios
    projetos nao pode receber historico de matricula de outros — e nome de
    crianca, data de entrada e motivo de saida.
    """
    consulta = (
        select(Matricula, Crianca.nome, Projeto.id, Projeto.nome, Ciclo.ano)
        .join(Crianca, Crianca.id == Matricula.crianca_id)
        .join(Ciclo, Ciclo.id == Matricula.ciclo_id)
        .join(Projeto, Projeto.id == Ciclo.projeto_id)
    )
    if projetos_visiveis is not None:
        if not projetos_visiveis:
            return []
        consulta = consulta.where(Projeto.id.in_(projetos_visiveis))
    if crianca_id is not None:
        consulta = consulta.where(Matricula.crianca_id == crianca_id)
    if ciclo_id is not None:
        consulta = consulta.where(Matricula.ciclo_id == ciclo_id)
    if status is not None:
        consulta = consulta.where(Matricula.status == status)
    linhas = db.execute(
        consulta.order_by(Matricula.status, Matricula.data_entrada.desc(), Matricula.id)
    ).all()
    return [
        {
            "id": m.id,
            "crianca_id": m.crianca_id,
            "ciclo_id": m.ciclo_id,
            "data_entrada": m.data_entrada,
            "data_saida": m.data_saida,
            "status": m.status,
            "motivo_saida": m.motivo_saida,
            "origem_matricula_id": m.origem_matricula_id,
            "crianca_nome": crianca_nome,
            "projeto_id": projeto_id,
            "projeto_nome": projeto_nome,
            "ciclo_ano": ano,
        }
        for m, crianca_nome, projeto_id, projeto_nome, ano in linhas
    ]


def vagas(db: Session, ciclo_id: int) -> Vagas:
    ciclo = db.get(Ciclo, ciclo_id)
    if ciclo is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return Vagas(vagas=ciclo.vagas, ocupadas=_ocupadas(db, ciclo_id))


def _conferir_vagas(db: Session, ciclo: Ciclo, pedidas: int, confirmar: bool) -> None:
    ocupadas = _ocupadas(db, ciclo.id)
    if ocupadas + pedidas > ciclo.vagas and not confirmar:
        raise CicloSemVagas(ciclo.vagas, ocupadas, pedidas)


def _conferir_entrada(
    db: Session, crianca_id: int, ciclo: Ciclo, data_entrada: date
) -> None:
    crianca = db.get(Crianca, crianca_id)
    if crianca is None:
        raise CriancaInexistente("Crianca inexistente.")
    if not crianca.ativo:
        raise CriancaInativa("Crianca desativada nao pode ser matriculada. Reative antes.")
    if ciclo.status == "encerrado":
        raise CicloEncerrado("Ciclo encerrado nao recebe matricula.")
    if not ciclo.data_inicio <= data_entrada <= ciclo.data_fim:
        raise DataInvalida("A data de entrada precisa estar dentro da vigencia do ciclo.")
    if fila.pendencia_externa(db, crianca_id):
        raise AprovacaoExternaPendente(
            "A aprovacao externa (CRAS) desta crianca ainda esta pendente. "
            "Resolva ou dispense na fila de espera antes de matricular."
        )
    ja = db.scalar(
        select(Matricula.id).where(
            Matricula.crianca_id == crianca_id,
            Matricula.ciclo_id == ciclo.id,
            Matricula.status == "ativa",
        )
    )
    if ja is not None:
        raise JaMatriculada("A crianca ja tem matricula ativa neste ciclo.")


def _criar(
    db: Session,
    autor_id: int | None,
    crianca_id: int,
    ciclo: Ciclo,
    data_entrada: date,
    origem_id: int | None,
    acao: str,
    vagas_excedidas: bool,
) -> Matricula:
    matricula = Matricula(
        crianca_id=crianca_id,
        ciclo_id=ciclo.id,
        data_entrada=data_entrada,
        origem_matricula_id=origem_id,
    )
    db.add(matricula)
    db.flush()
    detalhes = {
        "crianca_id": crianca_id,
        "ciclo_id": ciclo.id,
        "data_entrada": data_entrada.isoformat(),
        "origem_matricula_id": origem_id,
    }
    if vagas_excedidas:
        detalhes["acima_das_vagas"] = True
    registrar(db, autor_id, acao, "matricula", matricula.id, detalhes)
    return matricula


def _encerrar(
    db: Session,
    autor_id: int | None,
    matricula: Matricula,
    data_saida: date,
    motivo: str,
    acao: str,
    hoje: date,
) -> None:
    if matricula.status != "ativa":
        raise SituacaoInvalida("A matricula ja esta encerrada.")
    if data_saida > hoje:
        raise DataInvalida("A data de saida nao pode ser no futuro.")
    if data_saida < matricula.data_entrada:
        raise DataInvalida("A data de saida nao pode ser antes da entrada.")
    matricula.status = "encerrada"
    matricula.data_saida = data_saida
    matricula.motivo_saida = motivo
    db.flush()
    registrar(
        db,
        autor_id,
        acao,
        "matricula",
        matricula.id,
        {"data_saida": data_saida.isoformat(), "motivo_saida": motivo},
    )


# --------------------------------------------------------------- operacoes
def matricular(
    db: Session,
    *,
    autor_id: int | None,
    crianca_id: int,
    ciclo_id: int,
    data_entrada: date,
    confirmar_sem_vaga: bool = False,
) -> Matricula:
    """US-16 e US-17."""
    ciclo = _travar_ciclo(db, ciclo_id)
    _conferir_entrada(db, crianca_id, ciclo, data_entrada)
    acima = _ocupadas(db, ciclo.id) + 1 > ciclo.vagas
    _conferir_vagas(db, ciclo, 1, confirmar_sem_vaga)
    return _criar(db, autor_id, crianca_id, ciclo, data_entrada, None, "criar", acima)


def desligar(
    db: Session,
    *,
    autor_id: int | None,
    matricula_id: int,
    data_saida: date,
    motivo: str,
    hoje: date | None = None,
) -> Matricula:
    """US-18. A vaga volta na hora: a contagem e das matriculas ativas."""
    matricula = _travar_matricula(db, matricula_id)
    ciclo = db.get(Ciclo, matricula.ciclo_id)
    if ciclo is not None and ciclo.status == "encerrado":
        raise CicloEncerrado("Ciclo encerrado e so leitura.")
    _encerrar(db, autor_id, matricula, data_saida, motivo, "desligar", hoje or date.today())
    return matricula


def transferir(
    db: Session,
    *,
    autor_id: int | None,
    matricula_id: int,
    ciclo_destino_id: int,
    data: date,
    motivo: str,
    confirmar_sem_vaga: bool = False,
    hoje: date | None = None,
) -> tuple[Matricula, Matricula]:
    """US-18: encerra a origem e cria o destino na MESMA transacao — quem
    chama faz um commit so, e qualquer erro no destino desfaz a saida."""
    hoje = hoje or date.today()
    origem = _travar_matricula(db, matricula_id)
    if origem.ciclo_id == ciclo_destino_id:
        raise SituacaoInvalida("O ciclo de destino e o mesmo da matricula.")
    ciclo_origem = db.get(Ciclo, origem.ciclo_id)
    if ciclo_origem is not None and ciclo_origem.status == "encerrado":
        raise CicloEncerrado("Ciclo de origem encerrado e so leitura.")
    _encerrar(db, autor_id, origem, data, motivo, "transferir", hoje)

    destino_ciclo = _travar_ciclo(db, ciclo_destino_id)
    _conferir_entrada(db, origem.crianca_id, destino_ciclo, data)
    acima = _ocupadas(db, destino_ciclo.id) + 1 > destino_ciclo.vagas
    _conferir_vagas(db, destino_ciclo, 1, confirmar_sem_vaga)
    destino = _criar(
        db, autor_id, origem.crianca_id, destino_ciclo, data, origem.id, "criar", acima
    )
    return origem, destino


def candidatos_a_rematricula(db: Session, ciclo_id: int) -> list[tuple[Matricula, Crianca]]:
    """US-19: a ultima matricula de cada crianca no ciclo que este renova,
    para criancas ativas e ainda sem matricula ativa no ciclo novo."""
    ciclo = db.get(Ciclo, ciclo_id)
    if ciclo is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    if ciclo.renovacao_de_ciclo_id is None:
        return []

    ja_no_novo = select(Matricula.crianca_id).where(
        Matricula.ciclo_id == ciclo_id, Matricula.status == "ativa"
    )
    linhas = db.execute(
        select(Matricula, Crianca)
        .join(Crianca, Crianca.id == Matricula.crianca_id)
        .where(
            Matricula.ciclo_id == ciclo.renovacao_de_ciclo_id,
            Crianca.ativo.is_(True),
            Matricula.crianca_id.not_in(ja_no_novo),
        )
        .order_by(Crianca.nome, Matricula.crianca_id, Matricula.data_entrada.desc())
    ).all()
    ultima: dict[int, tuple[Matricula, Crianca]] = {}
    for matricula, crianca in linhas:
        ultima.setdefault(crianca.id, (matricula, crianca))
    return list(ultima.values())


def rematricular(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    crianca_ids: list[int],
    data_entrada: date,
    confirmar_sem_vaga: bool = False,
) -> list[Matricula]:
    """US-19: uma matricula nova para cada crianca selecionada, apontando
    para a do ciclo anterior, que fica como esta. Tudo ou nada."""
    ciclo = _travar_ciclo(db, ciclo_id)
    elegiveis = {
        crianca.id: matricula for matricula, crianca in candidatos_a_rematricula(db, ciclo_id)
    }
    fora = sorted(set(crianca_ids) - set(elegiveis))
    if fora:
        raise SituacaoInvalida(
            f"Criancas fora da lista de rematricula deste ciclo: {fora}."
        )
    unicas = list(dict.fromkeys(crianca_ids))
    acima = _ocupadas(db, ciclo.id) + len(unicas) > ciclo.vagas
    _conferir_vagas(db, ciclo, len(unicas), confirmar_sem_vaga)

    novas = []
    for crianca_id in unicas:
        _conferir_entrada(db, crianca_id, ciclo, data_entrada)
        novas.append(
            _criar(
                db,
                autor_id,
                crianca_id,
                ciclo,
                data_entrada,
                elegiveis[crianca_id].id,
                "rematricular",
                acima,
            )
        )
    return novas


def encerrar_ativas_da_crianca(
    db: Session, *, autor_id: int | None, crianca_id: int, data: date, motivo: str
) -> int:
    """Chamado quando a crianca e desativada (spec 004 + 005): sem isto, a
    crianca desativada continuaria na chamada dos ciclos dela."""
    ativas = db.scalars(
        select(Matricula)
        .where(Matricula.crianca_id == crianca_id, Matricula.status == "ativa")
        .with_for_update()
    ).all()
    for matricula in ativas:
        # Matricula que ainda nao comecou (entrada futura, ciclo planejado)
        # sai no proprio dia de entrada: a saida nunca e antes da entrada.
        saida = max(data, matricula.data_entrada)
        _encerrar(
            db,
            autor_id,
            matricula,
            saida,
            f"Cadastro desativado: {motivo}"[:500],
            "desligar",
            hoje=max(saida, date.today()),
        )
    return len(ativas)
