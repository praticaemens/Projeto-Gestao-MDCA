"""Lancamento no formato da tela (`mdca-telas`, `NovoLancamentoModal` e
`SidePanelLancamento`).

Os nomes `dataISO` e `vencimentoISO` sao fixados a mao: o gerador de
camelCase produziria `dataIso`, e a tela usa `dataISO`.
"""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.models.dominio import FonteRecurso, FormaPagamento, StatusLancamento, TipoLancamento
from app.schemas.comum import Dinheiro, ModeloDaApi, Pagina

_TEXTOS = ("descricao", "contato", "contato_documento", "observacoes", "rubrica")


def _aparar(cls, v):
    return v.strip() if isinstance(v, str) else v


class ComprovanteSaida(ModeloDaApi):
    nome: str
    tipo: str
    tamanho: int
    enviado_em: datetime
    # Rota de download, relativa ao prefixo da API.
    url: str


class LancamentoSaida(ModeloDaApi):
    id: int
    tipo: TipoLancamento
    # Com sinal: saida negativa, entrada positiva — como a tela soma.
    valor: Dinheiro
    # "dd/mm", o que a tabela da tela mostra na coluna Data.
    data: str
    data_iso: date = Field(alias="dataISO")
    vencimento_iso: date | None = Field(alias="vencimentoISO")
    descricao: str
    rubrica: str
    categoria_id: int
    status: StatusLancamento
    # Compatibilidade da API: calculado pela ausência de comprovante nas saídas.
    nf_pendente: bool = Field(alias="nfPendente")
    projeto_id: int
    ciclo_id: int | None
    conta_financeira_id: int
    conta: str
    fonte_recurso: FonteRecurso | None
    forma_pagamento: FormaPagamento
    contato: str
    contato_documento: str | None
    doador_anonimo: bool
    tipo_doador: Literal["pessoa", "instituicao", "anonimo", "nao_informado"]
    observacoes: str
    comprovante: ComprovanteSaida | None
    criado_em: datetime
    atualizado_em: datetime


class LancamentoCriacao(ModeloDaApi):
    """`valor` aceita o sinal da tela (saida negativa) ou, com `tipo`, o
    valor positivo. Zero nunca."""

    tipo: TipoLancamento | None = None
    # Só altera o lançamento quando a verificação anual apontou excedente e
    # a pessoa confirmou explicitamente no formulário.
    confirmar_excesso: bool = False
    valor: Decimal = Field(max_digits=14, decimal_places=2)
    data_iso: date = Field(alias="dataISO")
    vencimento_iso: date | None = Field(default=None, alias="vencimentoISO")
    descricao: str = Field(default="", max_length=200)
    rubrica: str = Field(min_length=1, max_length=80)
    status: StatusLancamento
    projeto_id: int
    ciclo_id: int | None = None
    conta_financeira_id: int
    fonte_recurso: FonteRecurso | None = None
    forma_pagamento: FormaPagamento
    contato: str = Field(default="", max_length=200)
    contato_documento: str | None = Field(default=None, max_length=30)
    doador_anonimo: bool = False
    tipo_doador: Literal["pessoa", "instituicao", "anonimo", "nao_informado"] = "nao_informado"
    observacoes: str = Field(default="", max_length=2000)

    aparar_textos = field_validator(*_TEXTOS, mode="before")(_aparar)

    @model_validator(mode="after")
    def _fonte_so_para_entrada(self):
        if self.tipo == TipoLancamento.ENTRADA and self.fonte_recurso is None:
            raise ValueError("Informe a fonte de recursos da entrada.")
        if self.tipo == TipoLancamento.SAIDA and self.fonte_recurso is not None:
            raise ValueError("Fonte de recursos só se aplica a entradas.")
        return self


class LancamentoEdicao(ModeloDaApi):
    """Parcial: so o que vier e alterado. `vencimentoISO: null` limpa o
    vencimento."""

    tipo: TipoLancamento | None = None
    valor: Decimal | None = Field(default=None, max_digits=14, decimal_places=2)
    data_iso: date | None = Field(default=None, alias="dataISO")
    vencimento_iso: date | None = Field(default=None, alias="vencimentoISO")
    descricao: str | None = Field(default=None, max_length=200)
    rubrica: str | None = Field(default=None, min_length=1, max_length=80)
    status: StatusLancamento | None = None
    projeto_id: int | None = None
    ciclo_id: int | None = None
    conta_financeira_id: int | None = None
    fonte_recurso: FonteRecurso | None = None
    forma_pagamento: FormaPagamento | None = None
    contato: str | None = Field(default=None, max_length=200)
    contato_documento: str | None = Field(default=None, max_length=30)
    doador_anonimo: bool | None = None
    tipo_doador: Literal["pessoa", "instituicao", "anonimo", "nao_informado"] | None = None
    observacoes: str | None = Field(default=None, max_length=2000)

    aparar_textos = field_validator(*_TEXTOS, mode="before")(_aparar)

    @field_validator("projeto_id")
    @classmethod
    def _projeto_informado_nao_pode_ser_nulo(cls, valor: int | None) -> int:
        if valor is None:
            raise ValueError("O projeto é obrigatório.")
        return valor


class Totais(ModeloDaApi):
    entradas: Dinheiro
    saidas: Dinheiro
    saldo: Dinheiro


class PaginaLancamentos(Pagina[LancamentoSaida]):
    """Pagina com o totalizador dos filtros aplicados (todas as paginas, nao
    so a atual)."""

    totais: Totais
