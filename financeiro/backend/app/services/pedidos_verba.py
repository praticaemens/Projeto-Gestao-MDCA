"""Pedido de verba: quem trabalha no projeto pede, o perfil financeiro decide
(docs/PEDIDOS_DE_VERBA.md).

Quem ve o que:

- `aprovar_verba` (admin, tesouraria, diretoria): todos os pedidos;
- quem so pede (coordenacao, educador, psicologo): os pedidos dos projetos de
  que e membro em `projeto_membro` — resolvido a cada requisicao, entao tirar
  a pessoa do projeto vale no clique seguinte.

Fora do recorte e 404, nao 403: "existe, mas nao e seu" ja entrega dado.

Aprovar grava o pedido e cria o lancamento de saida `A pagar` na MESMA
transacao (`lancamentos.criar(commitar=False)`), com `aprovado_por`. Se o
lancamento for recusado (conta de outro projeto, orcamento excedido sem
confirmacao...), o pedido continua pendente.
"""

from datetime import UTC, date, datetime
from decimal import Decimal

from fastapi import status
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.erros import conflito, erro, invalido, nao_encontrado
from app.models.compartilhado import ciclo as ciclo_pessoas
from app.models.compartilhado import projeto as projeto_pessoas
from app.models.compartilhado import usuario as usuario_pessoas
from app.models.dominio import StatusLancamento, StatusPedidoVerba, TipoCategoria, TipoLancamento
from app.models.financeiro import Categoria, ContaFinanceira, PedidoVerba
from app.schemas.auth import UsuarioAutenticado
from app.services import auditoria, lancamentos
from app.services.acesso_projeto import exigir_projeto

CAMPOS_DA_FOTO = (
    "projeto_id", "ciclo_id", "categoria_id", "descricao", "justificativa", "valor",
    "necessario_ate", "fornecedor", "status", "solicitante_id", "decidido_por",
    "decidido_em", "motivo_decisao", "lancamento_id",
)


def ve_todos(usuario: UsuarioAutenticado) -> bool:
    return usuario.permissoes.aprovar_verba


def consulta_visivel(usuario: UsuarioAutenticado) -> Select:
    consulta = select(PedidoVerba)
    if ve_todos(usuario):
        return consulta
    return consulta.where(PedidoVerba.projeto_id.in_(usuario.projetos_membro_ids))


def _foto(pedido: PedidoVerba) -> dict:
    return {c: auditoria._json(getattr(pedido, c)) for c in CAMPOS_DA_FOTO}


def _auditar(db: Session, usuario: UsuarioAutenticado, acao: str, pedido: PedidoVerba, antes: dict | None):
    auditoria.registrar(
        db, usuario_id=usuario.id, acao=acao, entidade="pedido_verba",
        entidade_id=pedido.id, antes=antes, depois=_foto(pedido),
    )


def obter_visivel(db: Session, usuario: UsuarioAutenticado, pedido_id: int, *, travar: bool = False) -> PedidoVerba:
    consulta = consulta_visivel(usuario).where(PedidoVerba.id == pedido_id)
    if travar:
        # Duas aprovacoes simultaneas do mesmo pedido gerariam dois
        # lancamentos; a segunda espera a primeira e ve o pedido ja decidido.
        consulta = consulta.with_for_update(of=PedidoVerba)
    pedido = db.scalars(consulta).unique().one_or_none()
    if pedido is None:
        raise nao_encontrado("Pedido de verba")
    return pedido


def _exigir_pendente(pedido: PedidoVerba) -> None:
    if pedido.status != StatusPedidoVerba.PENDENTE:
        raise conflito("pedido_ja_decidido", f"Este pedido ja esta {pedido.status}.")


# ------------------------------------------------------------------ leitura
def listar(
    db: Session,
    usuario: UsuarioAutenticado,
    *,
    status_: StatusPedidoVerba | None,
    projeto_id: int | None,
    meus: bool,
    pagina: int,
    tamanho: int,
) -> dict:
    base = consulta_visivel(usuario)
    if projeto_id is not None:
        base = base.where(PedidoVerba.projeto_id == projeto_id)
    if meus:
        base = base.where(PedidoVerba.solicitante_id == usuario.id)

    por_status = dict.fromkeys((s.value for s in StatusPedidoVerba), 0)
    # Contagem sobre as colunas da propria subconsulta (a do modelo faria
    # produto cartesiano com ela).
    sub = base.subquery()
    contagem = select(sub.c.status, func.count()).group_by(sub.c.status)
    for situacao, n in db.execute(contagem).all():
        por_status[situacao] = n

    filtrada = base.where(PedidoVerba.status == status_) if status_ else base
    total = db.scalar(select(func.count()).select_from(filtrada.subquery())) or 0
    # Pendentes primeiro (a fila de trabalho de quem aprova); depois, mais
    # recente primeiro.
    pedidos = db.scalars(
        filtrada.order_by(
            (PedidoVerba.status != StatusPedidoVerba.PENDENTE), PedidoVerba.criado_em.desc(), PedidoVerba.id.desc()
        )
        .limit(tamanho)
        .offset((pagina - 1) * tamanho)
    ).unique().all()
    return {
        "itens": saidas(db, pedidos),
        "total": total,
        "pagina": pagina,
        "tamanho": tamanho,
        "por_status": por_status,
    }


def saidas(db: Session, pedidos: list[PedidoVerba]) -> list[dict]:
    if not pedidos:
        return []
    projetos = dict(
        db.execute(
            select(projeto_pessoas.c.id, projeto_pessoas.c.nome).where(
                projeto_pessoas.c.id.in_({p.projeto_id for p in pedidos})
            )
        ).all()
    )
    ids_pessoas = {p.solicitante_id for p in pedidos} | {p.decidido_por for p in pedidos if p.decidido_por}
    pessoas = dict(
        db.execute(
            select(usuario_pessoas.c.id, usuario_pessoas.c.nome).where(usuario_pessoas.c.id.in_(ids_pessoas))
        ).all()
    )
    return [_saida(p, projetos, pessoas) for p in pedidos]


def saida(db: Session, pedido: PedidoVerba) -> dict:
    return saidas(db, [pedido])[0]


def _saida(pedido: PedidoVerba, projetos: dict, pessoas: dict) -> dict:
    lanc = pedido.lancamento
    if lanc is None:
        situacao, valor_aprovado = None, None
    elif lanc.excluido_em is not None:
        situacao, valor_aprovado = "Lançamento excluído", Decimal(lanc.valor)
    else:
        situacao, valor_aprovado = lanc.status, Decimal(lanc.valor)
    return {
        "id": pedido.id,
        "projeto_id": pedido.projeto_id,
        "projeto": projetos.get(pedido.projeto_id, ""),
        "ciclo_id": pedido.ciclo_id,
        "categoria_id": pedido.categoria_id,
        "categoria": pedido.categoria.nome,
        "descricao": pedido.descricao,
        "justificativa": pedido.justificativa,
        "valor": pedido.valor,
        "necessario_ate": pedido.necessario_ate,
        "fornecedor": pedido.fornecedor,
        "status": pedido.status,
        "solicitante_id": pedido.solicitante_id,
        "solicitante": pessoas.get(pedido.solicitante_id, ""),
        "decidido_por_id": pedido.decidido_por,
        "decidido_por": pessoas.get(pedido.decidido_por) if pedido.decidido_por else None,
        "decidido_em": pedido.decidido_em,
        "motivo_decisao": pedido.motivo_decisao,
        "lancamento_id": pedido.lancamento_id,
        "situacao_pagamento": situacao,
        "valor_aprovado": valor_aprovado,
        "criado_em": pedido.criado_em,
        "atualizado_em": pedido.atualizado_em,
    }


# ------------------------------------------------------------------ escrita
def criar(db: Session, usuario: UsuarioAutenticado, dados: dict) -> PedidoVerba:
    projeto_id = dados["projeto_id"]
    # Pede-se para projeto em que se trabalha. Admin pede para qualquer um.
    if "admin" not in usuario.papeis and projeto_id not in usuario.projetos_membro_ids:
        raise erro(
            status.HTTP_403_FORBIDDEN,
            "projeto_sem_acesso",
            "Voce so pode pedir verba para projetos de que e membro.",
        )
    erros: list[dict] = []
    ativo = db.scalar(select(projeto_pessoas.c.ativo).where(projeto_pessoas.c.id == projeto_id))
    if ativo is None:
        erros.append({"campo": "projetoId", "erro": "Projeto nao encontrado."})
    elif not ativo:
        erros.append({"campo": "projetoId", "erro": "Projeto inativo."})
    if dados.get("ciclo_id") is not None:
        do_ciclo = db.scalar(select(ciclo_pessoas.c.projeto_id).where(ciclo_pessoas.c.id == dados["ciclo_id"]))
        if do_ciclo is None:
            erros.append({"campo": "cicloId", "erro": "Ciclo nao encontrado."})
        elif do_ciclo != projeto_id:
            erros.append({"campo": "cicloId", "erro": "Selecione um ciclo do projeto do pedido."})
    categoria = db.get(Categoria, dados["categoria_id"])
    if categoria is None or categoria.tipo != TipoCategoria.SAIDA or not categoria.ativa:
        erros.append({"campo": "categoriaId", "erro": "Escolha uma categoria ativa de saida."})
    if dados.get("necessario_ate") is not None and dados["necessario_ate"] < date.today():
        erros.append({"campo": "necessarioAte", "erro": "A data de necessidade ja passou."})
    if erros:
        raise invalido(erros)

    pedido = PedidoVerba(
        solicitante_id=usuario.id, status=StatusPedidoVerba.PENDENTE, **dados
    )
    db.add(pedido)
    db.flush()
    _auditar(db, usuario, "criar", pedido, None)
    db.commit()
    return obter_visivel(db, usuario, pedido.id)


def _decidir(pedido: PedidoVerba, usuario: UsuarioAutenticado, situacao: StatusPedidoVerba, motivo: str | None):
    pedido.status = situacao
    pedido.decidido_por = usuario.id
    pedido.decidido_em = datetime.now(UTC)
    pedido.motivo_decisao = motivo or None
    pedido.atualizado_em = func.now()


def cancelar(db: Session, usuario: UsuarioAutenticado, pedido_id: int, motivo: str) -> PedidoVerba:
    pedido = obter_visivel(db, usuario, pedido_id, travar=True)
    if pedido.solicitante_id != usuario.id and "admin" not in usuario.papeis:
        raise erro(status.HTTP_403_FORBIDDEN, "sem_permissao", "So quem pediu pode cancelar o pedido.")
    _exigir_pendente(pedido)
    antes = _foto(pedido)
    _decidir(pedido, usuario, StatusPedidoVerba.CANCELADO, motivo)
    db.flush()
    _auditar(db, usuario, "cancelar", pedido, antes)
    db.commit()
    db.refresh(pedido)
    return pedido


def rejeitar(db: Session, usuario: UsuarioAutenticado, pedido_id: int, motivo: str) -> PedidoVerba:
    if not motivo:
        raise invalido([{"campo": "motivo", "erro": "Informe o motivo da rejeicao."}])
    pedido = obter_visivel(db, usuario, pedido_id, travar=True)
    _exigir_pendente(pedido)
    _exigir_outra_pessoa(pedido, usuario)
    antes = _foto(pedido)
    _decidir(pedido, usuario, StatusPedidoVerba.REJEITADO, motivo)
    db.flush()
    _auditar(db, usuario, "rejeitar", pedido, antes)
    db.commit()
    db.refresh(pedido)
    return pedido


def _exigir_outra_pessoa(pedido: PedidoVerba, usuario: UsuarioAutenticado) -> None:
    """Segregacao de funcoes: quem pede nao decide o proprio pedido — nem o
    admin, que pode pedir e aprovar."""
    if pedido.solicitante_id == usuario.id:
        raise conflito("autoaprovacao", "Quem fez o pedido nao pode decidi-lo. Peca a outra pessoa do financeiro.")


def aprovar(db: Session, usuario: UsuarioAutenticado, pedido_id: int, dados: dict) -> PedidoVerba:
    pedido = obter_visivel(db, usuario, pedido_id, travar=True)
    _exigir_pendente(pedido)
    _exigir_outra_pessoa(pedido, usuario)
    # Aprovar GRAVA no livro: a aprovacao cria uma saida. Entao vale aqui a
    # mesma autorizacao de escrita do `POST /lancamentos`
    # (`routers/lancamentos.py::criar`), que este caminho nao herda por
    # chamar `lancamentos.criar` direto, sem passar pela rota.
    #
    # Sem isto a `diretoria` ganhava um caminho lateral para lancar saida em
    # qualquer projeto, com valor e conta livres: ela tem `aprovar_verba` em
    # `permissoes.py`, mas `lancar=False` e escrita negada em
    # `acesso_projeto._escopo_global`. O contrato e o `docs/API.md` dizem que
    # diretoria le e nao grava.
    #
    # `rejeitar` nao precisa disto: recusar nao escreve no livro.
    #
    # Se o time do financeiro quiser mesmo que a diretoria aprove, o lugar de
    # decidir e `permissoes.py`/`acesso_projeto.py` — nao a ausencia de uma
    # verificacao aqui.
    exigir_projeto(usuario, pedido.projeto_id, escrita=True)
    conta = db.get(ContaFinanceira, dados["conta_financeira_id"])
    if conta is not None:
        exigir_projeto(usuario, conta.projeto_id, escrita=True)
    # Projeto desativado no modulo pessoas depois do pedido: nao vira gasto
    # novo. O pedido continua podendo ser rejeitado (ou cancelado).
    if not db.scalar(select(projeto_pessoas.c.ativo).where(projeto_pessoas.c.id == pedido.projeto_id)):
        raise conflito("projeto_inativo", "O projeto deste pedido foi desativado. Rejeite o pedido com o motivo.")
    antes = _foto(pedido)

    observacoes = f"Pedido de verba #{pedido.id}"
    if dados.get("observacoes"):
        observacoes += f" — {dados['observacoes']}"
    lanc = lancamentos.criar(
        db,
        {
            "tipo": TipoLancamento.SAIDA,
            "valor": dados.get("valor") or pedido.valor,
            "data_iso": date.today(),
            "vencimento_iso": dados.get("vencimento_iso") or pedido.necessario_ate or date.today(),
            "descricao": pedido.descricao,
            "rubrica": pedido.categoria.nome,
            "status": StatusLancamento.A_PAGAR,
            "projeto_id": pedido.projeto_id,
            "ciclo_id": pedido.ciclo_id,
            "conta_financeira_id": dados["conta_financeira_id"],
            "forma_pagamento": dados["forma_pagamento"],
            "contato": pedido.fornecedor,
            "observacoes": observacoes,
            "confirmar_excesso": dados.get("confirmar_excesso", False),
        },
        usuario,
        aprovado_por=usuario.id,
        commitar=False,
    )
    pedido.lancamento_id = lanc.id
    _decidir(pedido, usuario, StatusPedidoVerba.APROVADO, None)
    db.flush()
    _auditar(db, usuario, "aprovar", pedido, antes)
    db.commit()
    db.expire_all()
    return obter_visivel(db, usuario, pedido.id)


