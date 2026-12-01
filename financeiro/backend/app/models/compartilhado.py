"""Tabelas do modulo pessoas que o financeiro le (e, em duas, escreve).

Ficam no MESMO metadata do `Base` para as FKs do financeiro (`projeto.id`,
`ciclo.id`, `usuario.id`) resolverem — mas **fora** de
`app/core/db.py::TABELAS_DO_MODULO`, entao o autogenerate do Alembic nunca as
cria, altera nem apaga. Quem muda o formato delas sao as migrations de pessoas.

**So as colunas que a `financeiro_app` pode usar.** O GRANT em `usuario` e por
coluna (`senha_hash` de fora): declarar coluna a mais faria qualquer
`select(usuario)` falhar com erro de privilegio.

Escrita, e so estas (migration 0002 do financeiro, com politica de RLS):
- `log_auditoria`: INSERT da trilha `modulo = 'financeiro'`;
- `usuario_papel`: conceder e revogar `tesouraria`/`diretoria`.
"""

from sqlalchemy import BigInteger, Boolean, Column, DateTime, SmallInteger, String, Table
from sqlalchemy.dialects.postgresql import JSONB

from app.core.db import metadata

usuario = Table(
    "usuario",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("nome", String),
    Column("email", String),
    Column("ativo", Boolean),
)

papel = Table(
    "papel",
    metadata,
    Column("id", SmallInteger, primary_key=True),
    Column("codigo", String),
)

usuario_papel = Table(
    "usuario_papel",
    metadata,
    Column("usuario_id", BigInteger, primary_key=True),
    Column("papel_id", SmallInteger, primary_key=True),
    Column("concedido_em", DateTime(timezone=True)),
)

projeto = Table(
    "projeto",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("nome", String),
    Column("tipo", String),
    Column("ativo", Boolean),
)

ciclo = Table(
    "ciclo",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("projeto_id", BigInteger),
    Column("ano", BigInteger),
    Column("status", String),
)

# Fonte de autoridade de vínculos mantida por Pessoas. A role do Financeiro
# recebe SELECT somente em projeto_id, usuario_id e papel (migration 0010).
projeto_membro = Table(
    "projeto_membro",
    metadata,
    Column("projeto_id", BigInteger, primary_key=True),
    Column("usuario_id", BigInteger, primary_key=True),
    Column("papel", String),
)

log_auditoria = Table(
    "log_auditoria",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("ocorrido_em", DateTime(timezone=True)),
    Column("usuario_id", BigInteger),
    Column("modulo", String),
    Column("acao", String),
    Column("entidade", String),
    Column("entidade_id", BigInteger),
    Column("antes", JSONB),
    Column("depois", JSONB),
    Column("detalhes_json", JSONB),
)
