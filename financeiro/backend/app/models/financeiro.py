"""Tabelas do schema `financeiro`. Espelho da migration 0001 — o `alembic
check` acusa divergencia entre os dois.

`projeto_id` e referencia a `pessoas.projeto.id` **sem FK**, de proposito:
uma FK entre schemas faria um `DELETE` do lado de pessoas (os testes de la
apagam projeto) falhar por causa de dado deste modulo. O contrato promete que
o `id` e estavel e nunca reciclado; a existencia e conferida na aplicacao.
"""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Identity,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.core.db import Base
from app.models.dominio import (
    STATUS_PENDENTES,
    STATUS_POR_TIPO,
    FonteRecurso,
    FormaPagamento,
    PapelFinanceiro,
    TipoLancamento,
)


def _em(valores) -> str:
    return ", ".join("'" + str(v).replace("'", "''") + "'" for v in valores)


def _carimbo() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Categoria(Base):
    """Rubrica/categoria de lancamento. Nome unico sem distinguir caixa;
    com lancamento vinculado nunca e apagada, so inativada."""

    __tablename__ = "categoria"
    __table_args__ = (
        CheckConstraint(f"tipo IN ({_em(TipoLancamento)})", name="tipo"),
        # Alvo da FK composta de `lancamento`: garante no banco que a
        # categoria e do mesmo tipo do lancamento.
        UniqueConstraint("id", "tipo", name="uq_categoria_id_tipo"),
        Index("uq_categoria_nome_sem_caixa", text("lower(nome)"), unique=True),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nome: Mapped[str] = mapped_column(String(80), nullable=False)
    tipo: Mapped[str] = mapped_column(String(10), nullable=False)
    ativa: Mapped[bool] = mapped_column(Boolean, server_default=text("true"), nullable=False)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()


class ContaFinanceira(Base):
    """Conta corrente, poupanca ou caixa. Pertence a um projeto ou ao
    financeiro geral (`projeto_id` nulo). Nunca apagada: desativada."""

    __tablename__ = "conta_financeira"
    __table_args__ = (
        # `coalesce`: em indice unico, NULL nunca colide com NULL, e duas
        # "Caixa" no financeiro geral passariam.
        Index(
            "uq_conta_financeira_projeto_nome",
            text("coalesce(projeto_id, 0)"),
            text("lower(nome)"),
            unique=True,
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    projeto_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True, index=True)
    nome: Mapped[str] = mapped_column(String(120), nullable=False)
    ativa: Mapped[bool] = mapped_column(Boolean, server_default=text("true"), nullable=False)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()


class Lancamento(Base):
    """Entrada ou saida de dinheiro, realizada ou prevista.

    `valor` e sempre positivo; o sinal vem de `tipo`. A API devolve o valor
    com sinal (saida negativa), que e como a tela trabalha.

    Exclusao e logica (`excluido_em`): a tela oferece "desfazer", e a
    auditoria precisa do registro para fazer sentido.
    """

    __tablename__ = "lancamento"
    __table_args__ = (
        CheckConstraint(f"tipo IN ({_em(TipoLancamento)})", name="tipo"),
        CheckConstraint("valor > 0", name="valor_positivo"),
        CheckConstraint(
            " OR ".join(
                f"(tipo = '{tipo}' AND status IN ({_em(status)}))"
                for tipo, status in STATUS_POR_TIPO.items()
            ),
            name="status_do_tipo",
        ),
        CheckConstraint(
            f"status NOT IN ({_em(STATUS_PENDENTES)}) OR vencimento IS NOT NULL",
            name="pendente_tem_vencimento",
        ),
        CheckConstraint(f"fonte_recurso IN ({_em(FonteRecurso)})", name="fonte_recurso"),
        CheckConstraint(f"forma_pagamento IN ({_em(FormaPagamento)})", name="forma_pagamento"),
        ForeignKeyConstraint(
            ["categoria_id", "tipo"],
            ["financeiro.categoria.id", "financeiro.categoria.tipo"],
            name="fk_lancamento_categoria_tipo",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(10), nullable=False)
    valor: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    data: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    vencimento: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    descricao: Mapped[str] = mapped_column(String(200), nullable=False)
    categoria_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    projeto_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True, index=True)
    conta_financeira_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("financeiro.conta_financeira.id"), nullable=False, index=True
    )
    fonte_recurso: Mapped[str] = mapped_column(String(30), nullable=False)
    forma_pagamento: Mapped[str] = mapped_column(String(30), nullable=False)
    contato: Mapped[str] = mapped_column(String(200), server_default="", nullable=False)
    observacoes: Mapped[str] = mapped_column(Text, server_default="", nullable=False)

    criado_em: Mapped[datetime] = _carimbo()
    criado_por: Mapped[int] = mapped_column(BigInteger, nullable=False)
    atualizado_em: Mapped[datetime] = _carimbo()
    atualizado_por: Mapped[int] = mapped_column(BigInteger, nullable=False)
    excluido_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    excluido_por: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    categoria: Mapped[Categoria] = relationship(
        Categoria,
        lazy="joined",
        primaryjoin="Lancamento.categoria_id == Categoria.id",
        foreign_keys="Lancamento.categoria_id",
    )
    conta: Mapped[ContaFinanceira] = relationship(ContaFinanceira, lazy="joined")
    comprovante: Mapped["Comprovante | None"] = relationship(
        "Comprovante", lazy="joined", uselist=False, cascade="all, delete-orphan"
    )


class Comprovante(Base):
    """Arquivo anexado a um lancamento (PDF, JPG ou PNG, ate 10 MB).

    Fica no proprio Postgres, em tabela separada para listagem nunca carregar
    os bytes (`conteudo` e `deferred`). Trocar por R2/S3 guardando so a URL,
    como preve o E1, muda so esta tabela e `services/comprovantes.py`.
    """

    __tablename__ = "comprovante"
    __table_args__ = (
        CheckConstraint("tamanho > 0 AND tamanho <= 10485760", name="tamanho"),
        CheckConstraint("tipo_mime IN ('application/pdf', 'image/jpeg', 'image/png')", name="tipo_mime"),
    )

    lancamento_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("financeiro.lancamento.id", ondelete="CASCADE"), primary_key=True
    )
    nome: Mapped[str] = mapped_column(String(255), nullable=False)
    tipo_mime: Mapped[str] = mapped_column(String(50), nullable=False)
    tamanho: Mapped[int] = mapped_column(Integer, nullable=False)
    conteudo: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    enviado_em: Mapped[datetime] = _carimbo()
    enviado_por: Mapped[int] = mapped_column(BigInteger, nullable=False)


class AcessoUsuario(Base):
    """Papel de um usuario (de `pessoas.usuario`) dentro deste modulo."""

    __tablename__ = "acesso_usuario"
    __table_args__ = (CheckConstraint(f"papel IN ({_em(PapelFinanceiro)})", name="papel"),)

    usuario_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    papel: Mapped[str] = mapped_column(String(20), nullable=False)
    concedido_em: Mapped[datetime] = _carimbo()
    concedido_por: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class LogAuditoria(Base):
    """Trilha de alteracoes. Somente insercao: a role da aplicacao nao tem
    UPDATE nem DELETE, e um gatilho recusa os dois ate para a role dona."""

    __tablename__ = "log_auditoria"
    __table_args__ = (Index("ix_log_auditoria_entidade", "entidade", "entidade_id"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ocorrido_em: Mapped[datetime] = _carimbo()
    usuario_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    acao: Mapped[str] = mapped_column(String(30), nullable=False)
    entidade: Mapped[str] = mapped_column(String(30), nullable=False)
    entidade_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    antes: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    depois: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
