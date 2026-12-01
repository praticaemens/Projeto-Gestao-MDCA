"""Aplicacao FastAPI do modulo financeiro.

Serve o portal financeiro do frontend (`mdca-telas`, `features/financeiro`):
painel, lancamentos, prestacao de contas, contas financeiras e categorias.
Autentica pelo token emitido pelo modulo pessoas (`app/auth/`).
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import get_settings
from app.routers import (
    administracao,
    cadastros,
    doacoes,
    itens,
    lancamentos,
    orcamentos,
    pedidos_verba,
    relatorios,
    transparencia,
)

settings = get_settings()
logger = logging.getLogger("mdca.financeiro")


class UmSaltoDeProxy:
    """IP real do cliente, confiando em exatamente um salto (copiado do
    modulo pessoas). Le o ULTIMO elemento de `X-Forwarded-For`: e o unico que
    o proxy escreveu; os anteriores vieram do cliente e sao forjaveis."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            cabecalhos = dict(scope.get("headers") or [])
            bruto = cabecalhos.get(b"x-forwarded-for", b"").decode("latin-1")
            saltos = [p.strip() for p in bruto.split(",") if p.strip()]
            if saltos:
                porta = scope["client"][1] if scope.get("client") else 0
                scope["client"] = (saltos[-1], porta)
        await self.app(scope, receive, send)


def criar_app() -> FastAPI:
    publico = not settings.is_production
    app = FastAPI(
        title="MDCA — modulo financeiro",
        version="1.0.0",
        docs_url="/docs" if publico else None,
        redoc_url="/redoc" if publico else None,
        openapi_url="/openapi.json" if publico else None,
    )

    if settings.environment != "local":
        app.add_middleware(UmSaltoDeProxy)
    if settings.cors_origins_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins_list,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type"],
            expose_headers=["Content-Disposition"],
        )

    registrar_tratadores_de_erro(app)

    for modulo in (
        cadastros, lancamentos, itens, orcamentos, relatorios, doacoes, transparencia, administracao, pedidos_verba,
    ):
        app.include_router(modulo.router, prefix="/api/v1")

    @app.get("/saude", tags=["infra"])
    def saude() -> dict[str, str]:
        """Health check do Render. Nao toca no banco de proposito."""
        return {"status": "ok", "ambiente": settings.environment, "modulo": "financeiro"}

    @app.get("/saude/banco", tags=["infra"])
    def saude_do_banco() -> JSONResponse:
        """Conexao, GRANT do contrato e tabelas deste modulo, numa consulta
        so. Devolve o TIPO da excecao, nunca a mensagem: a mensagem do
        SQLAlchemy carrega parametros e pedacos da URL de conexao."""
        from app.core.db import SessionLocal

        try:
            with SessionLocal() as sessao:
                sessao.execute(text("SELECT 1 FROM public.projeto LIMIT 1"))
                sessao.execute(text("SELECT 1 FROM public.lancamento LIMIT 1"))
                corpo: dict[str, str] = {"banco": "ok"}
                if not settings.is_production:
                    corpo["usuario"] = str(sessao.execute(text("SELECT current_user")).scalar())
            return JSONResponse(corpo)
        except Exception as erro:  # noqa: BLE001
            logger.error("falha ao conectar no banco: %s", type(erro.__cause__ or erro).__name__)
            return JSONResponse(
                {"banco": "falhou", "tipo": type(erro.__cause__ or erro).__name__},
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    return app


def registrar_tratadores_de_erro(app: FastAPI) -> None:
    """Mesmo envelope do modulo pessoas:
    `{"erro": {"codigo": ..., "mensagem": ..., "detalhes": [...]}}`."""

    def envelope(codigo: str, mensagem: str, detalhes: list | None = None) -> dict:
        return {"erro": {"codigo": codigo, "mensagem": mensagem, "detalhes": detalhes or []}}

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if isinstance(exc.detail, dict):
            corpo = envelope(
                exc.detail.get("codigo", "erro"), exc.detail.get("mensagem", ""), exc.detail.get("detalhes")
            )
        else:
            corpo = envelope(f"http_{exc.status_code}", str(exc.detail))
        return JSONResponse(corpo, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validacao(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Sem o `input` do Pydantic: ele devolve o valor enviado, que pode
        # ser dado pessoal (nome de doador).
        detalhes = [
            {"campo": ".".join(str(p) for p in e.get("loc", ())[1:]), "erro": e.get("msg", "")}
            for e in exc.errors()
        ]
        return JSONResponse(
            envelope("dados_invalidos", "Confira os campos enviados.", detalhes),
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    @app.exception_handler(Exception)
    async def _inesperado(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("erro nao tratado em %s %s", request.method, request.url.path)
        return JSONResponse(
            envelope("erro_interno", "Algo deu errado. Tente de novo."),
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


app = criar_app()
