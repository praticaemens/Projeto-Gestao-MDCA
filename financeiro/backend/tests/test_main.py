"""Testes do esqueleto. Nao tocam no banco — o modulo ainda nao tem tabela."""

import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture
def cliente():
    return TestClient(main.app)


def test_saude_responde(cliente):
    resposta = cliente.get("/saude")
    assert resposta.status_code == 200
    assert resposta.json()["modulo"] == "financeiro"


def test_erro_sai_no_envelope_do_projeto(cliente):
    """Os dois modulos servem o mesmo frontend: formato de erro diferente
    entre eles obrigaria a tela a tratar dois casos."""
    resposta = cliente.get("/nao-existe")
    assert resposta.status_code == 404
    assert set(resposta.json()["erro"]) == {"codigo", "mensagem", "detalhes"}


@pytest.mark.parametrize("caminho", ["/docs", "/openapi.json"])
def test_documentacao_desligada_em_producao(monkeypatch, caminho):
    monkeypatch.setattr(main.settings, "environment", "production")
    assert TestClient(main.criar_app()).get(caminho).status_code == 404


def test_um_salto_confia_no_ultimo_ip():
    capturado = {}

    async def app_falso(scope, receive, send):
        capturado["ip"] = scope["client"][0]
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    TestClient(main.UmSaltoDeProxy(app_falso)).get(
        "/", headers={"X-Forwarded-For": "1.2.3.4, 203.0.113.9"}
    )
    assert capturado["ip"] == "203.0.113.9"


def test_metadata_e_do_schema_financeiro():
    """A linha que impede este modulo de criar tabela no schema do outro."""
    from app.core.db import Base

    assert Base.metadata.schema == "financeiro"
