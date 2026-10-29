from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    String,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.responsavel import SITUACAO_COERENTE


class Crianca(Base):
    """Crianca ou adolescente atendido (US-13). Primeira tabela com dado
    pessoal de crianca do sistema.

    **Nunca e excluida (RN01).** Deixou de frequentar, e desativada com data
    do fato e motivo (US-15/RN07); voltou, e reativada. Reativar limpa
    `desativado_em` e `motivo_desativacao` (o CHECK exige) — o historico de
    cada saida fica em `log_auditoria`, com antes/depois.

    "Data no futuro" e regra do servico, nao CHECK: CHECK com CURRENT_DATE
    faria uma linha valida hoje virar invalida amanha.

    Campos de ficha (CPF, NIS, escola, sexo, observacoes) ficam de fora ate a
    MDCA declarar o uso — pergunta em aberto #4 da spec 004.
    """

    __tablename__ = "crianca"
    __table_args__ = (
        CheckConstraint("length(btrim(nome)) > 0", name="nome"),
        CheckConstraint(SITUACAO_COERENTE, name="situacao"),
        Index("ix_crianca_familia_id", "familia_id"),
        # Serve a deteccao de possivel duplicidade (plano.md 004 secao 4).
        Index("ix_crianca_data_nascimento", "data_nascimento"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    familia_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("pessoas.familia.id"), nullable=False
    )
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    data_nascimento: Mapped[date] = mapped_column(Date, nullable=False)
    ativo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    desativado_em: Mapped[date | None] = mapped_column(Date)
    motivo_desativacao: Mapped[str | None] = mapped_column(String(500))
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        server_onupdate=FetchedValue(),
        nullable=False,
    )
