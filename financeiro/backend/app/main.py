"""Aplicacao FastAPI do modulo financeiro.

Autenticacao ligada desde 2026-10-06: valida o token emitido pelo modulo
pessoas e confere `ativo` e papeis no banco a cada requisicao
(`app/auth/`, e `docs/PADROES_TECNICOS.md` secao 3).

**Ainda nao ha rota de dominio** — lancamento, rubrica e prestacao de contas
sao deste time e precisam de spec. O que existe em `app/routers/contrato.py`
e a leitura da superficie do contrato com o modulo pessoas, nao dominio
financeiro.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import get_settings
from app.routers import contrato

settings = get_settings()
logger = logging.getLogger("mdca.financeiro")


class UmSaltoDeProxy:
    """IP real do cliente, confiando em exatamente um salto.

    Copiado do modulo pessoas (`pessoas/backend/app/main.py`) — se um dia
    este modulo tiver rate limit por IP, ele so vale com isto no lugar.

    Le o **ultimo** elemento de `X-Forwarded-For`, nao o primeiro: cada proxy
    anexa a direita o IP de quem falou com ele, entao o ultimo e o unico que
    o proxy escreveu. Os anteriores vieram do cliente e sao forjaveis.
    """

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
        version="0.1.0",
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
            allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type"],
        )

    registrar_tratadores_de_erro(app)

    app.include_router(contrato.router, prefix="/api/v1")

    @app.get("/saude/banco", tags=["infra"])
    def saude_do_banco() -> JSONResponse:
        """Diz se a conexao com o banco funciona — e so isso.

        Existe porque `/saude` NAO toca o banco de proposito (se o Supabase
        piscar, derrubar o servico junto so piora), e porque sem log de
        producao a mao nao havia como distinguir "credencial errada" de
        "privilegio faltando" de "codigo quebrado": os tres viram 500.

        A consulta le `pessoas.projeto`, nao `SELECT 1`: assim um GRANT
        faltando tambem aparece aqui, em vez de so a falha de conexao.

        **Devolve o TIPO da excecao, nunca a mensagem.** A mensagem de um erro
        do SQLAlchemy carrega os parametros do comando e pedacos da URL de
        conexao; o nome da classe (`OperationalError`, `InsufficientPrivilege`)
        e o que importa para diagnosticar e nao vaza nada.
        """
        from sqlalchemy import text as _text

        from app.core.db import SessionLocal

        try:
            with SessionLocal() as sessao:
                # `SELECT 1` nao serve: ele passa mesmo sem GRANT nenhum, e
                # entao o caso de privilegio NUNCA apareceria aqui. Ler uma
                # tabela da superficie do contrato exercita conexao E GRANT.
                sessao.execute(_text("SELECT 1 FROM pessoas.projeto LIMIT 1"))
                corpo: dict[str, str] = {"banco": "ok"}
                if not settings.is_production:
                    # Fora de producao, dizer com que role conectou — e o que
                    # pega "conectei com a credencial errada" de relance.
                    corpo["usuario"] = str(sessao.execute(_text("SELECT current_user")).scalar())
            return JSONResponse(corpo)
        except Exception as erro:  # noqa: BLE001
            logger.exception("falha ao conectar no banco")
            # `erro.__cause__`, nao `erro`: o SQLAlchemy embrulha tudo em
            # ProgrammingError/OperationalError, e o nome que diagnostica
            # (`InsufficientPrivilege`) esta na excecao do psycopg, embaixo.
            # A versao anterior prometia esse nome na doc e devolvia o do
            # embrulho.
            return JSONResponse(
                {"banco": "falhou", "tipo": type(erro.__cause__ or erro).__name__},
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    @app.get("/saude", tags=["infra"])
    def saude() -> dict[str, str]:
        """Health check do Render. Nao toca no banco de proposito: diz que o
        processo esta de pe, nao que o banco esta."""
        return {"status": "ok", "ambiente": settings.environment, "modulo": "financeiro"}

    return app


def registrar_tratadores_de_erro(app: FastAPI) -> None:
    """Mesmo envelope do modulo pessoas (`PADROES_TECNICOS.md` secao 2):

        {"erro": {"codigo": ..., "mensagem": ..., "detalhes": [...]}}

    Os dois modulos servem o MESMO frontend, entao formato de erro diferente
    entre eles obrigaria a tela a tratar dois casos.
    """

    def envelope(codigo: str, mensagem: str, detalhes: list | None = None) -> dict:
        return {"erro": {"codigo": codigo, "mensagem": mensagem, "detalhes": detalhes or []}}

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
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
        # Sem o campo `input` do Pydantic: ele devolve o valor enviado, que
        # pode ser dado sensivel.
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
