"""Escopo de projeto das rotas financeiras.

Os vínculos vêm de ``projeto_membro`` e são carregados durante a autenticação
de cada requisição. Este módulo aplica os IDs ao SQL antes de paginação,
agregação ou leitura de arquivos. Nenhum vínculo é copiado para o Financeiro.
"""

from dataclasses import replace

from fastapi import status
from sqlalchemy import Select

from app.core.erros import erro
from app.models.dominio import PapelFinanceiro
from app.schemas.auth import UsuarioAutenticado
from app.services.filtros import FiltroProjeto


def _escopo_global(usuario: UsuarioAutenticado, *, escrita: bool) -> bool:
    papeis = set(usuario.papeis)
    if "admin" in papeis or PapelFinanceiro.TESOURARIA in papeis:
        return True
    return not escrita and PapelFinanceiro.DIRETORIA in papeis


def exigir_projeto(
    usuario: UsuarioAutenticado, projeto_id: int | None, *, escrita: bool = False
) -> None:
    """Nega projeto fora do vínculo; ``None`` representa Financeiro Geral."""
    if _escopo_global(usuario, escrita=escrita):
        return
    if (
        "coordenacao" in usuario.papeis
        and projeto_id is not None
        and projeto_id in usuario.projetos_ids
    ):
        return
    raise erro(
        status.HTTP_403_FORBIDDEN,
        "projeto_sem_acesso",
        "Seu perfil não tem acesso a este projeto financeiro.",
    )


def aplicar_escopo(
    consulta: Select,
    coluna_projeto,
    usuario: UsuarioAutenticado,
    *,
    escrita: bool = False,
) -> Select:
    """Restringe consultas amplas a projetos vinculados antes do cálculo."""
    if _escopo_global(usuario, escrita=escrita):
        return consulta
    if "coordenacao" not in usuario.papeis:
        return consulta.where(coluna_projeto.in_([]))
    return consulta.where(coluna_projeto.in_(usuario.projetos_ids))


def escopar_filtro_projeto(
    filtro: FiltroProjeto, usuario: UsuarioAutenticado, *, escrita: bool = False
) -> FiltroProjeto:
    """Aplica o vínculo a filtros ``id``/``geral``/``todos`` já interpretados."""
    if _escopo_global(usuario, escrita=escrita):
        return filtro
    if filtro.geral:
        exigir_projeto(usuario, None, escrita=escrita)
    if filtro.projeto_id is not None:
        exigir_projeto(usuario, filtro.projeto_id, escrita=escrita)
    if "coordenacao" not in usuario.papeis:
        return replace(filtro, projetos_permitidos=())
    return replace(filtro, projetos_permitidos=tuple(usuario.projetos_ids))
