"""Aplicacao FastAPI do modulo pessoas.

Tres coisas aqui nao sao enfeite e estao explicadas onde acontecem: o
middleware que decide em que IP confiar, o envelope unico de erro, e o
desligamento da documentacao em producao.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import get_settings
from app.routers import (
    atendimentos,
    auth,
    criancas,
    eventos,
    familias,
    fichas,
    fila,
    fotos,
    frequencia,
    matriculas,
    organizacao,
    projetos,
    solicitacoes,
    usuarios,
)

settings = get_settings()
logger = logging.getLogger("mdca.pessoas")


class UmSaltoDeProxy:
    """Descobre o IP real do cliente confiando em **exatamente um salto**.

    Exigencia do plano.md 001 secao 4, e nao detalhe de infraestrutura: sem
    ela o rate limit por IP e decorativo, porque o atacante manda um
    `X-Forwarded-For` diferente a cada requisicao e nunca bate o teto.

    Por que o **ultimo** elemento e nao o primeiro: cada proxy ANEXA a direita
    o IP de quem falou com ele. Com o Render na frente, um cliente honesto
    produz `X-Forwarded-For: <cliente>`; um cliente que forja o cabecalho
    produz `<forjado>, <cliente real>`, porque o Render acrescenta o IP do
    socket de verdade no fim. O ultimo elemento e o unico que o proxy escreveu
    — os anteriores sao texto que veio do cliente. Ler o primeiro, que e o
    padrao de varias bibliotecas, e ler exatamente o campo forjavel.

    Em `local` o middleware nao entra: nao ha proxy, e o IP do socket ja e o
    do cliente.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            cabecalhos = dict(scope.get("headers") or [])
            bruto = cabecalhos.get(b"x-forwarded-for", b"").decode("latin-1")
            saltos = [pedaco.strip() for pedaco in bruto.split(",") if pedaco.strip()]
            if saltos:
                porta = scope["client"][1] if scope.get("client") else 0
                scope["client"] = (saltos[-1], porta)
        await self.app(scope, receive, send)


def criar_app() -> FastAPI:
    # `/docs` e `/redoc` ficam fora do ar em producao: eles descrevem o
    # formato dos dados de crianca, e "e so documentacao" nao muda isso
    # (PADROES_TECNICOS.md secao 2).
    publico = not settings.is_production

    app = FastAPI(
        title="MDCA — modulo pessoas",
        version="0.1.0",
        docs_url="/docs" if publico else None,
        redoc_url="/redoc" if publico else None,
        openapi_url="/openapi.json" if publico else None,
    )

    if not settings.environment == "local":
        app.add_middleware(UmSaltoDeProxy)

    # CORS restrito a origem do frontend. Nunca `["*"]`: o guia do professor
    # usa curinga, e a constituicao proibe explicitamente (CONTEXTO secao 8.2).
    if settings.cors_origins_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins_list,
            allow_credentials=False,  # o token vai no header, nao em cookie
            # PUT: grade de dias do ciclo. DELETE: so vinculos (papel de
            # usuario, membro de projeto) — nenhum recurso de pessoa, crianca
            # ou projeto tem rota de exclusao.
            allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type"],
        )

    registrar_tratadores_de_erro(app)

    for router in (
        auth.router, usuarios.router, projetos.router, organizacao.router,
        criancas.router, eventos.router, solicitacoes.router, fichas.router, atendimentos.router,
        # Specs 003 a 006: familias e ficha da crianca, fila, matriculas, frequencia.
        familias.router, fila.router, matriculas.router, frequencia.router,
        # Spec 017: fotos de perfil e capa, servidas pelo backend (nunca bucket publico).
        fotos.router,
    ):
        app.include_router(router, prefix="/api/v1")

    @app.get("/saude", tags=["infra"])
    def saude() -> dict[str, str]:
        """Usada pelo health check do Render. Nao toca no banco de proposito:
        ela responde "o processo esta de pe", e nao "o banco esta de pe" —
        se o Supabase piscar, derrubar o servico junto so piora."""
        return {"status": "ok", "ambiente": settings.environment}

    return app


def registrar_tratadores_de_erro(app: FastAPI) -> None:
    """Todo erro sai no envelope unico do projeto (PADROES_TECNICOS.md secao 2):

        {"erro": {"codigo": ..., "mensagem": ..., "detalhes": [...]}}

    O frontend reage pelo `codigo`, nunca pela mensagem — por isso o codigo e
    estavel e a mensagem e livre.
    """

    def envelope(codigo: str, mensagem: str, detalhes: list | None = None) -> dict:
        return {"erro": {"codigo": codigo, "mensagem": mensagem, "detalhes": detalhes or []}}

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        # As rotas levantam `detail` como dict {"codigo", "mensagem"}; o
        # FastAPI levanta 404/405 com `detail` string.
        if isinstance(exc.detail, dict):
            corpo = envelope(
                exc.detail.get("codigo", "erro"),
                exc.detail.get("mensagem", ""),
                exc.detail.get("detalhes"),
            )
        else:
            corpo = envelope(f"http_{exc.status_code}", str(exc.detail))
        return JSONResponse(corpo, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validacao(request: Request, exc: RequestValidationError) -> JSONResponse:
        # `exc.errors()` carrega o valor enviado em `input` — no login isso e
        # a senha em texto puro. So campo e mensagem saem daqui.
        detalhes = [
            {"campo": ".".join(str(p) for p in erro.get("loc", ())[1:]), "erro": erro.get("msg", "")}
            for erro in exc.errors()
        ]
        return JSONResponse(
            envelope("dados_invalidos", "Confira os campos enviados.", detalhes),
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    @app.exception_handler(Exception)
    async def _inesperado(request: Request, exc: Exception) -> JSONResponse:
        # `exc_info` vai para o log do servidor (stack trace, sem corpo da
        # requisicao); o cliente recebe so o codigo generico. A mensagem de
        # uma excecao do SQLAlchemy pode conter os parametros do comando,
        # inclusive `senha_hash` — nunca vai para a resposta.
        logger.exception("erro nao tratado em %s %s", request.method, request.url.path)
        return JSONResponse(
            envelope("erro_interno", "Algo deu errado. Tente de novo."),
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


app = criar_app()
