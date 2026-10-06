"""Autenticacao deste modulo: token emitido por pessoas, validado aqui.

Decisao e motivo em docs/PADROES_TECNICOS.md secao 3 e no
CONTRATO-PROJETO-CICLO.md (ampliacao de 2026-10-06).
"""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app import main
from app.auth.dependencies import exige_papeis
from app.core.config import get_settings

SEGREDO = "segredo-de-teste-identico-nos-dois-servicos"


@pytest.fixture(autouse=True)
def segredo(monkeypatch):
    monkeypatch.setattr(get_settings(), "jwt_secret", SEGREDO)


@pytest.fixture
def cliente():
    return TestClient(main.app)


def token_de(usuario_id: int, *, segredo: str = SEGREDO, expirado: bool = False, algoritmo="HS256") -> str:
    agora = datetime.now(UTC)
    corpo = {
        "sub": str(usuario_id),
        "iat": agora,
        "exp": agora - timedelta(hours=1) if expirado else agora + timedelta(hours=8),
    }
    return jwt.encode(corpo, segredo, algorithm=algoritmo)


def cabecalhos(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ------------------------------------------------------------------ feliz
def test_token_valido_identifica_quem_esta_logado(cliente, usuario_de_teste):
    usuario_id = usuario_de_teste(
        email="ana.coord@teste.mdca.example", nome="Ana Coord", papeis=("coordenacao",)
    )
    resposta = cliente.get("/api/v1/auth/eu", headers=cabecalhos(token_de(usuario_id)))

    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["id"] == usuario_id
    assert corpo["email"] == "ana.coord@teste.mdca.example"
    assert corpo["papeis"] == ["coordenacao"]


def test_dois_papeis_se_somam(cliente, usuario_de_teste):
    usuario_id = usuario_de_teste(
        email="helena@teste.mdca.example", papeis=("coordenacao", "educador")
    )
    corpo = cliente.get("/api/v1/auth/eu", headers=cabecalhos(token_de(usuario_id))).json()
    assert corpo["papeis"] == ["coordenacao", "educador"]


# ------------------------------------------------------------- recusas
def test_sem_token_e_401(cliente):
    assert cliente.get("/api/v1/auth/eu").status_code == 401


@pytest.mark.parametrize(
    "fabrica",
    [
        lambda i: token_de(i, expirado=True),
        lambda i: token_de(i, segredo="outro-segredo-completamente-diferente"),
        lambda i: "lixo.que.nao.e.token",
    ],
    ids=["expirado", "assinado-com-outra-chave", "lixo"],
)
def test_token_ruim_e_401_e_nao_500(cliente, usuario_de_teste, fabrica):
    usuario_id = usuario_de_teste(email="alguem@teste.mdca.example")
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(fabrica(usuario_id))).status_code == 401


def test_usuario_desativado_e_recusado_mesmo_com_token_valido(cliente, usuario_de_teste):
    """A leitura de `ativo` acontece a cada requisicao — e isso que faz a
    revogacao de acesso do modulo pessoas (US-04) valer tambem aqui."""
    usuario_id = usuario_de_teste(email="beatriz@teste.mdca.example", ativo=False)
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(token_de(usuario_id))).status_code == 401


def test_token_de_usuario_inexistente_e_401(cliente):
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(token_de(999_999_999))).status_code == 401


def test_sem_jwt_secret_responde_503_e_nomeia_a_variavel(cliente, usuario_de_teste, monkeypatch):
    """Deploy sem a variavel nao e erro do cliente. 401 aqui mandaria todo
    mundo trocar de senha enquanto o problema era configuracao."""
    monkeypatch.setattr(get_settings(), "jwt_secret", None)
    usuario_id = usuario_de_teste(email="qualquer@teste.mdca.example")

    resposta = cliente.get("/api/v1/auth/eu", headers=cabecalhos(token_de(usuario_id)))
    assert resposta.status_code == 503
    assert resposta.json()["erro"]["codigo"] == "servico_sem_configuracao"
    assert "JWT_SECRET" in resposta.json()["erro"]["mensagem"]


# --------------------------------------------------------------- RBAC
def test_papel_errado_recebe_403(usuario_de_teste):
    app_teste = FastAPI()
    main.registrar_tratadores_de_erro(app_teste)

    @app_teste.get("/so-coordenacao", dependencies=[Depends(exige_papeis("coordenacao"))])
    def restrita():
        return {"ok": True}

    usuario_id = usuario_de_teste(email="rafael@teste.mdca.example", papeis=("educador",))
    resposta = TestClient(app_teste).get(
        "/so-coordenacao", headers=cabecalhos(token_de(usuario_id))
    )
    assert resposta.status_code == 403
    assert resposta.json()["erro"]["codigo"] == "sem_permissao"


# ------------------------------------------------- superficie do contrato
def test_le_projetos_de_pessoas(cliente, usuario_de_teste, projeto_de_teste):
    usuario_id = usuario_de_teste(email="tesouraria@teste.mdca.example", papeis=("coordenacao",))
    projeto_de_teste()

    resposta = cliente.get("/api/v1/projetos-disponiveis", headers=cabecalhos(token_de(usuario_id)))
    assert resposta.status_code == 200
    nomes = [i["nome"] for i in resposta.json()["itens"]]
    assert "Projeto de teste do financeiro" in nomes


def test_ciclos_disponiveis_pagina_e_nunca_devolve_tamanho_zero(
    cliente, usuario_de_teste, projeto_de_teste
):
    """`tamanho=0` no envelope e divisao por zero em qualquer cliente que
    calcule numero de paginas."""
    usuario_id = usuario_de_teste(email="tesouraria2@teste.mdca.example", papeis=("coordenacao",))
    projeto_id = projeto_de_teste("Projeto sem ciclo nenhum")

    corpo = cliente.get(
        f"/api/v1/ciclos-disponiveis?projeto_id={projeto_id}",
        headers=cabecalhos(token_de(usuario_id)),
    ).json()
    assert corpo["total"] == 0
    assert corpo["tamanho"] > 0
    assert corpo["itens"] == []


def test_projetos_exige_autenticacao(cliente):
    for caminho in ("/api/v1/projetos-disponiveis", "/api/v1/ciclos-disponiveis"):
        assert cliente.get(caminho).status_code == 401, caminho


def test_este_modulo_nao_consegue_escrever_em_pessoas():
    """A trava que importa nao e codigo, e o GRANT: a role deste modulo e
    somente leitura em `pessoas`. Se alguem um dia escrever um INSERT aqui,
    o banco recusa."""
    import os

    from sqlalchemy import create_engine, text
    from sqlalchemy.exc import ProgrammingError

    with create_engine(os.environ["DATABASE_URL"]).connect() as c:
        assert c.execute(text("SELECT current_user")).scalar() == "financeiro_app"
        with pytest.raises(ProgrammingError) as erro:
            c.execute(text("UPDATE pessoas.projeto SET ativo = false WHERE false"))
        assert erro.value.orig.sqlstate == "42501"  # insufficient_privilege


def test_config_recusa_credencial_do_modulo_pessoas():
    """Trava contra copiar o `.env` de pessoas inteiro — tentacao real, porque
    o JWT_SECRET esta nele. A role de la tem escrita em dado de crianca."""
    from app.core.config import Settings

    base = {
        "environment": "local",
        "jwt_secret": SEGREDO,
        "database_url_migrations": "postgresql+psycopg://dono:x@127.0.0.1:54329/mdca",
    }
    for usuario in ("pessoas_app", "pessoas_backup"):
        with pytest.raises(ValueError, match="modulo pessoas"):
            Settings(
                **base | {"database_url": f"postgresql+psycopg://{usuario}:x@127.0.0.1:54329/mdca"}
            )

    # E o caminho legitimo continua passando.
    assert Settings(
        **base | {"database_url": "postgresql+psycopg://financeiro_app:x@127.0.0.1:54329/mdca"}
    ).database_url.startswith("postgresql")


def test_saude_do_banco_responde_ok_e_diz_a_role(cliente):
    """O endpoint que existe para diagnosticar sem log de produção."""
    resposta = cliente.get("/saude/banco")
    assert resposta.status_code == 200
    assert resposta.json()["banco"] == "ok"
    # Fora de produção ele diz com que role conectou — é o que pega
    # "configurei a credencial errada" de relance.
    assert resposta.json()["usuario"] == "financeiro_app"


def test_saude_do_banco_nunca_devolve_a_mensagem_do_erro(monkeypatch):
    """A mensagem de um erro do SQLAlchemy carrega os parâmetros do comando e
    pedaços da URL de conexão. Só o tipo da exceção pode sair."""
    from fastapi.testclient import TestClient as _TestClient

    import app.core.db as modulo_db

    class SessaoQueFalha:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def execute(self, *_, **__):
            raise RuntimeError("senha=super-secreta host=banco-interno.exemplo")

    monkeypatch.setattr(modulo_db, "SessionLocal", lambda: SessaoQueFalha())
    resposta = _TestClient(main.criar_app()).get("/saude/banco")

    assert resposta.status_code == 503
    assert resposta.json() == {"banco": "falhou", "tipo": "RuntimeError"}
    assert "secreta" not in resposta.text
    assert "banco-interno" not in resposta.text
