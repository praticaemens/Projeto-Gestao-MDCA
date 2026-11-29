"""Consulta, consumo e gravação de orçamento por exercício/categoria."""

from datetime import date
from decimal import Decimal

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.erros import conflito, erro, invalido
from app.models.compartilhado import projeto as projeto_pessoas
from app.models.dominio import TipoCategoria, TipoLancamento
from app.models.financeiro import Categoria, Lancamento, Orcamento
from app.schemas.auth import UsuarioAutenticado
from app.services import auditoria
from app.services.acesso_projeto import aplicar_escopo, exigir_projeto

ZERO = Decimal("0.00")
STATUS_CONSUMO = ("Pago", "A pagar", "Vencido")


def consumo(db: Session, projeto_id: int, exercicio: int, categoria_id: int | None = None) -> Decimal:
    """Consumo anual civil; Aguardando NF, entradas e excluídos ficam fora."""
    inicio, fim = date(exercicio, 1, 1), date(exercicio, 12, 31)
    consulta = select(func.coalesce(func.sum(Lancamento.valor), 0)).where(
        Lancamento.projeto_id == projeto_id,
        Lancamento.tipo == TipoLancamento.SAIDA,
        Lancamento.status.in_(STATUS_CONSUMO),
        Lancamento.excluido_em.is_(None),
        Lancamento.data.between(inicio, fim),
    )
    if categoria_id is not None:
        consulta = consulta.where(Lancamento.categoria_id == categoria_id)
    return Decimal(db.scalar(consulta) or 0).quantize(Decimal("0.01"))


def _resumo(limite: Decimal | None, gasto: Decimal) -> tuple[Decimal | None, Decimal, str]:
    if limite is None:
        return None, ZERO, "sem_orcamento"
    saldo = limite - gasto
    excedente = max(gasto - limite, ZERO)
    if excedente > 0:
        estado = "excedido"
    elif gasto == 0:
        estado = "sem_movimento"
    else:
        estado = "normal"
    return saldo, excedente, estado


def listar(db: Session, usuario: UsuarioAutenticado, exercicio: int, projeto_id: int | None = None) -> list[dict]:
    if projeto_id is not None:
        exigir_projeto(usuario, projeto_id)

    # Incluir projetos inativos com histórico financeiro: o exercício anual
    # continua consultável após a desativação do projeto.
    projetos_q = select(projeto_pessoas.c.id, projeto_pessoas.c.nome)
    projetos_q = aplicar_escopo(projetos_q, projeto_pessoas.c.id, usuario)
    if projeto_id is not None:
        projetos_q = projetos_q.where(projeto_pessoas.c.id == projeto_id)
    projetos = db.execute(projetos_q.order_by(projeto_pessoas.c.nome, projeto_pessoas.c.id)).all()
    if not projetos:
        return []
    ids = [p.id for p in projetos]
    nomes = {p.id: p.nome for p in projetos}

    orcamentos = list(db.scalars(select(Orcamento).where(
        Orcamento.projeto_id.in_(ids), Orcamento.exercicio == exercicio,
    ).order_by(Orcamento.projeto_id, Orcamento.categoria_id.nulls_first(), Orcamento.id)))
    limites: dict[tuple[int, int | None], list[Orcamento]] = {}
    for row in orcamentos:
        limites.setdefault((row.projeto_id, row.categoria_id), []).append(row)

    categorias = list(db.scalars(select(Categoria).where(
        Categoria.tipo == TipoCategoria.SAIDA,
        Categoria.ativa.is_(True),
    ).order_by(Categoria.id)))
    todas_categorias = {c.id: c for c in db.scalars(select(Categoria).where(
        Categoria.tipo == TipoCategoria.SAIDA,
    ))}
    linhas: list[dict] = []
    for pid in ids:
        consumo_total = consumo(db, pid, exercicio)
        for categoria in categorias:
            gasto = consumo(db, pid, exercicio, categoria.id)
            rows = limites.get((pid, categoria.id), [])
            if not rows:
                saldo, excesso, estado = _resumo(None, gasto)
                linhas.append({
                    "id": None, "projeto_id": pid, "projeto": nomes[pid], "exercicio": exercicio,
                    "categoria_id": categoria.id, "categoria": categoria.nome, "legado": False,
                    "limite": None, "consumo": gasto, "saldo_disponivel": saldo,
                    "valor_excedente": excesso, "alerta_percentual": None, "estado": estado,
                })
            else:
                for row in rows:
                    limite = Decimal(row.valor_previsto)
                    saldo, excesso, estado = _resumo(limite, gasto)
                    linhas.append({
                        "id": row.id, "projeto_id": pid, "projeto": nomes[pid], "exercicio": exercicio,
                        "categoria_id": row.categoria_id, "categoria": (row.categoria.nome if row.categoria else None),
                        "legado": False, "limite": limite, "consumo": gasto,
                        "saldo_disponivel": saldo, "valor_excedente": excesso,
                        "alerta_percentual": row.alerta_percentual, "estado": estado,
                    })
        legado_rows = limites.get((pid, None), [])
        if legado_rows:
            limite = sum((Decimal(row.valor_previsto) for row in legado_rows), ZERO)
            saldo, excesso, _ = _resumo(limite, consumo_total)
            linhas.append({
                "id": None, "projeto_id": pid, "projeto": nomes[pid], "exercicio": exercicio,
                "categoria_id": None, "categoria": None, "legado": True,
                "ids_legados": [row.id for row in legado_rows], "limite": limite,
                "consumo": consumo_total, "saldo_disponivel": saldo, "valor_excedente": excesso,
                "alerta_percentual": None, "estado": "legado",
            })
    # Linhas vinculadas a categorias que depois foram inativadas continuam
    # consultáveis sem voltar a oferecer essas rubricas em novos cadastros.
    for (pid, categoria_id), rows in limites.items():
        if categoria_id is None or categoria_id in {c.id for c in categorias}:
            continue
        categoria = todas_categorias.get(categoria_id)
        gasto = consumo(db, pid, exercicio, categoria_id)
        for row in rows:
            limite = Decimal(row.valor_previsto)
            saldo, excesso, estado = _resumo(limite, gasto)
            linhas.append({
                "id": row.id, "projeto_id": pid, "projeto": nomes[pid], "exercicio": exercicio,
                "categoria_id": categoria_id, "categoria": categoria.nome if categoria else None,
                "legado": False, "limite": limite, "consumo": gasto, "saldo_disponivel": saldo,
                "valor_excedente": excesso, "alerta_percentual": row.alerta_percentual, "estado": estado,
            })
    return linhas


def criar(db: Session, dados: dict, usuario: UsuarioAutenticado) -> Orcamento:
    exigir_projeto(usuario, dados["projeto_id"], escrita=True)
    if db.scalar(select(projeto_pessoas.c.id).where(projeto_pessoas.c.id == dados["projeto_id"])) is None:
        raise invalido([{"campo": "projetoId", "erro": "Projeto não encontrado."}])
    categoria = db.get(Categoria, dados["categoria_id"])
    if categoria is None or not categoria.ativa or categoria.tipo != TipoCategoria.SAIDA:
        raise invalido([{"campo": "categoriaId", "erro": "Escolha uma categoria ativa de saída."}])
    row = Orcamento(**dados, criado_por=usuario.id)
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflito("orcamento_repetido", "Já existe limite para este projeto, exercício e categoria.") from None
    auditoria.registrar(db, usuario_id=usuario.id, acao="criar", entidade="orcamento", entidade_id=row.id,
                       depois=_foto(row))
    db.commit()
    return db.get(Orcamento, row.id)


def editar(db: Session, row: Orcamento, dados: dict, usuario: UsuarioAutenticado) -> Orcamento:
    exigir_projeto(usuario, row.projeto_id, escrita=True)
    antes = _foto(row)
    for key, value in dados.items():
        if value is not None:
            setattr(row, key, value)
    row.atualizado_em = func.now()
    db.flush()
    auditoria.registrar(db, usuario_id=usuario.id, acao="editar", entidade="orcamento", entidade_id=row.id,
                       antes=antes, depois=_foto(row))
    db.commit()
    return db.get(Orcamento, row.id)


def _foto(row: Orcamento) -> dict:
    return {"projeto_id": row.projeto_id, "exercicio": row.exercicio, "categoria_id": row.categoria_id,
            "valor_previsto": f"{row.valor_previsto:.2f}", "alerta_percentual": row.alerta_percentual,
            "observacoes": row.observacoes}


def _json_dinheiro(valor):
    if isinstance(valor, Decimal):
        return float(valor)
    if isinstance(valor, dict):
        return {chave: _json_dinheiro(item) for chave, item in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [_json_dinheiro(item) for item in valor]
    return valor


def avaliar(db: Session, projeto_id: int, categoria_id: int, exercicio: int, valor: Decimal) -> dict:
    if db.scalar(select(projeto_pessoas.c.id).where(projeto_pessoas.c.id == projeto_id)) is None:
        raise invalido([{"campo": "projetoId", "erro": "Projeto não encontrado."}])
    categoria = db.get(Categoria, categoria_id)
    if categoria is None or categoria.tipo != TipoCategoria.SAIDA or not categoria.ativa:
        raise invalido([{"campo": "categoriaId", "erro": "Escolha uma categoria ativa de saída."}])
    row = db.scalar(select(Orcamento).where(
        Orcamento.projeto_id == projeto_id, Orcamento.exercicio == exercicio,
        Orcamento.categoria_id == categoria_id,
    ))
    legado = list(db.scalars(select(Orcamento).where(
        Orcamento.projeto_id == projeto_id, Orcamento.exercicio == exercicio,
        Orcamento.categoria_id.is_(None),
    )))
    atual_categoria = consumo(db, projeto_id, exercicio, categoria_id)
    atual_projeto = consumo(db, projeto_id, exercicio)
    limites: list[dict] = []
    if row:
        limite_categoria = Decimal(row.valor_previsto)
        limites.append({
            "tipo": "categoria", "limite": limite_categoria,
            "consumo_atual": atual_categoria, "consumo_proposto": atual_categoria + valor,
            "excedente": max(atual_categoria + valor - limite_categoria, ZERO),
        })
    if legado:
        limite_projeto = sum((Decimal(item.valor_previsto) for item in legado), ZERO)
        limites.append({
            "tipo": "projeto_legado", "limite": limite_projeto,
            "consumo_atual": atual_projeto, "consumo_proposto": atual_projeto + valor,
            "excedente": max(atual_projeto + valor - limite_projeto, ZERO),
        })
    escolhido = next((item for item in limites if item["excedente"] > 0), None)
    if escolhido is None and limites:
        escolhido = next((item for item in limites if item["tipo"] == "categoria"), limites[0])
    limite = escolhido["limite"] if escolhido else None
    atual = escolhido["consumo_atual"] if escolhido else atual_categoria
    proposto = escolhido["consumo_proposto"] if escolhido else atual_categoria + valor
    excedente = escolhido["excedente"] if escolhido else ZERO
    return {
        "excede": any(item["excedente"] > 0 for item in limites),
        "limite": limite,
        "consumo_atual": atual,
        "consumo_proposto": proposto,
        "saldo_disponivel": (limite - atual) if limite is not None else None,
        "excedente": excedente,
        "requer_confirmacao": any(item["excedente"] > 0 for item in limites),
        "limites_aplicaveis": limites,
    }


def validar_excesso_lancamento(db: Session, dados: dict, *, confirmar_excesso: bool = False) -> None:
    """Bloqueia lançamentos de saída que ultrapassam limite sem confirmação.

    Compatível com nomes snake_case/camelCase usados pela API e aceita o
    valor assinado enviado pelo formulário.
    """
    tipo = dados.get("tipo")
    valor = Decimal(str(dados.get("valor", 0)))
    if tipo == TipoLancamento.ENTRADA or (tipo is None and valor >= 0):
        return
    status_lanc = str(dados.get("status", ""))
    if status_lanc not in STATUS_CONSUMO:
        return
    projeto_id = dados.get("projeto_id", dados.get("projetoId"))
    categoria_id = dados.get("categoria_id", dados.get("categoriaId"))
    categoria_nome = dados.get("rubrica")
    if categoria_id is None and categoria_nome:
        categoria_id = db.scalar(select(Categoria.id).where(func.lower(Categoria.nome) == str(categoria_nome).lower()))
    data_lanc = dados.get("data_iso", dados.get("dataISO"))
    if not projeto_id or not categoria_id or data_lanc is None:
        return
    # This is a pre-validation hook. Invalid launch fields must reach the
    # regular launch validator so its established errors (notably `rubrica`)
    # remain authoritative. Do not turn an invalid/inactive/non-output
    # category into a budget error.
    categoria = db.get(Categoria, int(categoria_id))
    if categoria is None or not categoria.ativa or categoria.tipo != TipoCategoria.SAIDA:
        return
    if db.scalar(select(projeto_pessoas.c.id).where(projeto_pessoas.c.id == int(projeto_id))) is None:
        return
    if isinstance(data_lanc, str):
        data_lanc = date.fromisoformat(data_lanc)
    resultado = avaliar(db, int(projeto_id), int(categoria_id), data_lanc.year, abs(valor))
    if resultado["requer_confirmacao"] and not confirmar_excesso:
        raise erro(
            status.HTTP_409_CONFLICT,
            "orcamento_excedido",
            "Este gasto ultrapassa o saldo disponível. Confirme o excedente para continuar.",
            [{"campo": "confirmarExcesso", **_json_dinheiro(resultado)}],
        )
