"""Infraestrutura: saude, fronteira de schema, configuracao e autenticacao."""

import pytest
from pydantic import ValidationError

from app.auth import permissoes
from app.core.config import Settings
from app.core.db import Base
from app.models import pessoas as leitura_pessoas
from tests.conftest import SEGREDO, cabecalhos, token_de


def test_saude_nao_precisa_de_token(cliente):
    resposta = cliente.get("/saude")
    assert resposta.status_code == 200
    assert resposta.json()["modulo"] == "financeiro"


def test_saude_do_banco_exercita_grant_e_tabelas(cliente):
    resposta = cliente.get("/saude/banco")
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["usuario"] == "financeiro_app"


def test_toda_tabela_do_modulo_mora_no_schema_financeiro():
    assert Base.metadata.schema == "financeiro"
    assert {t.schema for t in Base.metadata.tables.values()} == {"financeiro"}


def test_tabelas_de_pessoas_nao_entram_no_metadata_do_alembic():
    nomes = set(Base.metadata.tables)
    assert not any(n.startswith("pessoas.") for n in nomes)
    # E so as colunas concedidas pela 0007: nada de senha_hash.
    assert "senha_hash" not in leitura_pessoas.usuario.c


@pytest.mark.parametrize("role", ["pessoas_app", "pessoas"])
def test_config_recusa_role_do_modulo_pessoas(role):
    with pytest.raises(ValidationError):
        Settings(environment="local", database_url=f"postgresql+psycopg://{role}:x@localhost/mdca", _env_file=None)


# ------------------------------------------------------------------ auth
def test_sem_token_e_401_no_envelope(cliente):
    resposta = cliente.get("/api/v1/lancamentos")
    assert resposta.status_code == 401
    assert resposta.json()["erro"]["codigo"] == "nao_autenticado"


@pytest.mark.parametrize(
    "token",
    [
        token_de(1, segredo="outro-segredo"),
        token_de(1, expirado=True),
        "nao-e-um-jwt",
    ],
)
def test_token_invalido_e_401(cliente, token):
    resposta = cliente.get("/api/v1/auth/eu", headers={"Authorization": f"Bearer {token}"})
    assert resposta.status_code == 401


def test_sem_jwt_secret_e_503_nomeando_a_variavel(cliente, monkeypatch, usuario_de_teste):
    from app.core.config import get_settings

    usuario_id = usuario_de_teste()
    monkeypatch.setattr(get_settings(), "jwt_secret", None)
    resposta = cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id))
    assert resposta.status_code == 503
    assert "JWT_SECRET" in resposta.json()["erro"]["mensagem"]
    monkeypatch.setattr(get_settings(), "jwt_secret", SEGREDO)


def test_usuario_desativado_perde_acesso_no_proximo_request(cliente, usuario_de_teste, engine_dono):
    from sqlalchemy import text

    usuario_id = usuario_de_teste(papel_financeiro="tesouraria")
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id)).status_code == 200
    with engine_dono.begin() as c:
        c.execute(text("UPDATE pessoas.usuario SET ativo = false WHERE id = :u"), {"u": usuario_id})
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id)).status_code == 401


def test_eu_devolve_papeis_e_permissoes(cliente, usuario_de_teste):
    usuario_id = usuario_de_teste(nome="Marisa", papeis=("educador",), papel_financeiro="tesouraria")
    corpo = cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id)).json()
    assert corpo["papeis"] == ["educador"]
    assert corpo["papelFinanceiro"] == "tesouraria"
    assert corpo["permissoes"] == {"ver": True, "lancar": True, "prestacaoContas": False, "administrar": False}


# ------------------------------------------------------------------ permissoes
@pytest.mark.parametrize(
    ("papeis", "fin", "esperado"),
    [
        ([], None, dict(ver=False, lancar=False, prestacao_contas=False, administrar=False)),
        (["educador"], None, dict(ver=False, lancar=False, prestacao_contas=False, administrar=False)),
        ([], "tesouraria", dict(ver=True, lancar=True, prestacao_contas=False, administrar=False)),
        ([], "diretoria", dict(ver=True, lancar=False, prestacao_contas=True, administrar=False)),
        ([], "admin", dict(ver=True, lancar=True, prestacao_contas=True, administrar=True)),
        (["coordenacao"], None, dict(ver=True, lancar=False, prestacao_contas=True, administrar=False)),
        (["admin"], None, dict(ver=True, lancar=True, prestacao_contas=True, administrar=True)),
    ],
)
def test_regra_de_permissoes(papeis, fin, esperado):
    assert permissoes.calcular(papeis, fin) == esperado


def test_sem_acesso_ao_portal_e_403(cliente, usuario_de_teste):
    h = cabecalhos(usuario_de_teste(papeis=("educador",)))
    resposta = cliente.get("/api/v1/lancamentos", headers=h)
    assert resposta.status_code == 403
    assert resposta.json()["erro"]["codigo"] == "sem_permissao"


def test_diretoria_le_mas_nao_lanca(cliente, usuario_de_teste, cenario):
    from tests.conftest import novo_lancamento

    h = cabecalhos(usuario_de_teste(papel_financeiro="diretoria"))
    assert cliente.get("/api/v1/lancamentos", headers=h).status_code == 200
    assert cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=h).status_code == 403
    assert cliente.get("/api/v1/prestacao-contas", headers=h).status_code == 200


def test_tesouraria_nao_ve_prestacao_de_contas(cliente, tesouraria):
    resposta = cliente.get("/api/v1/prestacao-contas", headers=tesouraria)
    assert resposta.status_code == 403
