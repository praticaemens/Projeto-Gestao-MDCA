"""Servico de projetos (spec 002).

Regra que molda este arquivo: **projeto nunca e excluido** (RN01/RN03). Ele
e desativado, continua no historico e continua sendo referenciado pelos
ciclos ja criados e pelo modulo financeiro, que le `pessoas.projeto` direto
no banco, inclusive anos depois. Por isso nao existe funcao de exclusao aqui
— e a role `pessoas_app` tambem nao tem `DELETE` nessa tabela (migration
0002), entao nem por engano.
"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.eixo_atuacao import EixoAtuacao
from app.models.projeto import TIPOS, Projeto
from app.models.projeto_membro import PAPEIS_NO_PROJETO, ProjetoMembro
from app.models.usuario import Usuario
from app.services.auditoria import foto, registrar, registrar_mudanca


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


# ------------------------------------------------------------------ spec 016
# Criacao e edicao de projeto e a equipe de cada projeto (`projeto_membro`),
# pedidos pelas telas do mdca-telas. Mesmo formato de auditoria do financeiro
# (`antes`/`depois`).

CAMPOS_PROJETO = ("nome", "tipo", "eixo_atuacao_id", "descricao", "ativo")


class DadoInvalido(Exception):
    pass


class UsuarioNaoEncontrado(Exception):
    pass


def _conferir(db: Session, *, tipo: str | None, eixo_atuacao_id: int | None) -> None:
    if tipo is not None and tipo not in TIPOS:
        raise DadoInvalido("Tipo de projeto invalido.")
    if eixo_atuacao_id is not None and db.get(EixoAtuacao, eixo_atuacao_id) is None:
        raise DadoInvalido("Eixo de atuacao inexistente.")


def criar(db: Session, *, autor_id: int, nome: str, tipo: str, eixo_atuacao_id: int, descricao: str | None) -> Projeto:
    _conferir(db, tipo=tipo, eixo_atuacao_id=eixo_atuacao_id)
    projeto = Projeto(nome=nome, tipo=tipo, eixo_atuacao_id=eixo_atuacao_id, descricao=descricao)
    db.add(projeto)
    db.flush()
    registrar_mudanca(db, autor_id, "criar", "projeto", projeto.id, depois=foto(projeto, CAMPOS_PROJETO))
    return projeto


def editar(db: Session, *, autor_id: int, projeto_id: int, campos: dict) -> Projeto:
    projeto = db.execute(select(Projeto).where(Projeto.id == projeto_id).with_for_update()).scalar_one_or_none()
    if projeto is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    _conferir(db, tipo=campos.get("tipo"), eixo_atuacao_id=campos.get("eixo_atuacao_id"))
    antes = foto(projeto, CAMPOS_PROJETO)
    for campo, valor in campos.items():
        if campo in CAMPOS_PROJETO and (valor is not None or campo == "descricao"):
            setattr(projeto, campo, valor)
    db.flush()
    registrar_mudanca(db, autor_id, "atualizar", "projeto", projeto.id, antes=antes, depois=foto(projeto, CAMPOS_PROJETO))
    return projeto


def definir_coordenador(db: Session, *, autor_id: int, projeto_id: int, usuario_id: int | None) -> None:
    """Um coordenador por projeto: quem era vira `membro`, o novo vira
    `coordenador` (entrando na equipe, se ainda nao estava)."""
    atuais = list(
        db.scalars(
            select(ProjetoMembro)
            .where(ProjetoMembro.projeto_id == projeto_id, ProjetoMembro.papel == "coordenador")
            .with_for_update()
        )
    )
    if usuario_id is not None and any(m.usuario_id == usuario_id for m in atuais) and len(atuais) == 1:
        return
    for membro in atuais:
        if membro.usuario_id != usuario_id:
            membro.papel = "membro"
    if usuario_id is not None:
        adicionar_membro(db, autor_id=autor_id, projeto_id=projeto_id, usuario_id=usuario_id, papel="coordenador")
    db.flush()
    registrar_mudanca(
        db, autor_id, "definir_coordenacao", "projeto", projeto_id,
        antes={"coordenador_id": atuais[0].usuario_id if atuais else None},
        depois={"coordenador_id": usuario_id},
    )


def adicionar_membro(db: Session, *, autor_id: int, projeto_id: int, usuario_id: int, papel: str = "membro") -> bool:
    """Idempotente. Devolve se houve mudanca."""
    if papel not in PAPEIS_NO_PROJETO:
        raise DadoInvalido("Papel no projeto invalido.")
    if db.get(Projeto, projeto_id) is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    if db.get(Usuario, usuario_id) is None:
        raise UsuarioNaoEncontrado(f"Usuario {usuario_id} nao existe.")
    membro = db.get(ProjetoMembro, (projeto_id, usuario_id))
    if membro is not None:
        if membro.papel == papel:
            return False
        antes = {"papel": membro.papel}
        membro.papel = papel
        db.flush()
        registrar_mudanca(db, autor_id, "mudar_papel_no_projeto", "projeto_membro", projeto_id,
                          antes={**antes, "usuario_id": usuario_id}, depois={"papel": papel, "usuario_id": usuario_id})
        return True
    db.add(ProjetoMembro(projeto_id=projeto_id, usuario_id=usuario_id, papel=papel, adicionado_por=autor_id))
    db.flush()
    registrar_mudanca(db, autor_id, "adicionar_membro", "projeto_membro", projeto_id,
                      depois={"usuario_id": usuario_id, "papel": papel})
    return True


def remover_membro(db: Session, *, autor_id: int, projeto_id: int, usuario_id: int) -> bool:
    """Apaga o vinculo (como `usuario_papel`); a historia fica na auditoria."""
    removido = db.execute(
        delete(ProjetoMembro)
        .where(ProjetoMembro.projeto_id == projeto_id, ProjetoMembro.usuario_id == usuario_id)
        .returning(ProjetoMembro.papel)
    ).scalar_one_or_none()
    if removido is None:
        return False
    registrar_mudanca(db, autor_id, "remover_membro", "projeto_membro", projeto_id,
                      antes={"usuario_id": usuario_id, "papel": removido})
    return True
