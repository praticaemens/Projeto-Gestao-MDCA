"""Dependencias de autenticacao e autorizacao das rotas.

Regra que manda aqui (pessoas/CLAUDE.md e plano.md 001 secao 4): **toda rota
protegida confere `usuario.ativo` no banco, a cada requisicao**. Revogar
acesso (US-04) precisa valer no proximo clique, nao quando o token expirar.
Os papeis vem da mesma consulta, pelo mesmo motivo — se vivessem dentro do
token, trocar o papel de alguem so faria efeito no proximo login.

Custo aceito e registrado no plano: toda rota autenticada depende do Postgres
estar de pe, nao so o login.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt import ler_token
from app.core.db import get_db
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.schemas.auth import UsuarioAutenticado

# `auto_error=False`: sem isto o FastAPI devolve o 403 dele, fora do envelope
# de erro do projeto. Preferimos 401 com o envelope, igual ao resto da API.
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

    usuario_id = ler_token(credenciais.credentials)
    if usuario_id is None:
        raise NAO_AUTENTICADO

    # Uma consulta so: dados do usuario + papeis. O LEFT JOIN importa —
    # usuario sem papel nenhum existe (recem-criado) e precisa ser 401/403
    # por falta de papel, nao sumir da consulta.
    linhas = db.execute(
        select(Usuario.id, Usuario.nome, Usuario.email, Usuario.ativo, Papel.codigo)
        .outerjoin(usuario_papel, usuario_papel.c.usuario_id == Usuario.id)
        .outerjoin(Papel, Papel.id == usuario_papel.c.papel_id)
        .where(Usuario.id == usuario_id)
    ).all()

    if not linhas:
        # Nao deveria acontecer (RN01: usuario nunca e excluido), mas um token
        # valido apontando para linha inexistente nao pode virar 500.
        raise NAO_AUTENTICADO

    primeira = linhas[0]
    if not primeira.ativo:
        raise NAO_AUTENTICADO

    return UsuarioAutenticado(
        id=primeira.id,
        nome=primeira.nome,
        email=primeira.email,
        papeis=sorted({linha.codigo for linha in linhas if linha.codigo}),
    )


UsuarioLogado = Annotated[UsuarioAutenticado, Depends(obter_usuario_atual)]


def exige_papeis(*codigos: str):
    """Dependencia de autorizacao por papel.

    Uso:
        @router.get("/usuarios", dependencies=[Depends(exige_papeis("admin"))])

    Isto e a autorizacao de verdade — a do backend. O frontend esconder um
    botao nao e controle de acesso (pessoas/CLAUDE.md).
    """
    permitidos = frozenset(codigos)

    def verificar(usuario: UsuarioLogado) -> UsuarioAutenticado:
        if permitidos.isdisjoint(usuario.papeis):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "codigo": "sem_permissao",
                    "mensagem": "Seu perfil nao tem acesso a esta operacao.",
                },
            )
        return usuario

    return verificar


_MENSAGENS = {
    "administrar": "So a administracao pode fazer isso.",
    "gerir": "Seu perfil nao pode alterar projetos, criancas ou eventos.",
    "ver_equipe": "Seu perfil nao tem acesso a lista de pessoas.",
    "ver_criancas": "Seu perfil nao tem acesso ao cadastro de criancas.",
    "preencher_fichas": "Seu perfil nao tem acesso as fichas.",
    "atender": "Atendimentos sao restritos a psicologia.",
}


def exige(permissao: str):
    """Mesma forma do financeiro (`financeiro/backend/app/auth/dependencies.py`):
    a regra mora em `app/auth/permissoes.py`, a rota pede pelo nome.
    Autorizacao sempre no backend — esconder botao na tela nao e controle."""
    if permissao not in _MENSAGENS:
        raise ValueError(f"permissao desconhecida: {permissao}")

    def verificar(atual: UsuarioLogado) -> UsuarioAutenticado:
        if not getattr(atual.permissoes, permissao):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"codigo": "sem_permissao", "mensagem": _MENSAGENS[permissao]},
            )
        return atual

    return verificar


PodeAdministrar = Annotated[UsuarioAutenticado, Depends(exige("administrar"))]
PodeGerir = Annotated[UsuarioAutenticado, Depends(exige("gerir"))]
PodeVerEquipe = Annotated[UsuarioAutenticado, Depends(exige("ver_equipe"))]
PodeVerCriancas = Annotated[UsuarioAutenticado, Depends(exige("ver_criancas"))]
PodePreencherFichas = Annotated[UsuarioAutenticado, Depends(exige("preencher_fichas"))]
PodeAtender = Annotated[UsuarioAutenticado, Depends(exige("atender"))]
