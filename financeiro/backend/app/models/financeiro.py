"""Tabelas do financeiro no schema `public`. Espelho das migrations 0001 e
0002 — o `alembic check` acusa divergencia entre os dois.

Desde a 0002 o formato segue o `public` montado no Supabase (2026-11-10), com
tres acrescimos deliberados para nenhuma funcionalidade da tela mudar:
`lancamento.status` com o vocabulario da tela (e nao o fluxo de aprovacao do
SQL), `lancamento.fonte_recurso` e `comprovante.conteudo` (o arquivo no proprio
Postgres). FKs reais para `projeto`, `ciclo` e `usuario`, que sao do modulo
pessoas e moram em `app/models/compartilhado.py`.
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
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship
from sqlalchemy.dialects.postgresql import JSONB

from app.core.db import Base
from app.models import compartilhado  # noqa: F401  (registra as tabelas referenciadas pelas FKs)
from app.models.dominio import (
    STATUS_PENDENTES,
    STATUS_POR_TIPO,
    TIPOS_CATEGORIA,
    FonteRecurso,
    FormaPagamento,
    StatusPedidoVerba,
    TipoLancamento,
)


def _em(valores) -> str:
    return ", ".join("'" + str(v).replace("'", "''") + "'" for v in valores)


def _carimbo() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Categoria(Base):
    """Rubrica/categoria. `tipo` e entrada, saida ou item (inventario). Nome
    unico sem distinguir caixa; com vinculo nunca e apagada, so inativada."""

    __tablename__ = "categoria"
    __table_args__ = (
        CheckConstraint(f"tipo IN ({_em(TIPOS_CATEGORIA)})", name="tipo"),
        # Alvo da FK composta de `lancamento`: a categoria e do mesmo tipo do
        # lancamento. Mais forte que a FK simples do SQL, e mantida.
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
    """Conta corrente, poupanca ou caixa, de um projeto ou do financeiro geral
    (`projeto_id` nulo). Nunca apagada: desativada. `restrito` veio do SQL do
    Supabase e ainda nao tem regra (nenhuma tela usa)."""

    __tablename__ = "conta_financeira"
    __table_args__ = (
        # `coalesce`: em indice unico, NULL nunca colide com NULL.
        Index(
            "uq_conta_financeira_projeto_nome",
            text("coalesce(projeto_id, 0)"),
            text("lower(nome)"),
            unique=True,
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    projeto_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("projeto.id"), nullable=True, index=True
    )
    nome: Mapped[str] = mapped_column(String(120), nullable=False)
    restrito: Mapped[bool] = mapped_column(Boolean, server_default=text("false"), nullable=False)
    ativa: Mapped[bool] = mapped_column(Boolean, server_default=text("true"), nullable=False)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()


class Lancamento(Base):
    """Entrada ou saida de dinheiro, realizada ou prevista.

    `valor` e sempre positivo; o sinal vem de `tipo`. Exclusao e logica
    (`excluido_em`). Quem criou fica em `criado_por`; quem alterou ou excluiu,
    na `log_auditoria` (o SQL do Supabase nao tem `atualizado_por`/`excluido_por`).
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
        CheckConstraint(
            "tipo <> 'entrada' OR fonte_recurso IS NOT NULL",
            name="fonte_entrada_obrigatoria",
        ),
        CheckConstraint(f"forma_pagamento IN ({_em(FormaPagamento)})", name="forma_pagamento"),
        ForeignKeyConstraint(
            ["categoria_id", "tipo"],
            ["categoria.id", "categoria.tipo"],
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
    conta_financeira_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("conta_financeira.id"), nullable=False, index=True
    )
    projeto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("projeto.id"), nullable=False, index=True
    )
    ciclo_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("ciclo.id"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    nf_pendente: Mapped[bool] = mapped_column(Boolean, server_default=text("false"), nullable=False)
    fonte_recurso: Mapped[str | None] = mapped_column(String(30), nullable=True)
    forma_pagamento: Mapped[str] = mapped_column(String(30), nullable=False)
    contato_nome: Mapped[str] = mapped_column(String(200), server_default="", nullable=False)
    contato_documento: Mapped[str | None] = mapped_column(String(30), nullable=True)
    doador_anonimo: Mapped[bool] = mapped_column(Boolean, server_default=text("false"), nullable=False)
    # Classificação explícita adicionada sem inferência de registros antigos.
    tipo_doador: Mapped[str] = mapped_column(String(20), server_default=text("'nao_informado'"), nullable=False)
    observacoes: Mapped[str] = mapped_column(Text, server_default="", nullable=False)

    criado_por: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    aprovado_por: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("usuario.id"), nullable=True
    )
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()
    excluido_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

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


class Orcamento(Base):
    """Limite anual por projeto e categoria. Linhas antigas sem categoria
    continuam representando o limite geral do projeto."""

    __tablename__ = "orcamento"
    __table_args__ = (
        CheckConstraint("exercicio BETWEEN 2000 AND 2100", name="exercicio"),
        CheckConstraint("valor_previsto >= 0", name="valor_previsto"),
        CheckConstraint("alerta_percentual BETWEEN 1 AND 100", name="alerta_percentual"),
        Index(
            "uq_orcamento_projeto_exercicio_categoria",
            "projeto_id", "exercicio", "categoria_id", unique=True,
            postgresql_where=text("categoria_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    projeto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=False, index=True)
    ciclo_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("ciclo.id"), nullable=True)
    conta_financeira_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("conta_financeira.id"), nullable=True
    )
    exercicio: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    categoria_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("categoria.id"), nullable=True, index=True)
    valor_previsto: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    alerta_percentual: Mapped[int] = mapped_column(SmallInteger, server_default=text("80"), nullable=False)
    observacoes: Mapped[str] = mapped_column(Text, server_default="", nullable=False)
    criado_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()

    categoria: Mapped[Categoria | None] = relationship(Categoria, lazy="joined")


class Item(Base):
    """Item de inventario: consumo ou bem permanente, com baixa (E1, US 7-13).
    So a tabela: ainda nao ha rota nem tela."""

    __tablename__ = "item"
    __table_args__ = (
        CheckConstraint("tipo IN ('consumo', 'permanente')", name="tipo"),
        CheckConstraint("quantidade > 0", name="quantidade"),
        CheckConstraint("valor_unitario >= 0", name="valor_unitario"),
        CheckConstraint(
            "status IN ('em_estoque', 'em_uso', 'em_manutencao', 'baixado', 'extraviado')", name="status"
        ),
        CheckConstraint(
            "tipo_baixa IS NULL OR tipo_baixa IN ('descartado', 'doado', 'perdido', 'quebrado', 'outro')",
            name="tipo_baixa",
        ),
        UniqueConstraint("numero_patrimonio", name="uq_item_numero_patrimonio"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    tipo: Mapped[str] = mapped_column(String(15), nullable=False)
    nome: Mapped[str] = mapped_column(String(200), nullable=False)
    descricao: Mapped[str] = mapped_column(Text, server_default="", nullable=False)
    categoria_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("categoria.id"), nullable=False, index=True)
    projeto_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=True, index=True)
    ciclo_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("ciclo.id"), nullable=True)
    lancamento_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("lancamento.id"), nullable=True, index=True
    )
    quantidade: Mapped[int] = mapped_column(Integer, server_default=text("1"), nullable=False)
    valor_unitario: Mapped[Decimal] = mapped_column(Numeric(14, 2), server_default=text("0"), nullable=False)
    data_aquisicao: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'em_estoque'"), nullable=False)
    numero_patrimonio: Mapped[str | None] = mapped_column(String(30), nullable=True)
    localizacao: Mapped[str | None] = mapped_column(String(150), nullable=True)
    responsavel_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    valor_residual: Mapped[Decimal | None] = mapped_column(Numeric(14, 2), nullable=True)
    taxa_depreciacao_anual: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    vida_util_meses: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    data_baixa: Mapped[date | None] = mapped_column(Date, nullable=True)
    tipo_baixa: Mapped[str | None] = mapped_column(String(20), nullable=True)
    motivo_baixa: Mapped[str | None] = mapped_column(Text, nullable=True)
    observacao_baixa: Mapped[str | None] = mapped_column(Text, nullable=True)
    baixado_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    criado_por: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()

    categoria: Mapped[Categoria] = relationship(
        Categoria,
        lazy="joined",
        primaryjoin="Item.categoria_id == Categoria.id",
        foreign_keys="Item.categoria_id",
    )
    comprovante: Mapped["Comprovante | None"] = relationship(
        "Comprovante", lazy="joined", uselist=False, cascade="all, delete-orphan"
    )


class MapeamentoCategoriaPublica(Base):
    """Rótulo revisado para uso na transparência pública agregada."""

    __tablename__ = "mapeamento_categoria_publica"

    categoria_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("categoria.id", ondelete="CASCADE"), primary_key=True
    )
    rotulo_publico: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()
    categoria: Mapped[Categoria] = relationship(Categoria, lazy="joined")


class SnapshotTransparencia(Base):
    """Snapshot mensal público, guardado apenas como rótulos e totais aprovados."""

    __tablename__ = "snapshot_transparencia"

    mes: Mapped[date] = mapped_column(Date, primary_key=True)
    gerado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    dados: Mapped[dict] = mapped_column(JSONB, nullable=False)


class Comprovante(Base):
    """Arquivo de um lancamento ou de um item (PDF, JPG ou PNG, ate 10 MB).

    O arquivo fica no proprio Postgres (`conteudo`, `deferred`: listagem
    nunca carrega os bytes). `storage_key` existe para a troca futura por um
    bucket privado; um dos dois tem de estar preenchido.
    """

    __tablename__ = "comprovante"
    __table_args__ = (
        CheckConstraint("tamanho > 0 AND tamanho <= 10485760", name="tamanho"),
        CheckConstraint("tipo_mime IN ('application/pdf', 'image/jpeg', 'image/png')", name="tipo_mime"),
        CheckConstraint("num_nonnulls(lancamento_id, item_id) = 1", name="dono"),
        CheckConstraint("num_nonnulls(conteudo, storage_key) >= 1", name="arquivo"),
        UniqueConstraint("lancamento_id", name="uq_comprovante_lancamento_id"),
        UniqueConstraint("item_id", name="uq_comprovante_item_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    lancamento_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("lancamento.id", ondelete="CASCADE"), nullable=True
    )
    item_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("item.id", ondelete="CASCADE"), nullable=True
    )
    nome: Mapped[str] = mapped_column(String(255), nullable=False)
    tipo_mime: Mapped[str] = mapped_column(String(50), nullable=False)
    tamanho: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    conteudo: Mapped[bytes | None] = deferred(mapped_column(LargeBinary, nullable=True))
    enviado_por: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False)
    enviado_em: Mapped[datetime] = _carimbo()


# Cada status carrega exatamente o que lhe cabe: o banco recusa "aprovado sem
# lancamento" ou "rejeitado sem motivo", qualquer que seja o caminho de escrita.
# O `IS NOT NULL` explicito no motivo nao e redundante: `length(btrim(NULL)) > 0`
# da NULL, e CHECK que da NULL passa.
SITUACAO_DO_PEDIDO = (
    "(status = 'pendente' AND decidido_por IS NULL AND decidido_em IS NULL "
    "AND motivo_decisao IS NULL AND lancamento_id IS NULL) "
    "OR (status = 'aprovado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NOT NULL) "
    "OR (status = 'rejeitado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NULL AND motivo_decisao IS NOT NULL AND length(btrim(motivo_decisao)) > 0) "
    "OR (status = 'cancelado' AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL "
    "AND lancamento_id IS NULL)"
)


class PedidoVerba(Base):
    """Pedido de dinheiro feito por quem trabalha no projeto (coordenacao,
    educador, psicologo), decidido pelo perfil financeiro (tesouraria,
    diretoria, admin). Aprovar cria o lancamento de saida `A pagar` na mesma
    transacao, com `aprovado_por`; daí em diante o pagamento e o do lancamento.

    Nunca e apagado (a role nem tem DELETE): rejeitado e cancelado ficam com
    quem decidiu e quando. Spec em docs/PEDIDOS_DE_VERBA.md.
    """

    __tablename__ = "pedido_verba"
    __table_args__ = (
        CheckConstraint(f"status IN ({_em(StatusPedidoVerba)})", name="status"),
        CheckConstraint("valor > 0", name="valor_positivo"),
        CheckConstraint("length(btrim(descricao)) > 0", name="descricao"),
        CheckConstraint(SITUACAO_DO_PEDIDO, name="situacao"),
        UniqueConstraint("lancamento_id", name="uq_pedido_verba_lancamento_id"),
        Index("ix_pedido_verba_status_criado_em", "status", "criado_em"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    projeto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projeto.id"), nullable=False, index=True)
    ciclo_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("ciclo.id"), nullable=True)
    categoria_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("categoria.id"), nullable=False)
    descricao: Mapped[str] = mapped_column(String(200), nullable=False)
    justificativa: Mapped[str] = mapped_column(Text, server_default="", nullable=False)
    valor: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    necessario_ate: Mapped[date | None] = mapped_column(Date, nullable=True)
    fornecedor: Mapped[str] = mapped_column(String(200), server_default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'pendente'"), nullable=False)
    solicitante_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=False, index=True)
    decidido_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuario.id"), nullable=True)
    decidido_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    motivo_decisao: Mapped[str | None] = mapped_column(Text, nullable=True)
    lancamento_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("lancamento.id"), nullable=True)
    criado_em: Mapped[datetime] = _carimbo()
    atualizado_em: Mapped[datetime] = _carimbo()

    categoria: Mapped[Categoria] = relationship(Categoria, lazy="joined")
    lancamento: Mapped["Lancamento | None"] = relationship(Lancamento, lazy="joined")
