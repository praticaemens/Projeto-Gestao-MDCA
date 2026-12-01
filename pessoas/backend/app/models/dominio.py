"""Vocabulario fechado das telas do `mdca-telas` (spec 016).

Mesmo padrao do `financeiro/backend/app/models/dominio.py`: os valores sao
**os mesmos textos que a tela mostra**, porque a tela usa o proprio texto como
valor de `<select>` e de filtro. Os CHECK da migration 0009 sao gerados destas
listas — mudar aqui exige migration nova.
"""

from enum import StrEnum


class Portal(StrEnum):
    ADMINISTRATIVO = "administrativo"
    FINANCEIRO = "financeiro"
    PSICOLOGIA = "psicologia"


class StatusSolicitacao(StrEnum):
    PENDENTE = "Pendente"
    APROVADO = "Aprovado"
    RECUSADO = "Recusado"


# Portal que se pode pedir na tela "Solicitar acesso".
PORTAIS_SOLICITAVEIS = (Portal.FINANCEIRO, Portal.ADMINISTRATIVO)

# Papel concedido ao aprovar um pedido, quando o admin nao escolhe outro: o de
# MENOS privilegio que abre o portal (diretoria so consulta o financeiro;
# educador so ve os projetos de que e membro). Pergunta em aberto na spec 016.
PAPEL_PADRAO_DO_PORTAL = {
    Portal.FINANCEIRO: "diretoria",
    Portal.ADMINISTRATIVO: "educador",
}
PAPEIS_POR_PORTAL = {
    Portal.FINANCEIRO: ("tesouraria", "diretoria"),
    Portal.ADMINISTRATIVO: ("coordenacao", "educador"),
}


class TipoAtendimento(StrEnum):
    INDIVIDUAL = "Individual"
    FAMILIAR = "Familiar"
    GRUPO = "Grupo"


class StatusAtendimento(StrEnum):
    AGENDADO = "Agendado"
    CONCLUIDO = "Concluído"


class TipoEvento(StrEnum):
    EVENTO = "evento"


class AlvoFicha(StrEnum):
    CRIANCA = "crianca"
    PESSOA = "pessoa"
    PROJETO = "projeto"


# Modelos de ficha de `mdca-telas/src/features/psicologia/fichas.js` e o alvo
# de cada um. A Ficha de Evolucao e conteudo psicossocial (RN08): so quem a
# escreveu e `psicologo` leem — nem `admin`.
MODELOS_DE_FICHA = {
    "evolucao": AlvoFicha.PROJETO,
    # Anamnese infantil (spec 018): entrevista inicial sobre UMA crianca.
    "anamnese": AlvoFicha.CRIANCA,
    "educando": AlvoFicha.CRIANCA,
    "ingresso": AlvoFicha.PESSOA,
    "autonomo": AlvoFicha.PESSOA,
    "trabalho": AlvoFicha.PESSOA,
    "admissao": AlvoFicha.PESSOA,
    "voluntario": AlvoFicha.PESSOA,
}
# Conteudo psicossocial: so a psicologia escreve, e so autor e psicologia leem
# (RN08). A anamnese entra aqui por isso — e historia de vida, gestacao,
# saude e familia de uma crianca, o dado mais sensivel que o sistema guarda.
MODELOS_PSICOSSOCIAIS = frozenset({"evolucao", "anamnese"})


def check_em(coluna: str, valores) -> str:
    """Texto do CHECK a partir da lista — um lugar so para os dois."""
    lista = ", ".join("'" + str(v).replace("'", "''") + "'" for v in valores)
    return f"{coluna} IN ({lista})"
