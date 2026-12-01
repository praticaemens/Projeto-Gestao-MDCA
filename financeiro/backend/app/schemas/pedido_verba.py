"""Contratos do pedido de verba (docs/PEDIDOS_DE_VERBA.md)."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import ConfigDict, Field, field_validator

from app.models.dominio import FormaPagamento, StatusPedidoVerba
from app.schemas.comum import Dinheiro, ModeloDaApi


def _aparar(valor):
    if isinstance(valor, str):
        if "\x00" in valor:
            raise ValueError("Texto tem caractere invalido.")
        return valor.strip()
    return valor


class _Entrada(ModeloDaApi):
    # Campo desconhecido e erro, nao silencio: `{"projeto": 3}` no lugar de
    # `{"projetoId": 3}` seria descartado e a tela acharia que enviou.
    model_config = ConfigDict(extra="forbid")


class PedidoVerbaCriacao(_Entrada):
    projeto_id: int = Field(gt=0)
    ciclo_id: int | None = Field(default=None, gt=0)
    categoria_id: int = Field(gt=0)
    descricao: str = Field(min_length=1, max_length=200)
    justificativa: str = Field(default="", max_length=2000)
    valor: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    necessario_ate: date | None = None
    fornecedor: str = Field(default="", max_length=200)

    _textos = field_validator("descricao", "justificativa", "fornecedor", mode="before")(_aparar)


class PedidoVerbaAprovacao(_Entrada):
    """O que a tesouraria completa para o pedido virar lancamento `A pagar`.
    `valor` omitido = o valor pedido; `vencimentoISO` omitido = a data de
    que o pedido precisa (ou hoje)."""

    conta_financeira_id: int = Field(gt=0)
    forma_pagamento: FormaPagamento
    valor: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)
    vencimento_iso: date | None = Field(default=None, alias="vencimentoISO")
    observacoes: str = Field(default="", max_length=2000)
    # Mesmo contrato do `POST /lancamentos`: acima do orcamento, so com
    # confirmacao explicita (senao 409 `orcamento_excedido`).
    confirmar_excesso: bool = False

    _textos = field_validator("observacoes", mode="before")(_aparar)


class PedidoVerbaDecisao(_Entrada):
    """Rejeitar (motivo obrigatorio) ou cancelar (motivo opcional)."""

    motivo: str = Field(default="", max_length=2000)

    _textos = field_validator("motivo", mode="before")(_aparar)


class PedidoVerbaSaida(ModeloDaApi):
    id: int
    projeto_id: int
    projeto: str
    ciclo_id: int | None
    categoria_id: int
    categoria: str
    descricao: str
    justificativa: str
    valor: Dinheiro
    necessario_ate: date | None
    fornecedor: str
    status: StatusPedidoVerba
    solicitante_id: int
    solicitante: str
    decidido_por_id: int | None
    decidido_por: str | None
    decidido_em: datetime | None
    motivo_decisao: str | None
    lancamento_id: int | None
    # Status do lancamento gerado (`A pagar`, `Pago`, `Vencido`...): e assim
    # que quem pediu acompanha o pagamento sem acesso ao portal financeiro.
    situacao_pagamento: str | None
    valor_aprovado: Dinheiro | None
    criado_em: datetime
    atualizado_em: datetime


class CategoriaDoPedido(ModeloDaApi):
    id: int
    nome: str


class PaginaPedidosVerba(ModeloDaApi):
    itens: list[PedidoVerbaSaida]
    total: int
    pagina: int
    tamanho: int
    # Contagem por status no mesmo recorte de visibilidade (sem o filtro de
    # status): o selo "N pendentes" do menu.
    por_status: dict[str, int]
