"""Regras de lancamento — as mesmas validacoes de `NovoLancamentoModal` e
`SidePanelLancamento`, agora valendo no servidor:

- valor maior que zero (o sinal vem do tipo);
- categoria existente, ativa e do mesmo tipo do lancamento;
- status valido para o tipo; "A pagar"/"A receber" exigem vencimento;
- projeto existente e obrigatorio;
- ciclo, quando informado, do MESMO projeto do lancamento;
- conta ativa e vinculada ao MESMO projeto do lancamento;
- descricao vazia vira "Despesa — <categoria>" / "Entrada — <categoria>".
"""

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager

from app.core.erros import invalido, nao_encontrado
from app.models.compartilhado import ciclo as ciclo_pessoas
from app.models.dominio import STATUS_PENDENTES, STATUS_POR_TIPO, TipoLancamento
from app.models.financeiro import Categoria, ContaFinanceira, Lancamento
from app.schemas.auth import UsuarioAutenticado
from app.schemas.lancamento import ComprovanteSaida, LancamentoSaida
from app.services import auditoria
from app.services.projetos import projeto_existe

# Campos que a edicao parcial nao aceita como `null`.
NAO_NULOS = {
    "tipo", "valor", "data_iso", "descricao", "rubrica", "status",
    "conta_financeira_id", "forma_pagamento", "contato", "observacoes",
    "doador_anonimo",
    "tipo_doador",
}

# Nome na API (o da tela) -> coluna. O SQL do Supabase chama `contato` de
# `contato_nome`; a tela continua mandando e recebendo `contato`.
CAMPOS_SIMPLES = {
    "fonte_recurso": "fonte_recurso",
    "forma_pagamento": "forma_pagamento",
    "contato": "contato_nome",
    "contato_documento": "contato_documento",
    "doador_anonimo": "doador_anonimo",
    "tipo_doador": "tipo_doador",
    "observacoes": "observacoes",
}


def base():
    """Lancamento com categoria e conta no mesmo JOIN que os filtros usam."""
    return (
        select(Lancamento)
        .join(Categoria, Categoria.id == Lancamento.categoria_id)
        .join(ContaFinanceira, ContaFinanceira.id == Lancamento.conta_financeira_id)
        .options(contains_eager(Lancamento.categoria), contains_eager(Lancamento.conta))
    )


def com_sinal(lanc: Lancamento) -> Decimal:
    return lanc.valor if lanc.tipo == TipoLancamento.ENTRADA else -lanc.valor


def e_anonimo(lanc: Lancamento) -> bool:
    """Anonimato de doador, lido das duas marcacoes. `doador_anonimo` e a flag
    antiga e `tipo_doador == "anonimo"` a nova; `_aplicar` alinha as duas ao
    gravar, mas registro antigo pode ter so uma. Na duvida, esconde."""
    return bool(lanc.doador_anonimo) or lanc.tipo_doador == "anonimo"


def saida(lanc: Lancamento) -> LancamentoSaida:
    comprovante = None
    if lanc.comprovante is not None:
        comprovante = ComprovanteSaida(
            nome=lanc.comprovante.nome,
            tipo=lanc.comprovante.tipo_mime,
            tamanho=lanc.comprovante.tamanho,
            enviado_em=lanc.comprovante.enviado_em,
            url=f"/api/v1/lancamentos/{lanc.id}/comprovante",
        )
    return LancamentoSaida(
        id=lanc.id,
        tipo=lanc.tipo,
        valor=com_sinal(lanc),
        data=lanc.data.strftime("%d/%m"),
        data_iso=lanc.data,
        vencimento_iso=lanc.vencimento,
        descricao=lanc.descricao,
        rubrica=lanc.categoria.nome,
        categoria_id=lanc.categoria_id,
        status=lanc.status,
        nf_pendente=lanc.tipo == TipoLancamento.SAIDA and lanc.comprovante is None,
        projeto_id=lanc.projeto_id,
        ciclo_id=lanc.ciclo_id,
        conta_financeira_id=lanc.conta_financeira_id,
        conta=lanc.conta.nome,
        fonte_recurso=lanc.fonte_recurso if lanc.tipo == TipoLancamento.ENTRADA else None,
        forma_pagamento=lanc.forma_pagamento,
        # O anonimato prevalece para todos os papeis (`docs/API.md`). Sem isto
        # `GET /lancamentos?fonte=Doações` devolve o nome que `/doacoes`
        # esconde — a promessa feita a quem doou no anonimato cai por um
        # caminho alternativo. A exportacao CSV ja mascarava; a lista nao.
        contato="" if e_anonimo(lanc) else lanc.contato_nome,
        contato_documento=None if e_anonimo(lanc) else lanc.contato_documento,
        doador_anonimo=lanc.doador_anonimo,
        tipo_doador=lanc.tipo_doador,
        observacoes=lanc.observacoes,
        comprovante=comprovante,
        criado_em=lanc.criado_em,
        atualizado_em=lanc.atualizado_em,
    )


def obter(db: Session, lancamento_id: int, *, excluido: bool = False) -> Lancamento:
    condicao = Lancamento.excluido_em.is_not(None) if excluido else Lancamento.excluido_em.is_(None)
    lanc = db.scalar(base().where(Lancamento.id == lancamento_id, condicao))
    if lanc is None:
        raise nao_encontrado("Lancamento excluido" if excluido else "Lancamento")
    return lanc


def _aplicar(db: Session, lanc: Lancamento, dados: dict, *, criando: bool) -> None:
    erros: list[dict] = []

    def falha(campo: str, mensagem: str) -> None:
        erros.append({"campo": campo, "erro": mensagem})

    for campo in NAO_NULOS & {k for k, v in dados.items() if v is None}:
        falha(campo, "Campo obrigatorio.")
        dados.pop(campo)
    if erros:
        raise invalido(erros)

    # tipo e valor: o sinal do valor decide o tipo quando o tipo nao vem.
    tipo_anterior = lanc.tipo
    if "valor" in dados:
        valor: Decimal = dados["valor"]
        if valor == 0:
            falha("valor", "Informe um valor maior que zero.")
        else:
            lanc.valor = abs(valor)
            if "tipo" not in dados:
                lanc.tipo = TipoLancamento.ENTRADA if valor > 0 else TipoLancamento.SAIDA
    if "tipo" in dados:
        lanc.tipo = dados["tipo"]
    tipo = TipoLancamento(lanc.tipo) if lanc.tipo else None

    # categoria (a tela chama de "rubrica" e manda o nome)
    if "rubrica" in dados:
        categoria = db.scalar(
            select(Categoria).where(func.lower(Categoria.nome) == dados["rubrica"].lower())
        )
        if categoria is None:
            falha("rubrica", "Categoria nao encontrada.")
        elif not categoria.ativa and categoria.id != lanc.categoria_id:
            falha("rubrica", "Esta categoria esta inativa.")
        elif tipo and categoria.tipo != tipo:
            falha("rubrica", f"Esta categoria e de {'entrada' if categoria.tipo == 'entrada' else 'saida'}.")
        else:
            lanc.categoria = categoria
            lanc.categoria_id = categoria.id
    elif tipo and tipo != tipo_anterior and lanc.categoria is not None and lanc.categoria.tipo != tipo:
        falha("rubrica", "Escolha uma categoria do novo tipo.")

    # status e datas
    if "status" in dados:
        lanc.status = dados["status"]
    if tipo and lanc.status and lanc.status not in STATUS_POR_TIPO[tipo]:
        falha("status", "Status invalido para este tipo de lancamento.")
    if "data_iso" in dados:
        lanc.data = dados["data_iso"]
    if "vencimento_iso" in dados:
        lanc.vencimento = dados["vencimento_iso"]
    if lanc.status in STATUS_PENDENTES and lanc.vencimento is None:
        falha("vencimentoISO", "Informe a data de vencimento.")

    # projeto e conta
    if "projeto_id" in dados:
        projeto_id = dados["projeto_id"]
        if projeto_id is None:
            falha("projetoId", "Projeto obrigatorio.")
        elif not projeto_existe(db, projeto_id):
            falha("projetoId", "Projeto nao encontrado.")
        else:
            lanc.projeto_id = projeto_id
    elif criando:
        falha("projetoId", "Projeto obrigatorio.")
    if "conta_financeira_id" in dados:
        conta = db.get(ContaFinanceira, dados["conta_financeira_id"])
        if conta is None:
            falha("contaFinanceiraId", "Conta financeira nao encontrada.")
        elif not conta.ativa and conta.id != lanc.conta_financeira_id:
            falha("contaFinanceiraId", "Esta conta esta inativa.")
        else:
            lanc.conta = conta
            lanc.conta_financeira_id = conta.id
    if lanc.conta is not None and lanc.conta.projeto_id != lanc.projeto_id:
        falha("contaFinanceiraId", "Selecione uma conta vinculada ao projeto.")

    # ciclo (opcional): tem de ser do projeto do lancamento. Trocar o projeto
    # sem trocar o ciclo tambem e recusado.
    if "ciclo_id" in dados:
        lanc.ciclo_id = dados["ciclo_id"]
    if lanc.ciclo_id is not None:
        projeto_do_ciclo = db.scalar(
            select(ciclo_pessoas.c.projeto_id).where(ciclo_pessoas.c.id == lanc.ciclo_id)
        )
        if projeto_do_ciclo is None:
            falha("cicloId", "Ciclo nao encontrado.")
        elif projeto_do_ciclo != lanc.projeto_id:
            falha("cicloId", "Selecione um ciclo do projeto do lancamento.")

    for campo, coluna in CAMPOS_SIMPLES.items():
        if campo in dados:
            setattr(lanc, coluna, dados[campo])

    # Compatibilidade segura com a flag antiga e com o novo tipo explícito:
    # qualquer uma das duas marcações de anonimato mantém ambas alinhadas.
    if lanc.doador_anonimo or lanc.tipo_doador == "anonimo":
        lanc.doador_anonimo = True
        lanc.tipo_doador = "anonimo"

    fonte = lanc.fonte_recurso
    if tipo == TipoLancamento.ENTRADA and fonte is None:
        falha("fonteRecurso", "Informe a fonte de recursos da entrada.")
    if tipo == TipoLancamento.SAIDA and "fonte_recurso" in dados and fonte is not None:
        falha("fonteRecurso", "Fonte de recursos so se aplica a entradas.")

    if "descricao" in dados:
        lanc.descricao = dados["descricao"]
    if not lanc.descricao and lanc.categoria is not None and tipo:
        lanc.descricao = f"{'Despesa' if tipo == TipoLancamento.SAIDA else 'Entrada'} — {lanc.categoria.nome}"

    if erros:
        raise invalido(erros)


def criar(
    db: Session,
    dados: dict,
    usuario: UsuarioAutenticado,
    *,
    aprovado_por: int | None = None,
    commitar: bool = True,
) -> Lancamento:
    """`commitar=False`: quem chama fecha a transacao (aprovar pedido de verba
    grava o pedido e o lancamento juntos, ou nenhum dos dois)."""
    confirmar_excesso = dados.pop("confirmar_excesso", False)
    # Import local para manter o serviço de orçamento dependente apenas do
    # contrato público do lançamento e evitar ciclo de importação.
    from app.services.orcamentos import validar_excesso_lancamento

    validar_excesso_lancamento(db, dados, confirmar_excesso=confirmar_excesso)
    lanc = Lancamento(
        criado_por=usuario.id, aprovado_por=aprovado_por, contato_nome="", observacoes="", doador_anonimo=False
    )
    _aplicar(db, lanc, dados, criando=True)
    db.add(lanc)
    db.flush()
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="criar", entidade="lancamento",
        entidade_id=lanc.id, depois=auditoria.foto_lancamento(lanc),
    )
    if not commitar:
        return lanc
    db.commit()
    return obter(db, lanc.id)


def editar(db: Session, lanc: Lancamento, dados: dict, usuario: UsuarioAutenticado) -> Lancamento:
    antes = auditoria.foto_lancamento(lanc)
    _aplicar(db, lanc, dados, criando=False)
    lanc.atualizado_em = func.now()
    db.flush()
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="editar", entidade="lancamento",
        entidade_id=lanc.id, antes=antes, depois=auditoria.foto_lancamento(lanc),
    )
    db.commit()
    return obter(db, lanc.id)


def excluir(db: Session, lanc: Lancamento, usuario: UsuarioAutenticado) -> None:
    antes = auditoria.foto_lancamento(lanc)
    lanc.excluido_em = func.now()
    db.flush()
    depois = auditoria.foto_lancamento(lanc)
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="excluir", entidade="lancamento",
        entidade_id=lanc.id, antes=antes, depois=depois,
    )
    db.commit()


def restaurar(db: Session, lanc: Lancamento, usuario: UsuarioAutenticado) -> Lancamento:
    antes = auditoria.foto_lancamento(lanc)
    lanc.excluido_em = None
    lanc.atualizado_em = func.now()
    db.flush()
    auditoria.registrar(
        db, usuario_id=usuario.id, acao="restaurar", entidade="lancamento",
        entidade_id=lanc.id, antes=antes, depois=auditoria.foto_lancamento(lanc),
    )
    db.commit()
    return obter(db, lanc.id)
