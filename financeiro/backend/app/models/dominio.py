"""Vocabulario fechado do dominio financeiro.

Os valores sao **os mesmos textos que a tela mostra** (`mdca-telas`,
`src/demo/financeiro.js`), de proposito: a tela usa o proprio texto como
valor de `<select>` e de filtro, e um codigo intermediario obrigaria
traducao nos dois sentidos sem ganho nenhum. Os CHECK da migration 0001
sao gerados destas listas — mudar aqui exige migration nova.
"""

from enum import StrEnum


class TipoLancamento(StrEnum):
    ENTRADA = "entrada"
    SAIDA = "saida"


class StatusLancamento(StrEnum):
    PAGO = "Pago"
    A_PAGAR = "A pagar"
    AGUARDANDO_NF = "Aguardando NF"
    VENCIDO = "Vencido"
    RECEBIDO = "Recebido"
    A_RECEBER = "A receber"


STATUS_POR_TIPO: dict[TipoLancamento, tuple[StatusLancamento, ...]] = {
    TipoLancamento.SAIDA: (
        StatusLancamento.PAGO,
        StatusLancamento.A_PAGAR,
        StatusLancamento.AGUARDANDO_NF,
        StatusLancamento.VENCIDO,
    ),
    TipoLancamento.ENTRADA: (
        StatusLancamento.RECEBIDO,
        StatusLancamento.A_RECEBER,
        StatusLancamento.VENCIDO,
    ),
}

# Os que a tela de cadastro oferece ao criar (`STATUS_CADASTRO`).
STATUS_CADASTRO: dict[TipoLancamento, tuple[StatusLancamento, ...]] = {
    TipoLancamento.SAIDA: (StatusLancamento.PAGO, StatusLancamento.A_PAGAR),
    TipoLancamento.ENTRADA: (StatusLancamento.RECEBIDO, StatusLancamento.A_RECEBER),
}

# Dinheiro que efetivamente se moveu: so estes entram em saldo e graficos.
STATUS_CONCLUIDOS = (StatusLancamento.PAGO, StatusLancamento.RECEBIDO)

# Conta prevista: exige data de vencimento.
STATUS_PENDENTES = (StatusLancamento.A_PAGAR, StatusLancamento.A_RECEBER)


class FonteRecurso(StrEnum):
    DOACOES = "Doações"
    EDITAL = "Edital ou convênio"
    PROPRIOS = "Recursos próprios"
    OUTRA = "Outra fonte"


class FormaPagamento(StrEnum):
    PIX = "PIX"
    BOLETO = "Boleto"
    TRANSFERENCIA = "Transferência"
    CREDITO = "Cartão de crédito"
    DEBITO = "Cartão de débito"
    DINHEIRO = "Dinheiro"
    CHEQUE = "Cheque"
    OUTRA = "Outra"


class PapelFinanceiro(StrEnum):
    """Papeis do financeiro na lista unica `papel` (desde a migration 0002):

    - tesouraria: lanca, edita e exclui lancamentos e contas (a "Marisa");
    - diretoria: le tudo e ve a prestacao de contas (a "Beatriz").

    Administrar (categorias, acessos, auditoria) e do `admin` geral, que mora
    no modulo pessoas: nao ha mais "admin so do financeiro".
    """

    TESOURARIA = "tesouraria"
    DIRETORIA = "diretoria"


class TipoCategoria(StrEnum):
    ENTRADA = "entrada"
    SAIDA = "saida"
    ITEM = "item"


# `categoria.tipo` aceita tambem `item` (inventario), alem dos dois do lancamento.
TIPOS_CATEGORIA = tuple(TipoCategoria)


class TipoItem(StrEnum):
    CONSUMO = "consumo"
    PERMANENTE = "permanente"


class StatusItem(StrEnum):
    EM_ESTOQUE = "em_estoque"
    EM_USO = "em_uso"
    EM_MANUTENCAO = "em_manutencao"
    BAIXADO = "baixado"
    EXTRAVIADO = "extraviado"


# Itens ativos que compoem o patrimonio calculado.
STATUS_ITEM_ATIVOS = (StatusItem.EM_ESTOQUE, StatusItem.EM_USO, StatusItem.EM_MANUTENCAO)


class TipoBaixa(StrEnum):
    DESCARTADO = "descartado"
    DOADO = "doado"
    PERDIDO = "perdido"
    QUEBRADO = "quebrado"
    OUTRO = "outro"


# Categorias com que o banco nasce (as da tela). Depois disso sao dado,
# mantidas pela administradora em `/categorias`.
CATEGORIAS_INICIAIS: dict[TipoLancamento, tuple[str, ...]] = {
    TipoLancamento.SAIDA: ("Material didático", "Logística", "Atividades", "Manutenção", "Serviços"),
    TipoLancamento.ENTRADA: ("Doação PJ", "Doação PF", "Eventos", "Editais e convênios", "Outras entradas"),
}

# Contas criadas para um projeto novo (a tela faz o mesmo ao criar projeto).
CONTAS_PADRAO = ("Conta corrente", "Poupança", "Caixa")


class StatusPedidoVerba(StrEnum):
    """Pedido de verba (docs/PEDIDOS_DE_VERBA.md). Quem trabalha no projeto
    pede; o perfil financeiro (tesouraria, diretoria, admin) decide.

    - pendente: aguardando decisao;
    - aprovado: virou lancamento de saida `A pagar` (o pagamento segue o
      status do lancamento: `Pago`, `Vencido`...);
    - rejeitado: com motivo, obrigatorio;
    - cancelado: retirado por quem pediu antes da decisao.
    """

    PENDENTE = "pendente"
    APROVADO = "aprovado"
    REJEITADO = "rejeitado"
    CANCELADO = "cancelado"
