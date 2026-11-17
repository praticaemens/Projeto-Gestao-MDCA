"""Rotas de autenticacao — `POST /auth/login` e `GET /auth/eu`.

O algoritmo do login esta no plano.md da spec 001, secao 4. A ordem dos
passos nao e estetica:

  1. normaliza o e-mail;
  2. incrementa o rate limit e para em 429 **antes** de calcular hash;
  3. so entao busca o usuario e confere a senha — contra um hash dummy se o
     e-mail nao existir, para o tempo de resposta nao entregar quem e cliente.

Inverter 2 e 3 faria o proprio rate limit virar um oraculo de tempo, e
calcular bcrypt para tentativa ja bloqueada daria ao atacante um jeito barato
de consumir CPU do servidor.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado
from app.auth.jwt import criar_token
from app.services.rate_limit import dentro_do_limite
from app.core.db import get_db
from app.core.security import HASH_DUMMY, EmailInvalido, normalizar_email, verificar_senha
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.core.security import SenhaInvalida
from app.schemas.auth import CredenciaisDeLogin, RespostaDeLogin, TrocaDeSenha, UsuarioAutenticado
from app.services import usuarios as servico_usuarios

router = APIRouter(tags=["autenticacao"])

# Uma mensagem so para senha errada, e-mail inexistente e conta desativada.
# Distinguir os tres transforma o login numa consulta de quem trabalha na ONG
# — e, no caso da conta desativada, avisa a pessoa errada de que ela existe.
CREDENCIAL_INVALIDA = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail={"codigo": "credenciais_invalidas", "mensagem": "E-mail ou senha incorretos."},
)


def _ip_do_cliente(request: Request) -> str:
    """IP em que o rate limit confia. Quem valida o cabecalho e o middleware
    de um salto (app/main.py); aqui so se le o resultado."""
    return request.client.host if request.client else "desconhecido"


@router.post("/auth/login", response_model=RespostaDeLogin)
def login(
    credenciais: CredenciaisDeLogin,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> RespostaDeLogin:
    try:
        email = normalizar_email(credenciais.email)
    except EmailInvalido:
        # A mensagem do validador pode conter pedaco do endereco digitado e
        # nunca vai para o cliente nem para log (constituicao secao 1).
        # Ainda assim conta no rate limit, pela chave de IP: sem isso,
        # mandar e-mail malformado seria uma forma gratuita de sondar.
        dentro_do_limite(db, email_normalizado=credenciais.email.lower(), ip=_ip_do_cliente(request))
        raise CREDENCIAL_INVALIDA from None

    if not dentro_do_limite(db, email_normalizado=email, ip=_ip_do_cliente(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "codigo": "muitas_tentativas",
                "mensagem": "Muitas tentativas. Espere alguns minutos e tente de novo.",
            },
        )

    usuario = db.scalar(select(Usuario).where(Usuario.email == email))

    if usuario is None:
        # Executa bcrypt de verdade contra um hash descartavel. Nao e
        # `sleep`: o custo precisa ser o mesmo do caminho real, inclusive
        # variando com a carga da maquina.
        verificar_senha(credenciais.senha, HASH_DUMMY)
        raise CREDENCIAL_INVALIDA

    if not verificar_senha(credenciais.senha, usuario.senha_hash):
        raise CREDENCIAL_INVALIDA

    if not usuario.ativo:
        # Mesma resposta de senha errada, de propósito (ver CREDENCIAL_INVALIDA).
        raise CREDENCIAL_INVALIDA

    papeis = db.scalars(
        select(Papel.codigo)
        .join(usuario_papel, usuario_papel.c.papel_id == Papel.id)
        .where(usuario_papel.c.usuario_id == usuario.id)
    ).all()

    return RespostaDeLogin(
        token=criar_token(usuario.id),
        usuario=UsuarioAutenticado(
            id=usuario.id, nome=usuario.nome, email=usuario.email, papeis=sorted(papeis)
        ),
    )


@router.get("/auth/eu", response_model=UsuarioAutenticado)
def eu(usuario: UsuarioLogado) -> UsuarioAutenticado:
    """Quem esta logado agora.

    O frontend usa esta rota para saber se o token ainda vale — e ela responde
    401 tanto para token expirado quanto para acesso revogado, porque a
    dependencia confere `ativo` no banco a cada chamada.
    """
    return usuario


@router.post("/auth/senha", status_code=status.HTTP_204_NO_CONTENT)
def trocar_senha(
    dados: TrocaDeSenha,
    usuario: UsuarioLogado,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    """A propria pessoa troca a senha, confirmando a atual (tela
    Configuracoes). Conta no rate limit do login: senao, com um token
    roubado, esta rota viraria um jeito de adivinhar a senha sem limite."""
    if not dentro_do_limite(db, email_normalizado=usuario.email, ip=_ip_do_cliente(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "codigo": "muitas_tentativas",
                "mensagem": "Muitas tentativas. Espere alguns minutos e tente de novo.",
            },
        )
    try:
        servico_usuarios.trocar_senha(
            db, usuario_id=usuario.id, senha_atual=dados.senha_atual, senha_nova=dados.senha_nova
        )
    except servico_usuarios.SenhaAtualIncorreta:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "codigo": "senha_atual_incorreta",
                "mensagem": "Senha atual incorreta.",
                "detalhes": [{"campo": "senhaAtual", "erro": "Senha atual incorreta."}],
            },
        ) from None
    except SenhaInvalida as erro:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "codigo": "senha_invalida",
                "mensagem": str(erro),
                "detalhes": [{"campo": "senhaNova", "erro": str(erro)}],
            },
        ) from None
    db.commit()
