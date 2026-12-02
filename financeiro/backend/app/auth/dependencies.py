"""Dependencias de autenticacao e autorizacao.

Le `usuario`/`usuario_papel`/`papel` so pelas colunas concedidas
(`senha_hash` de fora). Desde a migration 0002 os papeis do financeiro
(`tesouraria`, `diretoria`) moram na mesma `usuario_papel` dos de pessoas. **A cada requisicao, sem cache**: e o que faz a
revogacao de acesso em pessoas valer aqui no proximo request.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import permissoes
from app.auth.jwt import SegredoAusente, ler_token
from app.core.db import get_db
from app.core.erros import erro
from app.models.compartilhado import papel, projeto_membro, usuario, usuario_papel
from app.models.dominio import PapelFinanceiro
from app.schemas.auth import Permissoes, UsuarioAutenticado

_portador = HTTPBearer(auto_error=False, description="Bearer <token>")

NAO_AUTENTICADO = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail={"codigo": "nao_autenticado", "mensagem": "Faca login para continuar."},
    headers={"WWW-Authenticate": "Bearer"},
)


def obter_usuario_atual(
    credenciais: Annotated[HTTPAuthorizationCredentials | None, Depends(_portador)],
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioAutenticado:
    if credenciais is None:
        raise NAO_AUTENTICADO
    try:
        usuario_id = ler_token(credenciais.credentials)
    except SegredoAusente:
        # 503 e nao 401: o errado e o deploy, nao o cliente.
        raise erro(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "servico_sem_configuracao",
            "Autenticacao indisponivel: JWT_SECRET nao configurada neste servico.",
        ) from None
    if usuario_id is None:
        raise NAO_AUTENTICADO

    linhas = db.execute(
        select(usuario.c.id, usuario.c.nome, usuario.c.email, usuario.c.ativo, papel.c.codigo)
        .select_from(usuario)
        .outerjoin(usuario_papel, usuario_papel.c.usuario_id == usuario.c.id)
        .outerjoin(papel, papel.c.id == usuario_papel.c.papel_id)
        .where(usuario.c.id == usuario_id)
    ).all()
    if not linhas or not linhas[0].ativo:
        raise NAO_AUTENTICADO

    papeis = sorted({linha.codigo for linha in linhas if linha.codigo})
    projetos_ids = []
    projetos_membro_ids = []
    if {"coordenacao", "educador", "psicologo"} & set(papeis):
        vinculos = db.execute(
            select(projeto_membro.c.projeto_id, projeto_membro.c.papel).where(
                projeto_membro.c.usuario_id == usuario_id
            )
        ).all()
        projetos_membro_ids = sorted({v.projeto_id for v in vinculos})
        if "coordenacao" in papeis:
            projetos_ids = sorted({v.projeto_id for v in vinculos if v.papel == "coordenador"})
    return UsuarioAutenticado(
        id=linhas[0].id,
        nome=linhas[0].nome,
        email=linhas[0].email,
        papeis=papeis,
        papeis_financeiro=[p for p in papeis if p in set(PapelFinanceiro)],
        projetos_ids=projetos_ids,
        projetos_membro_ids=projetos_membro_ids,
        permissoes=Permissoes(**permissoes.calcular(papeis)),
    )


UsuarioLogado = Annotated[UsuarioAutenticado, Depends(obter_usuario_atual)]

_MENSAGENS = {
    "ver": "Seu perfil nao tem acesso ao portal financeiro.",
    "lancar": "Seu perfil nao pode registrar ou alterar lancamentos.",
    "prestacao_contas": "Seu perfil nao tem permissao para consultar a prestacao de contas.",
    "administrar": "So a administracao do portal pode fazer isso.",
    "pedir_verba": "Seu perfil nao pode pedir verba.",
    "aprovar_verba": "So o perfil financeiro (tesouraria, diretoria) aprova pedidos de verba.",
}


def exige(permissao: str):
    """Autorizacao sempre no backend — esconder botao na tela nao e controle
    de acesso."""
    if permissao not in _MENSAGENS:
        raise ValueError(f"permissao desconhecida: {permissao}")

    def verificar(atual: UsuarioLogado) -> UsuarioAutenticado:
        if not getattr(atual.permissoes, permissao):
            raise erro(status.HTTP_403_FORBIDDEN, "sem_permissao", _MENSAGENS[permissao])
        return atual

    return verificar


PodeVer = Annotated[UsuarioAutenticado, Depends(exige("ver"))]
PodeLancar = Annotated[UsuarioAutenticado, Depends(exige("lancar"))]
PodePrestacao = Annotated[UsuarioAutenticado, Depends(exige("prestacao_contas"))]
PodeAdministrar = Annotated[UsuarioAutenticado, Depends(exige("administrar"))]
PodePedirVerba = Annotated[UsuarioAutenticado, Depends(exige("pedir_verba"))]
PodeAprovarVerba = Annotated[UsuarioAutenticado, Depends(exige("aprovar_verba"))]


def _pedir_ou_aprovar(atual: UsuarioLogado) -> UsuarioAutenticado:
    """Lista e detalhe dos pedidos: quem pede ve os dos seus projetos; quem
    aprova ve todos. O recorte e do servico (`pedidos_verba.consulta_visivel`)."""
    if not (atual.permissoes.pedir_verba or atual.permissoes.aprovar_verba):
        raise erro(status.HTTP_403_FORBIDDEN, "sem_permissao", "Seu perfil nao tem acesso a pedidos de verba.")
    return atual


PodeVerPedidos = Annotated[UsuarioAutenticado, Depends(_pedir_ou_aprovar)]
