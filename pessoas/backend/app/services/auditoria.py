"""Unico ponto de escrita em log_auditoria (RN09/RN14) — plano.md 001 secao 5.

Nenhum router ou service instancia LogAuditoria fora deste arquivo. E nada
aqui chama commit(): quem chama faz um commit so, cobrindo a escrita de
negocio e o registro de auditoria.

Vocabulario de `acao` em uso (texto livre por decisao do plano, secao 2.7):
criar, editar, ativar, desativar, conceder_papel, revogar_papel,
revogar_acesso, reativar_acesso, definir_dias_atividade, encerrar.

`encerrar` e a rotina diaria de ciclos vencidos (`usuario_id` NULL, acao de
sistema). A troca de responsavel de projeto entra em `editar`, com
`responsavel_id_anterior` e `responsavel_id` no detalhe.

`definir_dias_atividade` e registrada com `entidade="ciclo"` e
`entidade_id` = id do ciclo (a grade e do ciclo; os ids de `dia_atividade`
mudam a cada PUT), e detalhe `{"antes": [...], "depois": [...]}`.

Excecao conhecida: o seed de dados ficticios (`seeds/dados_ficticios.py`)
audita a grade como `criar` sobre `dia_atividade`, uma linha por dia
criado — ele insere dia a dia, de forma idempotente, e nao passa pelo
servico. So existe em banco de desenvolvimento; quem consultar auditoria de
grade em producao procura `definir_dias_atividade`.
"""

from typing import Any

from sqlalchemy.orm import Session

from app.models.log_auditoria import LogAuditoria

# Specs futuras IMPORTAM a constante, nunca reescrevem a string: erro de
# digitacao vira erro de import, nao vazamento silencioso (RN08).
ENTIDADE_ATENDIMENTO_CONTEUDO = "atendimento_conteudo"
ENTIDADES_CONFIDENCIAIS = frozenset({ENTIDADE_ATENDIMENTO_CONTEUDO})

# Fragmentos de nome de campo, nao nomes exatos: a revisao adversarial
# mostrou que uma rota futura de troca de senha passaria `senha` ou
# `nova_senha` num diff generico e gravaria a senha em claro numa tabela
# retida por 20 anos. Comparado em minusculas, sem espacos em volta.
CAMPOS_NUNCA_LOGADOS = ("senha", "password", "token", "segredo", "secret")


def _nunca_logado(chave: object) -> bool:
    if not isinstance(chave, str):
        return False
    limpa = chave.strip().lower()
    return any(fragmento in limpa for fragmento in CAMPOS_NUNCA_LOGADOS)


def _sem_campos_nunca_logados(valor: Any) -> Any:
    # Recursivo: um diff no formato {"antes": {...}, "depois": {...}}
    # esconderia senha_hash um nivel abaixo de um filtro so de topo.
    if isinstance(valor, dict):
        return {
            chave: _sem_campos_nunca_logados(item)
            for chave, item in valor.items()
            if not _nunca_logado(chave)
        }
    if isinstance(valor, list | tuple):
        return [_sem_campos_nunca_logados(item) for item in valor]
    return valor


def registrar(
    db: Session,
    usuario_id: int | None,
    acao: str,
    entidade: str,
    entidade_id: int,
    detalhes: dict[str, Any] | None = None,
) -> None:
    """`usuario_id=None` = acao de sistema, sem operador humano (hoje, so o
    bootstrap do primeiro admin). Usa a `db` recebida, nunca abre sessao
    propria."""
    entidade = entidade.strip().lower()
    if entidade in ENTIDADES_CONFIDENCIAIS:
        detalhes = None
    elif detalhes:
        detalhes = _sem_campos_nunca_logados(detalhes)

    db.add(
        LogAuditoria(
            usuario_id=usuario_id,
            acao=acao,
            entidade=entidade,
            entidade_id=entidade_id,
            detalhes_json=detalhes or None,
        )
    )
