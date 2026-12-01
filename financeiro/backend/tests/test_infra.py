"""Infraestrutura: saude, fronteira de schema, configuracao e autenticacao."""

import pytest
from pydantic import ValidationError

from app.auth import permissoes
from app.core.config import Settings
from app.core.db import Base
from app.core.db import TABELAS_DO_MODULO
from app.models import compartilhado
from tests.conftest import SEGREDO, cabecalhos, token_de


def test_saude_nao_precisa_de_token(cliente):
    resposta = cliente.get("/saude")
    assert resposta.status_code == 200
    assert resposta.json()["modulo"] == "financeiro"


def test_saude_do_banco_exercita_grant_e_tabelas(cliente):
    resposta = cliente.get("/saude/banco")
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["usuario"] == "financeiro_app"


def test_toda_tabela_do_metadata_e_do_modulo_ou_de_pessoas_lida():
    """Desde a migration 0002 o que protege o banco dos dois times e a lista
    TABELAS_DO_MODULO: o autogenerate so toca o que estiver nela."""
    assert Base.metadata.schema is None
    nomes = set(Base.metadata.tables)
    de_pessoas = {"usuario", "papel", "usuario_papel", "projeto", "ciclo", "projeto_membro", "log_auditoria"}
    assert nomes == set(TABELAS_DO_MODULO) | de_pessoas
    assert not (set(TABELAS_DO_MODULO) & de_pessoas)


def test_tabelas_de_pessoas_so_com_colunas_concedidas():
    # Nada de senha_hash: o GRANT de usuario e por coluna.
    assert "senha_hash" not in compartilhado.usuario.c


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
        c.execute(text("UPDATE public.usuario SET ativo = false WHERE id = :u"), {"u": usuario_id})
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id)).status_code == 401


def test_eu_devolve_papeis_e_permissoes(cliente, usuario_de_teste):
    usuario_id = usuario_de_teste(nome="Marisa", papeis=("educador",), papel_financeiro="tesouraria")
    corpo = cliente.get("/api/v1/auth/eu", headers=cabecalhos(usuario_id)).json()
    assert corpo["papeis"] == ["educador", "tesouraria"]
    assert corpo["papeisFinanceiro"] == ["tesouraria"]
    assert corpo["permissoes"] == {
        "ver": True, "lancar": True, "prestacaoContas": True, "administrar": False,
        "pedirVerba": True, "aprovarVerba": True,
    }


# ------------------------------------------------------------------ permissoes
@pytest.mark.parametrize(
    ("papeis", "esperado"),
    [
        ([], dict(ver=False, lancar=False, prestacao_contas=False, administrar=False, pedir_verba=False, aprovar_verba=False)),
        (["educador"], dict(ver=False, lancar=False, prestacao_contas=False, administrar=False, pedir_verba=True, aprovar_verba=False)),
        (["tesouraria"], dict(ver=True, lancar=True, prestacao_contas=True, administrar=False, pedir_verba=False, aprovar_verba=True)),
        (["diretoria"], dict(ver=True, lancar=False, prestacao_contas=True, administrar=False, pedir_verba=False, aprovar_verba=True)),
        (["tesouraria", "diretoria"], dict(ver=True, lancar=True, prestacao_contas=True, administrar=False, pedir_verba=False, aprovar_verba=True)),
        (["coordenacao"], dict(ver=True, lancar=True, prestacao_contas=True, administrar=False, pedir_verba=True, aprovar_verba=False)),
        (["admin"], dict(ver=True, lancar=True, prestacao_contas=True, administrar=True, pedir_verba=True, aprovar_verba=True)),
    ],
)
def test_regra_de_permissoes(papeis, esperado):
    assert permissoes.calcular(papeis) == esperado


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


def test_tesouraria_ve_prestacao_e_papel_sem_permissao_nao(cliente, tesouraria, usuario_de_teste):
    assert cliente.get("/api/v1/prestacao-contas", headers=tesouraria).status_code == 200
    sem_acesso = cabecalhos(usuario_de_teste(papeis=("educador",)))
    resposta = cliente.get("/api/v1/prestacao-contas", headers=sem_acesso)
    assert resposta.status_code == 403


@pytest.mark.parametrize("papeis", [("tesouraria",), ("diretoria",), ("admin",), ("coordenacao",)])
def test_matriz_de_acesso_a_prestacao_preservada(cliente, usuario_de_teste, papeis):
    headers = cabecalhos(usuario_de_teste(papeis=papeis))
    assert cliente.get("/api/v1/prestacao-contas", headers=headers).status_code == 200


def test_financeiro_le_equipe_com_permissao_minima(engine_dono):
    """Confirma o GRANT real, a recusa de escrita e o isolamento de tabela."""
    from sqlalchemy import text
    from sqlalchemy.exc import DBAPIError
    from sqlalchemy.pool import NullPool
    from app.core.config import get_settings
    from sqlalchemy import create_engine

    engine_app = create_engine(get_settings().database_url, poolclass=NullPool)
    try:
        with engine_app.connect() as conn:
            conn.execute(text("SELECT projeto_id, usuario_id, papel FROM public.projeto_membro LIMIT 1"))
            for sql in (
                "UPDATE public.projeto_membro SET papel = papel WHERE false",
                "DELETE FROM public.projeto_membro WHERE false",
                "INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) SELECT 1, 1, 'membro' WHERE false",
            ):
                savepoint = conn.begin_nested()
                try:
                    conn.execute(text(sql))
                except DBAPIError as exc:
                    assert getattr(exc.orig, "sqlstate", None) == "42501"
                    savepoint.rollback()
                else:
                    savepoint.rollback()
                    raise AssertionError("financeiro_app conseguiu escrever em projeto_membro")

            savepoint = conn.begin_nested()
            try:
                conn.execute(text("SELECT adicionado_por FROM public.projeto_membro LIMIT 1"))
            except DBAPIError as exc:
                assert getattr(exc.orig, "sqlstate", None) == "42501"
                savepoint.rollback()
            else:
                savepoint.rollback()
                raise AssertionError("financeiro_app leu coluna fora da superficie minima")

            savepoint = conn.begin_nested()
            try:
                conn.execute(text("SELECT * FROM public.crianca LIMIT 1"))
            except DBAPIError as exc:
                assert getattr(exc.orig, "sqlstate", None) == "42501"
                savepoint.rollback()
            else:
                savepoint.rollback()
                raise AssertionError("financeiro_app conseguiu ler tabela protegida de Pessoas")
    finally:
        engine_app.dispose()
