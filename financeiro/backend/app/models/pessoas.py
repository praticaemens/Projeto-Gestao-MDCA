"""Leitura do schema `pessoas` — a superficie do `CONTRATO-PROJETO-CICLO.md`.

**MetaData proprio, fora do `Base`.** Uma tabela declarada no `Base` deste
modulo entraria no `target_metadata` do Alembic e o autogenerate passaria a
querer CRIAR `pessoas.projeto`. Com metadata separado, o Alembic nem sabe que
estas tabelas existem; elas servem so para montar consulta.

**So as colunas concedidas.** O GRANT da migration 0007 de pessoas e por
coluna em `usuario` (`senha_hash` de fora): declarar coluna a mais aqui faria
qualquer `select(usuario)` falhar com erro de privilegio.

Somente leitura. A role `financeiro_app` tambem nao tem escrita la.
"""

from sqlalchemy import BigInteger, Boolean, Column, MetaData, SmallInteger, String, Table

metadata_pessoas = MetaData(schema="pessoas")

projeto = Table(
    "projeto",
    metadata_pessoas,
    Column("id", BigInteger, primary_key=True),
    Column("nome", String),
    Column("tipo", String),
    Column("ativo", Boolean),
)

usuario = Table(
    "usuario",
    metadata_pessoas,
    Column("id", BigInteger, primary_key=True),
    Column("nome", String),
    Column("email", String),
    Column("ativo", Boolean),
)

papel = Table(
    "papel",
    metadata_pessoas,
    Column("id", SmallInteger, primary_key=True),
    Column("codigo", String),
)

usuario_papel = Table(
    "usuario_papel",
    metadata_pessoas,
    Column("usuario_id", BigInteger),
    Column("papel_id", SmallInteger),
)
