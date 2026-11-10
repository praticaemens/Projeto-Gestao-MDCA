"""Servico de projetos (spec 002).

Regra que molda este arquivo: **projeto nunca e excluido** (RN01/RN03). Ele
e desativado, continua no historico e continua sendo referenciado pelos
ciclos ja criados e pelo modulo financeiro, que le `pessoas.projeto` direto
no banco, inclusive anos depois. Por isso nao existe funcao de exclusao aqui
— e a role `pessoas_app` tambem nao tem `DELETE` nessa tabela (migration
0002), entao nem por engano.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.projeto import Projeto
from app.services.auditoria import registrar


class ProjetoNaoEncontrado(Exception):
    pass


def definir_ativo(
    db: Session, *, autor_id: int | None, projeto_id: int, ativo: bool
) -> tuple[Projeto, bool]:
    """Liga ou desliga um projeto. Devolve o projeto e se houve mudanca.

    Trava a linha antes de decidir (`FOR UPDATE`), pelo mesmo motivo de
    `usuarios.definir_ativo`: ler o valor e comparar perde a corrida com uma
    operacao concorrente — a desativacao ve "ja esta como eu quero", responde
    "sem mudanca", e o projeto continua ativo sem auditoria nenhuma.

    Nao precisa do advisory lock de admins: nao ha contagem minima a
    preservar aqui, so a linha em si.
    """
    projeto = db.execute(
        select(Projeto).where(Projeto.id == projeto_id).with_for_update()
    ).scalar_one_or_none()
    if projeto is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")

    if projeto.ativo == ativo:
        return projeto, False

    projeto.ativo = ativo
    db.flush()
    registrar(
        db,
        autor_id,
        "ativar" if ativo else "desativar",
        "projeto",
        projeto.id,
        {"nome": projeto.nome, "ativo": ativo},
    )
    return projeto, True
