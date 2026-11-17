"""O que cada pessoa ve: todos os projetos (admin, coordenacao) ou so os de
que e membro (`projeto_membro`). Um lugar so, para criancas, eventos e
equipe filtrarem igual — o filtro e do backend, nunca da tela."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.permissoes import ve_tudo
from app.models.projeto import Projeto
from app.models.projeto_membro import ProjetoMembro
from app.schemas.auth import UsuarioAutenticado
from app.services.projetos import ProjetoNaoEncontrado

__all__ = ["ForaDoEscopo", "ProjetoNaoEncontrado", "exigir_projeto", "projetos_visiveis", "ve_projeto"]


class ForaDoEscopo(Exception):
    """O registro existe, mas e de projeto que a pessoa nao ve. A rota
    responde 404, e nao 403: dizer "existe, mas nao e seu" ja entrega dado."""


def projetos_do_usuario(db: Session, usuario_id: int) -> set[int]:
    return set(db.scalars(select(ProjetoMembro.projeto_id).where(ProjetoMembro.usuario_id == usuario_id)))


def projetos_visiveis(db: Session, usuario: UsuarioAutenticado) -> set[int] | None:
    """`None` = todos."""
    if ve_tudo(usuario.papeis):
        return None
    return projetos_do_usuario(db, usuario.id)


def ve_projeto(db: Session, usuario: UsuarioAutenticado, projeto_id: int | None) -> bool:
    visiveis = projetos_visiveis(db, usuario)
    return visiveis is None or (projeto_id is not None and projeto_id in visiveis)


def exigir_projeto(db: Session, projeto_id: int, *, ativo: bool | None = None) -> Projeto:
    projeto = db.get(Projeto, projeto_id)
    if projeto is None or (ativo is not None and projeto.ativo != ativo):
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    return projeto
