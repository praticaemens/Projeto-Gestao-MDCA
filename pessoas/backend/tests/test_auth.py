"""Testes das rotas de autenticacao (spec 001, Fase 3).

Cobrem o que a PADROES secao 7 exige como obrigatorio: RBAC negado, revogacao
imediata de acesso, e os dois eixos do rate limit de login.
"""

import pytest
from fastapi.testclient import TestClient

from app.auth.jwt import criar_token
from app.core.config import get_settings
from app.main import app
from app.services import usuarios

SENHA = "senha-de-teste-do-projeto"


@pytest.fixture
def cliente(db):
    """TestClient sobre o banco limpo. O `db` vem do conftest e garante que a
    suite so roda em banco local descartavel."""
    with TestClient(app) as c:
        yield c


@pytest.fixture
def coordenadora(db):
    usuario = usuarios.criar_usuario(
        db, autor_id=None, nome="Ana Coordenacao", email="ana@seed.mdca.example", senha=SENHA
    )
    usuarios.conceder_papel(
        db, autor_id=None, usuario_id=usuario.id, papel_codigo="coordenacao"
    )
    db.commit()
    return usuario


def _login(cliente, email=  "ana@seed.mdca.example", senha=SENHA):
    return cliente.post("/api/v1/auth/login", json={"email": email, "senha": senha})


# ------------------------------------------------------------------ login
def test_login_devolve_token_e_papeis(cliente, coordenadora):
    resposta = _login(cliente)
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["usuario"]["email"] == "ana@seed.mdca.example"
    assert corpo["usuario"]["papeis"] == ["coordenacao"]
    assert corpo["token"]
    # O hash da senha nunca sai na resposta, de forma nenhuma.
    assert "senha" not in resposta.text.lower()


def test_senha_errada_e_email_inexistente_dao_a_mesma_resposta(cliente, coordenadora):
    errada = _login(cliente, senha="senha-errada-mas-comprida")
    inexistente = _login(cliente, email="ninguem@seed.mdca.example")

    assert errada.status_code == inexistente.status_code == 401
    # Corpo identico: e isso que impede usar o login para descobrir quem
    # trabalha na ONG.
    assert errada.json() == inexistente.json()
    assert errada.json()["erro"]["codigo"] == "credenciais_invalidas"


def test_usuario_desativado_nao_entra_e_nao_se_denuncia(cliente, db, coordenadora):
    usuarios.definir_ativo(db, autor_id=None, usuario_id=coordenadora.id, ativo=False)
    db.commit()

    resposta = _login(cliente)
    assert resposta.status_code == 401
    assert resposta.json()["erro"]["codigo"] == "credenciais_invalidas"


def test_erro_de_validacao_nunca_devolve_a_senha(cliente):
    resposta = cliente.post(
        "/api/v1/auth/login", json={"email": "nao-e-email", "senha": "senha-secreta-123"}
    )
    assert resposta.status_code == 422
    assert "senha-secreta-123" not in resposta.text


# --------------------------------------------------------------- /auth/eu
def test_eu_devolve_quem_esta_logado(cliente, coordenadora):
    token = _login(cliente).json()["token"]
    resposta = cliente.get("/api/v1/auth/eu", headers={"Authorization": f"Bearer {token}"})

    assert resposta.status_code == 200
    assert resposta.json()["papeis"] == ["coordenacao"]


@pytest.mark.parametrize(
    "cabecalho",
    [None, "", "Bearer", "Bearer lixo", "Bearer a.b.c", "Basic dXNlcjpwYXNz"],
    ids=["ausente", "vazio", "sem-token", "lixo", "tres-partes", "outro-esquema"],
)
def test_token_invalido_e_401_e_nao_500(cliente, cabecalho):
    cabecalhos = {} if cabecalho is None else {"Authorization": cabecalho}
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos).status_code == 401


def test_token_assinado_com_outra_chave_e_recusado(cliente, coordenadora, monkeypatch):
    settings = get_settings()
    original = settings.jwt_secret
    monkeypatch.setattr(settings, "jwt_secret", "outra-chave-completamente-diferente")
    token_forjado = criar_token(coordenadora.id)
    monkeypatch.setattr(settings, "jwt_secret", original)

    resposta = cliente.get(
        "/api/v1/auth/eu", headers={"Authorization": f"Bearer {token_forjado}"}
    )
    assert resposta.status_code == 401


def test_revogar_acesso_vale_no_proximo_request_mesmo_com_token_valido(
    cliente, db, coordenadora
):
    """US-04: revogacao e imediata. Este e o teste que prova que os papeis e o
    `ativo` sao lidos do banco a cada requisicao, e nao do token."""
    token = _login(cliente).json()["token"]
    cabecalhos = {"Authorization": f"Bearer {token}"}
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos).status_code == 200

    usuarios.definir_ativo(db, autor_id=None, usuario_id=coordenadora.id, ativo=False)
    db.commit()

    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos).status_code == 401


def test_trocar_papel_vale_no_proximo_request(cliente, db, coordenadora):
    token = _login(cliente).json()["token"]
    cabecalhos = {"Authorization": f"Bearer {token}"}

    usuarios.revogar_papel(
        db, autor_id=None, usuario_id=coordenadora.id, papel_codigo="coordenacao"
    )
    usuarios.conceder_papel(
        db, autor_id=None, usuario_id=coordenadora.id, papel_codigo="educador"
    )
    db.commit()

    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos).json()["papeis"] == ["educador"]


# ------------------------------------------------------------- rate limit
def test_rate_limit_por_email(cliente, db, coordenadora, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "login_limite_por_email", 3)
    monkeypatch.setattr(settings, "login_limite_por_ip", 999)

    for tentativa in range(3):
        assert _login(cliente, senha="errada-mas-comprida").status_code == 401, tentativa

    bloqueado = _login(cliente, senha="errada-mas-comprida")
    assert bloqueado.status_code == 429
    assert bloqueado.json()["erro"]["codigo"] == "muitas_tentativas"

    # Bloqueia inclusive com a senha CERTA: o limite e da tentativa, nao do
    # resultado — senao bastaria acertar para escapar do teto.
    assert _login(cliente).status_code == 429


def test_rate_limit_por_ip_pega_varredura_de_emails(cliente, db, monkeypatch):
    """Password spraying: poucas senhas contra muitos e-mails. O limite por
    e-mail nao pega isso — quem pega e o de IP."""
    settings = get_settings()
    monkeypatch.setattr(settings, "login_limite_por_email", 999)
    monkeypatch.setattr(settings, "login_limite_por_ip", 3)

    for i in range(3):
        assert _login(cliente, email=f"alvo{i}@seed.mdca.example").status_code == 401

    assert _login(cliente, email="alvo99@seed.mdca.example").status_code == 429


def test_limite_de_email_estourado_nao_libera_o_de_ip(cliente, db, monkeypatch):
    """Os dois contadores sempre incrementam. Se o de IP parasse de contar
    depois que o de e-mail estourasse, varrer e-mails sairia de graca."""
    from app.services.rate_limit import chave_de_ip
    from app.models.limite_login import LimiteLogin

    settings = get_settings()
    monkeypatch.setattr(settings, "login_limite_por_email", 1)
    monkeypatch.setattr(settings, "login_limite_por_ip", 999)

    for _ in range(3):
        _login(cliente, email="mesmo@seed.mdca.example")

    contador_ip = db.scalar(
        LimiteLogin.__table__.select()
        .with_only_columns(LimiteLogin.contador)
        .where(LimiteLogin.chave == chave_de_ip("testclient"))
    )
    assert contador_ip == 3


def test_rate_limit_sobrevive_ao_rollback_da_tentativa(cliente, db, coordenadora):
    """A contagem precisa persistir justamente no caminho de erro. Se ela
    voltasse atras junto com a tentativa falha, o limite nunca contaria."""
    from app.services.rate_limit import chave_de_email
    from app.models.limite_login import LimiteLogin

    _login(cliente, senha="errada-mas-comprida")
    db.rollback()  # garante leitura fresca

    contador = db.scalar(
        LimiteLogin.__table__.select()
        .with_only_columns(LimiteLogin.contador)
        .where(LimiteLogin.chave == chave_de_email("ana@seed.mdca.example"))
    )
    assert contador == 1


# ------------------------------------------------------------------ infra
def test_saude_responde_sem_tocar_no_banco(cliente):
    resposta = cliente.get("/saude")
    assert resposta.status_code == 200
    assert resposta.json()["status"] == "ok"
