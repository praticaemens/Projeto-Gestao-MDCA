"""Expressoes de CHECK compartilhadas por mais de um model.

Moram aqui, e nao num dos models, para que nenhum model importe outro so
por causa de uma string (revisao do PR #18): `crianca.py` importar
`responsavel.py` criava um acoplamento que nao aparece em FK nenhuma, e um
import de volta viraria import circular.

A migration copia a expressao em vez de importar daqui: migration nao pode
depender do codigo da aplicacao, que muda depois dela.
"""

# Ou ativo sem data/motivo, ou inativo com os dois. Impede "inativo sem
# motivo" e "ativo com data de desativacao". O `IS NOT NULL` explicito nao e
# redundante: `length(btrim(NULL)) > 0` da NULL, e CHECK que da NULL PASSA —
# inativo sem motivo entraria. Usada por `crianca` e `responsavel`.
SITUACAO_COERENTE = (
    "(ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL) "
    "OR (NOT ativo AND desativado_em IS NOT NULL "
    "AND motivo_desativacao IS NOT NULL AND length(btrim(motivo_desativacao)) > 0)"
)
