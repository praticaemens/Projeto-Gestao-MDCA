"""Publicação transacional de agregados financeiros aprovados."""

from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.erros import conflito, invalido, nao_encontrado
from app.models.dominio import StatusLancamento, TipoLancamento
from app.models.financeiro import Categoria, Lancamento, MapeamentoCategoriaPublica, SnapshotTransparencia

FUSO_PUBLICACAO = ZoneInfo("America/Sao_Paulo")
CENTAVO = Decimal("0.01")


class MapeamentoPublicoAusente(Exception):
    """Movimento público elegível sem rótulo explicitamente aprovado."""

    def __init__(self, categorias: set[int]):
        self.categorias = categorias
        super().__init__("Há categorias financeiras elegíveis sem rótulo público.")


def _primeiro_dia(valor: date) -> date:
    return date(valor.year, valor.month, 1)


def _proximo_mes(valor: date) -> date:
    return date(valor.year + (valor.month == 12), 1 if valor.month == 12 else valor.month + 1, 1)


def listar_mapeamentos(db: Session) -> list[dict]:
    linhas = db.execute(
        select(
            MapeamentoCategoriaPublica.categoria_id,
            Categoria.nome,
            MapeamentoCategoriaPublica.rotulo_publico,
        )
        .join(Categoria, Categoria.id == MapeamentoCategoriaPublica.categoria_id)
        .order_by(Categoria.tipo, Categoria.nome)
    ).all()
    return [
        {"categoria_id": linha.categoria_id, "categoria": linha.nome, "rotulo_publico": linha.rotulo_publico}
        for linha in linhas
    ]


def salvar_mapeamento(db: Session, categoria_id: int, rotulo_publico: str) -> dict:
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise nao_encontrado("Categoria")
    if categoria.tipo not in (TipoLancamento.ENTRADA, TipoLancamento.SAIDA):
        raise invalido([{"campo": "categoriaId", "erro": "A categoria deve ser de entrada ou saída."}])
    rotulo = rotulo_publico.strip()
    if not rotulo:
        raise invalido([{"campo": "rotuloPublico", "erro": "Informe um rótulo público."}])

    mapeamento = db.get(MapeamentoCategoriaPublica, categoria_id)
    if mapeamento is None:
        mapeamento = MapeamentoCategoriaPublica(categoria_id=categoria_id, rotulo_publico=rotulo)
        db.add(mapeamento)
    else:
        mapeamento.rotulo_publico = rotulo
        mapeamento.atualizado_em = func.now()
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflito("rotulo_publico_repetido", "Este rótulo público já está associado a outra categoria.") from None
    db.commit()
    return {
        "categoria_id": categoria_id,
        "categoria": categoria.nome,
        "rotulo_publico": rotulo,
    }


def remover_mapeamento(db: Session, categoria_id: int) -> None:
    mapeamento = db.get(MapeamentoCategoriaPublica, categoria_id)
    if mapeamento is None:
        raise nao_encontrado("Mapeamento público")
    db.delete(mapeamento)
    db.commit()


def _movimentos_eligiveis(db: Session, corte: date):
    return db.execute(
        select(
            Lancamento.data,
            Lancamento.tipo,
            Lancamento.valor,
            Lancamento.categoria_id,
            MapeamentoCategoriaPublica.rotulo_publico,
        )
        .outerjoin(
            MapeamentoCategoriaPublica,
            MapeamentoCategoriaPublica.categoria_id == Lancamento.categoria_id,
        )
        .where(
            Lancamento.data <= corte,
            Lancamento.excluido_em.is_(None),
            ((Lancamento.tipo == TipoLancamento.ENTRADA) & (Lancamento.status == StatusLancamento.RECEBIDO))
            | ((Lancamento.tipo == TipoLancamento.SAIDA) & (Lancamento.status == StatusLancamento.PAGO)),
        )
        .order_by(Lancamento.data, Lancamento.id)
    ).all()


def publicar_snapshots(db: Session, *, agora: datetime | None = None) -> dict:
    """Refaz todos os meses desde o primeiro snapshot/movimento elegível.

    Calcula primeiro todos os agregados e só então grava. Uma lacuna de
    mapeamento, portanto, não deixa metade dos meses atualizada.
    """
    instante = (agora or datetime.now(FUSO_PUBLICACAO)).astimezone(FUSO_PUBLICACAO)
    hoje = instante.date()
    corte = hoje
    movimentos = _movimentos_eligiveis(db, corte)
    primeiro_movimento = min((linha.data for linha in movimentos), default=None)
    primeiro_snapshot = db.scalar(select(func.min(SnapshotTransparencia.mes)))
    inicios = [d for d in (primeiro_movimento, primeiro_snapshot) if d is not None]
    if not inicios:
        return {"meses_processados": 0, "publicado_em": instante}

    inicio = _primeiro_dia(min(inicios))
    inicio_atual = _primeiro_dia(hoje)
    meses = []
    cursor = inicio
    while cursor <= inicio_atual:
        meses.append(cursor)
        cursor = _proximo_mes(cursor)

    categorias_sem_rotulo = {linha.categoria_id for linha in movimentos if not linha.rotulo_publico}
    if categorias_sem_rotulo:
        # Sem IDs, nomes internos ou payloads na mensagem; só o log privado do job
        # recebe os identificadores para que Administração corrija o mapeamento.
        raise MapeamentoPublicoAusente(categorias_sem_rotulo)

    acumulados = {mes: {} for mes in meses}
    for linha in movimentos:
        mes = _primeiro_dia(linha.data)
        if mes not in acumulados:
            continue
        grupo = acumulados[mes].setdefault(
            linha.rotulo_publico,
            {"rotuloPublico": linha.rotulo_publico, "entradas": Decimal("0"), "saidas": Decimal("0")},
        )
        campo = "entradas" if linha.tipo == TipoLancamento.ENTRADA else "saidas"
        grupo[campo] += Decimal(linha.valor)

    preparados = []
    for mes in meses:
        linhas = [
            {
                "rotuloPublico": registro["rotuloPublico"],
                "entradas": f'{registro["entradas"].quantize(CENTAVO):.2f}',
                "saidas": f'{registro["saidas"].quantize(CENTAVO):.2f}',
            }
            for _, registro in sorted(acumulados[mes].items())
        ]
        preparados.append((mes, linhas))

    for mes, dados in preparados:
        snapshot = db.get(SnapshotTransparencia, mes)
        if snapshot is None:
            snapshot = SnapshotTransparencia(mes=mes, gerado_em=instante, dados=dados)
            db.add(snapshot)
        else:
            snapshot.gerado_em = instante
            snapshot.dados = dados
    db.commit()
    return {"meses_processados": len(preparados), "publicado_em": instante}


def ler_publicacao(db: Session) -> dict:
    saida = []
    for snapshot in db.scalars(select(SnapshotTransparencia).order_by(SnapshotTransparencia.mes.desc())):
        categorias = snapshot.dados if isinstance(snapshot.dados, list) else []
        entradas = sum((Decimal(linha["entradas"]) for linha in categorias), Decimal("0"))
        saidas = sum((Decimal(linha["saidas"]) for linha in categorias), Decimal("0"))
        saida.append(
            {
                "mes": snapshot.mes,
                "gerado_em": snapshot.gerado_em,
                "entradas": entradas.quantize(CENTAVO),
                "saidas": saidas.quantize(CENTAVO),
                "saldo": (entradas - saidas).quantize(CENTAVO),
                "categorias": categorias,
            }
        )
    return {"meses": saida}

