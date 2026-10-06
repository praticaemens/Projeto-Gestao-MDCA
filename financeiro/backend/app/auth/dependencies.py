"""Dependencias de autenticacao e autorizacao.

**A consulta e SQL cru, de proposito.** Nao existe model SQLAlchemy para
`pessoas.usuario` neste modulo, e nao pode existir: qualquer tabela declarada
no `Base` deste modulo entra no `target_metadata` do Alembic, e o autogenerate
passaria a querer CRIAR `pessoas.usuario` — uma migration do financeiro
mexendo no schema do outro time. O filtro em `migrations/env.py` restringe o
autogenerate ao schema `financeiro`, o que ja barraria, mas depender de duas
camadas para evitar um acidente desse tamanho e pouco. Sem model, sem risco.

**As colunas sao listadas uma a uma, nao `SELECT *`.** O `GRANT` do contrato e
por coluna: este modulo le `id`, `nome`, `email` e `ativo` de `usuario`, e NAO
le `senha_hash`. Um `SELECT *` falharia com erro de privilegio — e é bom que
falhe, mas melhor nem tentar.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.jwt import SegredoAusente, ler_token
from app.core.db import get_db
from app.schemas.auth import UsuarioAutenticado

_portador = HTTPBearer(auto_error=False, description="Bearer <token>")

NAO_AUTENTICADO = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail={"codigo": "nao_autenticado", "mensagem": "Faca login para continuar."},
    headers={"WWW-Authenticate": "Bearer"},
)

# Lista explicita de colunas: o GRANT do contrato e por coluna.
_CONSULTA = text(
    """
    SELECT u.id, u.nome, u.email, u.ativo, p.codigo AS papel
    FROM pessoas.usuario u
    LEFT JOIN pessoas.usuario_papel up ON up.usuario_id = u.id
    LEFT JOIN pessoas.papel p ON p.id = up.papel_id
    WHERE u.id = :id
    """
)


def obter_usuario_atual(
    credenciais: Annotated[HTTPAuthorizationCredentials | None, Depends(_portador)],
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioAutenticado:
    """Identifica quem esta logado, conferindo `ativo` no banco a CADA
    requisicao.

    Nao cachear. E essa leitura por requisicao que faz a revogacao de acesso
    (US-04 do modulo pessoas) valer imediatamente nos dois modulos — com
    cache, a pessoa revogada continuaria entrando aqui pela janela do cache.
    """
    if credenciais is None:
        raise NAO_AUTENTICADO

    try:
        usuario_id = ler_token(credenciais.credentials)
    except SegredoAusente:
        # 503 e nao 401: nao e o cliente que esta errado, e o deploy. A
        # mensagem nomeia a variavel para ninguem perder uma tarde nisso.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "codigo": "servico_sem_configuracao",
                "mensagem": "Autenticacao indisponivel: JWT_SECRET nao configurada neste servico.",
            },
        ) from None

    if usuario_id is None:
        raise NAO_AUTENTICADO

    linhas = db.execute(_CONSULTA, {"id": usuario_id}).all()
    if not linhas:
        raise NAO_AUTENTICADO

    primeira = linhas[0]
    if not primeira.ativo:
        raise NAO_AUTENTICADO

    return UsuarioAutenticado(
        id=primeira.id,
        nome=primeira.nome,
        email=primeira.email,
        papeis=sorted({linha.papel for linha in linhas if linha.papel}),
    )


UsuarioLogado = Annotated[UsuarioAutenticado, Depends(obter_usuario_atual)]


def exige_papeis(*codigos: str):
    """Autorizacao por papel do schema `pessoas`.

    Enquanto este modulo nao tiver os proprios papeis (Diretoria, Tesouraria,
    Coordenador, Admin) mapeados numa tabela do schema `financeiro`, e por
    aqui que se restringe rota. A autorizacao e sempre no backend — esconder
    botao no frontend nao e controle de acesso.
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
