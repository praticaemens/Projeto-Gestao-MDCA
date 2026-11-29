"""Regras de inventario e patrimonio (E1: US 7 a US 12):

- calculo de valor total (quantidade * valor_unitario) e depreciacao linear;
- validacoes de categoria (`item`), projeto, ciclo, lancamento e responsavel;
- baixa com motivo obrigatorio preservando o historico (sem DELETE);
- calculo em tempo real do Patrimonio Total (saldos financeiros + itens ativos).
"""

from datetime import UTC, date, datetime
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, contains_eager

from app.core.erros import conflito, invalido, nao_encontrado
from app.models.compartilhado import ciclo as ciclo_pessoas
from app.models.compartilhado import usuario as usuario_pessoas
from app.models.dominio import (
    STATUS_CONCLUIDOS,
    STATUS_ITEM_ATIVOS,
    StatusItem,
    TipoCategoria,
    TipoItem,
)
from app.models.financeiro import Categoria, Item, Lancamento
from app.schemas.auth import UsuarioAutenticado
from app.schemas.item import ItemSaida, ResumoPatrimonio
from app.schemas.lancamento import ComprovanteSaida
from app.services import auditoria
from app.services.filtros import FiltroProjeto, escapar_like, valor_com_sinal
from app.services.projetos import projeto_existe

NAO_NULOS = {"tipo", "nome", "descricao", "categoria_id", "quantidade", "valor_unitario", "data_aquisicao", "status"}
CAMPOS_SIMPLES = (
    "nome", "descricao", "quantidade", "valor_unitario", "data_aquisicao",
    "numero_patrimonio", "localizacao", "valor_residual", "taxa_depreciacao_anual", "vida_util_meses",
)
CENTAVO = Decimal("0.01")


def base():
    return select(Item).join(Categoria, Categoria.id == Item.categoria_id).options(contains_eager(Item.categoria))


def valor_total(item: Item) -> Decimal:
    return (Decimal(item.valor_unitario) * item.quantidade).quantize(CENTAVO, rounding=ROUND_HALF_UP)


def valor_contabil_atual(item: Item, *, referencia: date | None = None) -> Decimal:
    """Valor contabil na data de referencia.

    Itens baixados ou extraviados valem zero no patrimonio ativo. Bens
    permanentes com taxa anual ou vida util sofrem depreciacao linear a partir
    de `data_aquisicao`, respeitando o piso de `valor_residual`.
    """
    if item.status not in STATUS_ITEM_ATIVOS:
        return Decimal("0.00")
    total = valor_total(item)
    if item.tipo != TipoItem.PERMANENTE or total == 0:
        return total

    ref = referencia or datetime.now(UTC).date()
    dias = max(0, (ref - item.data_aquisicao).days)
    residual_total = min(
        total,
        (Decimal(item.valor_residual or 0) * item.quantidade).quantize(CENTAVO, rounding=ROUND_HALF_UP),
    )

    if item.taxa_depreciacao_anual is not None and item.taxa_depreciacao_anual > 0:
        taxa_anual = Decimal(item.taxa_depreciacao_anual) / Decimal("100")
        depreciado = total * taxa_anual * (Decimal(dias) / Decimal("365"))
    elif item.vida_util_meses is not None and item.vida_util_meses > 0:
        vida_dias = Decimal(item.vida_util_meses) * Decimal("30.4375")
        fracao = min(Decimal("1"), Decimal(dias) / vida_dias)
        depreciado = (total - residual_total) * fracao
    else:
        return total

    atual = (total - depreciado).quantize(CENTAVO, rounding=ROUND_HALF_UP)
    return max(residual_total, atual)


def saida(item: Item, *, referencia: date | None = None) -> ItemSaida:
    comprovante = None
    if item.comprovante is not None:
        comprovante = ComprovanteSaida(
            nome=item.comprovante.nome,
            tipo=item.comprovante.tipo_mime,
            tamanho=item.comprovante.tamanho,
            enviado_em=item.comprovante.enviado_em,
            url=f"/api/v1/itens/{item.id}/comprovante",
        )
    return ItemSaida(
        id=item.id,
        tipo=item.tipo,
        nome=item.nome,
        descricao=item.descricao,
        categoria_id=item.categoria_id,
        categoria=item.categoria.nome,
        projeto_id=item.projeto_id,
        ciclo_id=item.ciclo_id,
        lancamento_id=item.lancamento_id,
        quantidade=item.quantidade,
        valor_unitario=item.valor_unitario,
        valor_total=valor_total(item),
        valor_contabil_atual=valor_contabil_atual(item, referencia=referencia),
        data_aquisicao=item.data_aquisicao,
        status=item.status,
        numero_patrimonio=item.numero_patrimonio,
        localizacao=item.localizacao,
        responsavel_id=item.responsavel_id,
        valor_residual=item.valor_residual,
        taxa_depreciacao_anual=item.taxa_depreciacao_anual,
        vida_util_meses=item.vida_util_meses,
        data_baixa=item.data_baixa,
        tipo_baixa=item.tipo_baixa,
        motivo_baixa=item.motivo_baixa,
        baixado_por=item.baixado_por,
        comprovante=comprovante,
        criado_em=item.criado_em,
        atualizado_em=item.atualizado_em,
    )


def obter(db: Session, item_id: int) -> Item:
    item = db.scalar(base().where(Item.id == item_id))
    if item is None:
        raise nao_encontrado("Item")
    return item


def aplicar_filtros(
    consulta,
    *,
    tipo: TipoItem | None = None,
    categoria_id: int | None = None,
    filtro_projeto: FiltroProjeto | None = None,
    status: StatusItem | None = None,
    busca: str | None = None,
):
    if tipo is not None:
        consulta = consulta.where(Item.tipo == tipo)
    if categoria_id is not None:
        consulta = consulta.where(Item.categoria_id == categoria_id)
    if filtro_projeto is not None:
        if filtro_projeto.geral:
            consulta = consulta.where(Item.projeto_id.is_(None))
        elif filtro_projeto.projeto_id is not None:
            consulta = consulta.where(Item.projeto_id == filtro_projeto.projeto_id)
        elif filtro_projeto.projetos_permitidos is not None:
            consulta = consulta.where(Item.projeto_id.in_(filtro_projeto.projetos_permitidos))
    if status is not None:
        consulta = consulta.where(Item.status == status)
    if busca:
        termo = f"%{escapar_like(busca)}%"
        consulta = consulta.where(
            or_(
                Item.nome.ilike(termo, escape="\\"),
                Item.descricao.ilike(termo, escape="\\"),
                Item.numero_patrimonio.ilike(termo, escape="\\"),
                Item.localizacao.ilike(termo, escape="\\"),
                Categoria.nome.ilike(termo, escape="\\"),
            )
        )
    return consulta


def _aplicar(db: Session, item: Item, dados: dict) -> None:
    erros: list[dict] = []

    def falha(campo: str, mensagem: str) -> None:
        erros.append({"campo": campo, "erro": mensagem})

    for campo in NAO_NULOS & {k for k, v in dados.items() if v is None}:
        falha(campo, "Campo obrigatorio.")
        dados.pop(campo)
    if erros:
        raise invalido(erros)

    if "tipo" in dados:
        item.tipo = dados["tipo"]

    if "categoria_id" in dados:
        categoria = db.get(Categoria, dados["categoria_id"])
        if categoria is None:
            falha("categoriaId", "Categoria nao encontrada.")
        elif not categoria.ativa and categoria.id != item.categoria_id:
            falha("categoriaId", "Esta categoria esta inativa.")
        elif categoria.tipo != TipoCategoria.ITEM:
            falha("categoriaId", "Escolha uma categoria do tipo 'item'.")
        else:
            item.categoria = categoria
            item.categoria_id = categoria.id

    if "status" in dados:
        if dados["status"] == StatusItem.BAIXADO:
            falha("status", "Use a rota de baixa para registrar o descarte ou doacao do item.")
        else:
            item.status = dados["status"]

    if "projeto_id" in dados:
        projeto_id = dados["projeto_id"]
        if projeto_id is not None and not projeto_existe(db, projeto_id):
            falha("projetoId", "Projeto nao encontrado.")
        else:
            item.projeto_id = projeto_id

    if "ciclo_id" in dados:
        item.ciclo_id = dados["ciclo_id"]
    if item.ciclo_id is not None:
        projeto_do_ciclo = db.scalar(
            select(ciclo_pessoas.c.projeto_id).where(ciclo_pessoas.c.id == item.ciclo_id)
        )
        if projeto_do_ciclo is None:
            falha("cicloId", "Ciclo nao encontrado.")
        elif projeto_do_ciclo != item.projeto_id:
            falha("cicloId", "Selecione um ciclo do projeto do item.")

    if "lancamento_id" in dados:
        lancamento_id = dados["lancamento_id"]
        if lancamento_id is not None:
            lanc_ok = db.scalar(
                select(Lancamento.id).where(Lancamento.id == lancamento_id, Lancamento.excluido_em.is_(None))
            )
            if lanc_ok is None:
                falha("lancamentoId", "Lancamento nao encontrado.")
            else:
                item.lancamento_id = lancamento_id
        else:
            item.lancamento_id = None

    if "responsavel_id" in dados:
        responsavel_id = dados["responsavel_id"]
        if responsavel_id is not None:
            existe = db.scalar(select(usuario_pessoas.c.id).where(usuario_pessoas.c.id == responsavel_id))
            if existe is None:
                falha("responsavelId", "Responsavel nao encontrado.")
            else:
                item.responsavel_id = responsavel_id
        else:
            item.responsavel_id = None

    for campo in CAMPOS_SIMPLES:
        if campo in dados:
            setattr(item, campo, dados[campo])

    if item.valor_residual is not None and item.valor_unitario is not None:
        if Decimal(item.valor_residual) > Decimal(item.valor_unitario):
            falha("valorResidual", "Valor residual nao pode superar o valor unitario.")

    if erros:
        raise invalido(erros)


def _salvar_com_patrimonio_unico(db: Session) -> None:
    try:
        db.flush()
    except IntegrityError as erro:
        db.rollback()
        if "numero_patrimonio" in str(erro.orig):
            raise conflito("numero_patrimonio_repetido", "Ja existe um item com este numero de patrimonio.") from None
        raise


def criar(db: Session, dados: dict, usuario: UsuarioAutenticado) -> Item:
    item = Item(criado_por=usuario.id, descricao="")
    _aplicar(db, item, dados)
    db.add(item)
    _salvar_com_patrimonio_unico(db)
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="criar", entidade="item",
        entidade_id=item.id, depois=auditoria.foto_item(item),
    )
    db.commit()
    return obter(db, item.id)


def editar(db: Session, item: Item, dados: dict, usuario: UsuarioAutenticado) -> Item:
    if item.status == StatusItem.BAIXADO:
        raise conflito("item_ja_baixado", "Item baixado nao pode ser editado.")
    antes = auditoria.foto_item(item)
    _aplicar(db, item, dados)
    item.atualizado_em = func.now()
    _salvar_com_patrimonio_unico(db)
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="editar", entidade="item",
        entidade_id=item.id, antes=antes, depois=auditoria.foto_item(item),
    )
    db.commit()
    return obter(db, item.id)


def baixar(db: Session, item: Item, dados: dict, usuario: UsuarioAutenticado) -> Item:
    if item.status == StatusItem.BAIXADO:
        raise conflito("item_ja_baixado", "Este item ja foi baixado.")
    antes = auditoria.foto_item(item)
    item.status = StatusItem.BAIXADO
    item.tipo_baixa = dados["tipo_baixa"]
    item.motivo_baixa = dados["motivo_baixa"]
    item.data_baixa = dados.get("data_baixa") or datetime.now(UTC).date()
    item.baixado_por = usuario.id
    item.atualizado_em = func.now()
    db.flush()
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="baixar", entidade="item",
        entidade_id=item.id, antes=antes, depois=auditoria.foto_item(item),
    )
    db.commit()
    return obter(db, item.id)


def resumo_patrimonio(
    db: Session, filtro_projeto: FiltroProjeto, *, referencia: date | None = None
) -> ResumoPatrimonio:
    lanc_q = select(func.coalesce(func.sum(valor_com_sinal()), 0)).where(
        Lancamento.excluido_em.is_(None),
        Lancamento.status.in_(STATUS_CONCLUIDOS),
    )
    if filtro_projeto.geral:
        lanc_q = lanc_q.where(Lancamento.projeto_id.is_(None))
    elif filtro_projeto.projeto_id is not None:
        lanc_q = lanc_q.where(Lancamento.projeto_id == filtro_projeto.projeto_id)
    elif filtro_projeto.projetos_permitidos is not None:
        lanc_q = lanc_q.where(Lancamento.projeto_id.in_(filtro_projeto.projetos_permitidos))
    saldo_contas = Decimal(db.scalar(lanc_q) or 0).quantize(CENTAVO, rounding=ROUND_HALF_UP)

    itens = list(db.scalars(aplicar_filtros(base(), filtro_projeto=filtro_projeto)))
    consumo = Decimal("0.00")
    perm_aquisicao = Decimal("0.00")
    perm_contabil = Decimal("0.00")
    ativos = 0
    baixados = 0

    for item in itens:
        if item.status in STATUS_ITEM_ATIVOS:
            ativos += 1
            if item.tipo == TipoItem.CONSUMO:
                consumo += valor_total(item)
            else:
                perm_aquisicao += valor_total(item)
                perm_contabil += valor_contabil_atual(item, referencia=referencia)
        else:
            baixados += 1

    inventario_ativo = (consumo + perm_contabil).quantize(CENTAVO, rounding=ROUND_HALF_UP)
    return ResumoPatrimonio(
        saldo_contas=saldo_contas,
        valor_itens_consumo=consumo.quantize(CENTAVO, rounding=ROUND_HALF_UP),
        valor_itens_permanentes_aquisicao=perm_aquisicao.quantize(CENTAVO, rounding=ROUND_HALF_UP),
        valor_itens_permanentes_contabil=perm_contabil.quantize(CENTAVO, rounding=ROUND_HALF_UP),
        valor_inventario_ativo=inventario_ativo,
        patrimonio_total=(saldo_contas + inventario_ativo).quantize(CENTAVO, rounding=ROUND_HALF_UP),
        itens_ativos=ativos,
        itens_baixados=baixados,
    )
