"""Testes da aplicacao: envelope de erro, documentacao em producao, e o
middleware que decide em que IP o rate limit confia."""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app import main
from app.auth.dependencies import exige_papeis
from app.services import usuarios

SENHA = "senha-de-teste-do-projeto"


# ------------------------------------------------- um salto de proxy
def test_um_salto_confia_no_ultimo_ip_e_nao_no_primeiro():
    """Cada proxy ANEXA a direita o IP de quem falou com ele. O ultimo
    elemento e o unico que o proxy escreveu; os anteriores vieram do cliente
    e sao forjaveis. Ler o primeiro — padrao de varias bibliotecas — e ler
    exatamente o campo que o atacante controla."""
    capturado = {}

    async def app_falso(scope, receive, send):
        capturado["ip"] = scope["client"][0]
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    cliente = TestClient(main.UmSaltoDeProxy(app_falso))
    cliente.get("/", headers={"X-Forwarded-For": "1.2.3.4, 203.0.113.9"})

    assert capturado["ip"] == "203.0.113.9"


def test_sem_cabecalho_o_ip_do_socket_e_mantido():
    capturado = {}

    async def app_falso(scope, receive, send):
        capturado["ip"] = scope["client"][0]
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    TestClient(main.UmSaltoDeProxy(app_falso)).get("/")
    assert capturado["ip"] == "testclient"


def test_forjar_x_forwarded_for_nao_da_balde_novo_de_rate_limit(db, monkeypatch):
    """O teste que justifica o middleware existir. Sem ele, um atacante manda
    um `X-Forwarded-For` diferente a cada requisicao e o limite por IP nunca
    conta nada."""
    from app.services.rate_limit import chave_de_ip
    from app.models.limite_login import LimiteLogin

    monkeypatch.setattr(main.settings, "environment", "staging")
    cliente = TestClient(main.criar_app())

    for forjado in ("9.9.9.9", "8.8.8.8", "7.7.7.7"):
        cliente.post(
            "/api/v1/auth/login",
            json={"email": "alguem@seed.mdca.example", "senha": "qualquer-coisa"},
            headers={"X-Forwarded-For": f"{forjado}, 203.0.113.9"},
        )

    db.rollback()
    contador = db.scalar(
        LimiteLogin.__table__.select()
        .with_only_columns(LimiteLogin.contador)
        .where(LimiteLogin.chave == chave_de_ip("203.0.113.9"))
    )
    assert contador == 3, "as tres tentativas tinham de cair no mesmo balde"


# ------------------------------------------------------- producao
@pytest.mark.parametrize("caminho", ["/docs", "/redoc", "/openapi.json"])
def test_documentacao_desligada_em_producao(monkeypatch, caminho):
    """`/docs` descreve o formato dos dados de crianca. "E so documentacao"
    nao muda isso (PADROES_TECNICOS.md secao 2)."""
    monkeypatch.setattr(main.settings, "environment", "production")
    cliente = TestClient(main.criar_app())
    assert cliente.get(caminho).status_code == 404


def test_documentacao_disponivel_fora_de_producao(monkeypatch):
    monkeypatch.setattr(main.settings, "environment", "staging")
    assert TestClient(main.criar_app()).get("/docs").status_code == 200


def test_openapi_nao_expoe_ou_altera_api_de_vinculos_de_projeto():
    """A concessão é de banco; as rotas de Pessoas continuam sem mudança."""
    caminhos = TestClient(main.app).get("/openapi.json").json()["paths"]
    membros = {p: sorted(caminhos[p]) for p in caminhos if "/projetos" in p and "membros" in p}
    assert membros == {
        "/api/v1/projetos/membros": ["get"],
        "/api/v1/projetos/{projeto_id}/membros": ["post"],
        "/api/v1/projetos/{projeto_id}/membros/{usuario_id}": ["delete"],
    }


# --------------------------------------------------- envelope de erro
def test_rota_inexistente_tambem_sai_no_envelope(db):
    resposta = TestClient(main.app).get("/api/v1/nao-existe")
    assert resposta.status_code == 404
    assert set(resposta.json()["erro"]) == {"codigo", "mensagem", "detalhes"}


def test_erro_inesperado_nao_vaza_detalhe_interno(monkeypatch):
    app_teste = FastAPI()
    main.registrar_tratadores_de_erro(app_teste)

    @app_teste.get("/explode")
    def explode():
        raise RuntimeError("segredo-do-banco: senha=abc123")

    cliente = TestClient(app_teste, raise_server_exceptions=False)
    resposta = cliente.get("/explode")

    assert resposta.status_code == 500
    assert resposta.json()["erro"]["codigo"] == "erro_interno"
    assert "segredo-do-banco" not in resposta.text
    assert "abc123" not in resposta.text


# ------------------------------------------------------------ RBAC
@pytest.fixture
def app_com_rota_restrita():
    app_teste = FastAPI()
    main.registrar_tratadores_de_erro(app_teste)

    @app_teste.get("/so-admin", dependencies=[Depends(exige_papeis("admin"))])
    def so_admin():
        return {"ok": True}

    app_teste.include_router(main.auth.router, prefix="/api/v1")
    return app_teste


def _token(cliente, email):
    resposta = cliente.post("/api/v1/auth/login", json={"email": email, "senha": SENHA})
    return resposta.json()["token"]


def test_papel_errado_recebe_403_no_backend(db, app_com_rota_restrita):
    educador = usuarios.criar_usuario(
        db, autor_id=None, nome="Rafael Educador", email="rafael@seed.mdca.example", senha=SENHA
    )
    usuarios.conceder_papel(
        db, autor_id=None, usuario_id=educador.id, papel_codigo="educador"
    )
    db.commit()

    cliente = TestClient(app_com_rota_restrita)
    token = _token(cliente, "rafael@seed.mdca.example")
    resposta = cliente.get("/so-admin", headers={"Authorization": f"Bearer {token}"})

    assert resposta.status_code == 403
    assert resposta.json()["erro"]["codigo"] == "sem_permissao"


def test_papel_certo_passa(db, app_com_rota_restrita):
    admin = usuarios.criar_primeiro_admin(
        db, nome="Carlos Admin", email="carlos@seed.mdca.example", senha=SENHA
    )
    db.commit()
    assert admin.id

    cliente = TestClient(app_com_rota_restrita)
    token = _token(cliente, "carlos@seed.mdca.example")
    resposta = cliente.get("/so-admin", headers={"Authorization": f"Bearer {token}"})

    assert resposta.status_code == 200
