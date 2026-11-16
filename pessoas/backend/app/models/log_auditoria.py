from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class LogAuditoria(Base):
    """RN09/RN14. Unico caminho de escrita: app/services/auditoria.py::registrar
    — nunca instanciar/inserir esta classe fora daquele arquivo (ver plano.md
    001 secao 5; checagem de CI grep garante isso).

    `usuario_id` nullable = acao automatica de sistema, sem operador humano
    (ainda hipotetico nesta spec — ver plano.md secao 2.7).
    `entidade_id` nao e FK: referencia polimorfica, ver plano.md secao 2.7.

    Tabela compartilhada com o modulo financeiro desde a migration 0008
    (schema `public`). `modulo` separa as trilhas: cada role de aplicacao so
    le e grava a do proprio modulo, por politica de RLS. Este modulo nunca
    preenche `modulo` (o default e `pessoas`), nem `antes`/`depois`, que sao
    do financeiro. Imutavel por gatilho (`log_auditoria_imutavel`): UPDATE,
    DELETE e TRUNCATE falham ate para a role dona.
    """

    __tablename__ = "log_auditoria"
    __table_args__ = (
        Index("ix_log_auditoria_entidade", "entidade", "entidade_id"),
        Index("ix_log_auditoria_usuario_id", "usuario_id"),
        Index("ix_log_auditoria_ocorrido_em", "ocorrido_em"),
        Index("ix_log_auditoria_modulo", "modulo", "entidade", "entidade_id"),
        CheckConstraint("modulo IN ('pessoas', 'financeiro')", name="modulo"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    usuario_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("usuario.id"), nullable=True
    )
    acao: Mapped[str] = mapped_column(String(50), nullable=False)
    entidade: Mapped[str] = mapped_column(String(50), nullable=False)
    entidade_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    ocorrido_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    detalhes_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    modulo: Mapped[str] = mapped_column(
        String(20), server_default=text("'pessoas'"), nullable=False
    )
    antes: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    depois: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
