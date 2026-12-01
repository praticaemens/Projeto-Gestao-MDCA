"""Foto de perfil (pessoa, crianca) e capa de projeto.

Os bytes ficam no proprio Postgres, como o `comprovante` do modulo
financeiro. `conteudo` e `deferred`: listar fotos nunca carrega os arquivos —
sem isso, uma consulta inocente traria megabytes para a memoria do processo.

`storage_key` existe para a troca futura por um bucket privado; um dos dois
tem de estar preenchido (CHECK `arquivo`).
"""

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    FetchedValue,
    ForeignKey,
    Identity,
    Integer,
    LargeBinary,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, deferred, mapped_column

from app.core.db import Base

TIPOS = ("pessoa", "crianca", "projeto")
TIPOS_MIME = ("image/jpeg", "image/png", "image/webp")
# 512 KB. A tela comprime para 30-60 KB; o teto e para quem chama a API direto.
TAMANHO_MAXIMO = 512 * 1024


class Foto(Base):
    """Uma foto por alvo (`uq_foto_tipo_alvo_id`): trocar substitui.

    Sem FK para o alvo de proposito — sao tres tabelas diferentes
    (`usuario`, `crianca`, `projeto`). Quem confere existencia e escopo e o
    servico, antes de gravar.
    """

    __tablename__ = "foto"
    __table_args__ = (
        CheckConstraint("tipo IN ('pessoa', 'crianca', 'projeto')", name="tipo"),
        CheckConstraint(
            "tipo_mime IN ('image/jpeg', 'image/png', 'image/webp')", name="tipo_mime"
        ),
        CheckConstraint(f"tamanho > 0 AND tamanho <= {TAMANHO_MAXIMO}", name="tamanho"),
        CheckConstraint("num_nonnulls(conteudo, storage_key) >= 1", name="arquivo"),
        UniqueConstraint("tipo", "alvo_id", name="uq_foto_tipo_alvo_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(10), nullable=False)
    alvo_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # `deferred`: os bytes so vao para a memoria quando alguem os pedir.
    conteudo: Mapped[bytes | None] = deferred(mapped_column(LargeBinary, nullable=True))
    storage_key: Mapped[str | None] = mapped_column(String(300), nullable=True)
    tipo_mime: Mapped[str] = mapped_column(String(30), nullable=False)
    tamanho: Mapped[int] = mapped_column(Integer, nullable=False)
    criado_por: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("usuario.id", name="fk_foto_criado_por_usuario"), nullable=False
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), server_onupdate=FetchedValue(), nullable=False
    )
