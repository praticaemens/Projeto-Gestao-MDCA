"""Testes das rotas de usuarios, projetos, ciclos e eixos.

O que a PADROES secao 7 torna obrigatorio aqui: toda regra de RBAC negada, e
todo caminho "desativa, nao exclui".
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import app
from app.services import usuarios

SENHA = "senha-de-teste-do-projeto"


@pytest.fixture
def cliente(db):
    with TestClient(app) as c:
        yield c


def _criar(db, nome, conta, papel):
    usuario = usuarios.criar_usuario(
        db, autor_id=None, nome=nome, email=f"{conta}@seed.mdca.example", senha=SENHA
    )
    usuarios.conceder_papel(db, autor_id=None, usuario_id=usuario.id, papel_codigo=papel)
    db.commit()
    return usuario


@pytest.fixture
def papeis(db):
    """Um usuario de cada papel. O admin vem por `criar_primeiro_admin`, que e
    o unico caminho de bootstrap."""
    admin = usuarios.criar_primeiro_admin(
        db, nome="Carlos Admin", email="carlos@seed.mdca.example", senha=SENHA
    )
    db.commit()
    return {
        "admin": admin,
        "coordenacao": _criar(db, "Ana Coord", "ana", "coordenacao"),
        "educador": _criar(db, "Rafael Educ", "rafael", "educador"),
        "psicologo": _criar(db, "Marina Psi", "marina", "psicologo"),
    }


def _cabecalhos(cliente, conta):
    resposta = cliente.post(
        "/api/v1/auth/login", json={"email": f"{conta}@seed.mdca.example", "senha": SENHA}
    )
    return {"Authorization": f"Bearer {resposta.json()['token']}"}


@pytest.fixture
def projeto_id(db):
    # commit obrigatorio: o TestClient usa outra sessao (get_db abre a dela),
    # entao nada nao-commitado aqui e visivel para a rota.
    novo = db.execute(
        text(
            "INSERT INTO pessoas.projeto (nome, tipo, eixo_atuacao_id, ativo) "
            "SELECT 'Reforco escolar', 'projeto_da_casa', id, true "
            "FROM pessoas.eixo_atuacao WHERE codigo = 'educacao' RETURNING id"
        )
    ).scalar_one()
    db.commit()
    return novo


# ------------------------------------------------------------- projetos
@pytest.mark.parametrize("papel", ["admin", "coordenacao", "educador", "psicologo"])
def test_todo_papel_le_projetos(cliente, papeis, projeto_id, papel):
    conta = {"admin": "carlos", "coordenacao": "ana", "educador": "rafael", "psicologo": "marina"}[papel]
    resposta = cliente.get("/api/v1/projetos", headers=_cabecalhos(cliente, conta))
    assert resposta.status_code == 200
    assert resposta.json()["total"] == 1


def test_lista_sai_no_envelope_e_em_camel_case(cliente, papeis, projeto_id):
    corpo = cliente.get("/api/v1/projetos", headers=_cabecalhos(cliente, "carlos")).json()

    assert set(corpo) == {"itens", "total", "pagina", "tamanho"}
    item = corpo["itens"][0]
    # O frontend le `eixoAtuacaoId`/`criadoEm`; snake_case aqui quebraria as telas.
    assert "eixoAtuacaoId" in item and "criadoEm" in item
    assert "eixo_atuacao_id" not in item


@pytest.mark.parametrize("papel_conta", [("educador", "rafael"), ("psicologo", "marina")])
def test_quem_so_le_nao_desativa_projeto(cliente, papeis, projeto_id, papel_conta):
    _, conta = papel_conta
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, conta),
    )
    assert resposta.status_code == 403
    assert resposta.json()["erro"]["codigo"] == "sem_permissao"


def test_coordenacao_desativa_projeto_e_gera_auditoria(cliente, db, papeis, projeto_id):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200
    assert resposta.json()["ativo"] is False

    db.rollback()
    # RN01/RN03: o registro continua la, so inativo. E a mudanca e auditada.
    assert db.execute(
        text("SELECT ativo FROM pessoas.projeto WHERE id = :i"), {"i": projeto_id}
    ).scalar_one() is False
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'desativar' AND entidade_id = :i"
        ),
        {"i": projeto_id},
    ).scalar_one() == 1


def test_nao_existe_rota_de_exclusao(cliente, papeis, projeto_id):
    """RN01/RN13. Se alguem adicionar um DELETE um dia, este teste avisa."""
    for caminho in (f"/api/v1/projetos/{projeto_id}", "/api/v1/usuarios/1"):
        resposta = cliente.delete(caminho, headers=_cabecalhos(cliente, "carlos"))
        assert resposta.status_code == 405, caminho


def test_projeto_inexistente_da_404_no_envelope(cliente, papeis):
    resposta = cliente.patch(
        "/api/v1/projetos/999999", json={"ativo": False}, headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "projeto_nao_encontrado"


def test_tamanho_de_pagina_tem_teto(cliente, papeis):
    resposta = cliente.get(
        "/api/v1/projetos?tamanho=1000000", headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 422


# ------------------------------------------------------------- usuarios
@pytest.mark.parametrize("conta", ["carlos", "ana"])
def test_admin_e_coordenacao_leem_usuarios(cliente, papeis, conta):
    resposta = cliente.get("/api/v1/usuarios", headers=_cabecalhos(cliente, conta))
    assert resposta.status_code == 200
    assert resposta.json()["total"] == 4


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_nao_veem_a_lista_de_pessoas(cliente, papeis, conta):
    resposta = cliente.get("/api/v1/usuarios", headers=_cabecalhos(cliente, conta))
    assert resposta.status_code == 403


def test_lista_de_usuarios_nunca_devolve_hash_de_senha(cliente, papeis):
    resposta = cliente.get("/api/v1/usuarios", headers=_cabecalhos(cliente, "carlos"))
    assert "senha" not in resposta.text.lower()
    assert "$2b$" not in resposta.text


def test_coordenacao_le_mas_nao_revoga_acesso(cliente, papeis):
    """A tabela da spec 001 diz `coordenacao: leitura`. Ler e poder mudar sao
    permissoes diferentes, e e o backend que separa as duas."""
    resposta = cliente.patch(
        f"/api/v1/usuarios/{papeis['educador'].id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 403


def test_admin_revoga_acesso_e_vale_no_proximo_request(cliente, papeis):
    cabecalhos_educador = _cabecalhos(cliente, "rafael")
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos_educador).status_code == 200

    resposta = cliente.patch(
        f"/api/v1/usuarios/{papeis['educador'].id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 200
    assert resposta.json()["ativo"] is False

    # US-04: imediato, mesmo com o token do educador ainda dentro da validade.
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos_educador).status_code == 401


def test_nao_da_para_desativar_o_ultimo_admin(cliente, papeis):
    resposta = cliente.patch(
        f"/api/v1/usuarios/{papeis['admin'].id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "ultimo_admin_ativo"
    # E continua entrando — a trava serve exatamente para isto.
    assert cliente.get("/api/v1/auth/eu", headers=_cabecalhos(cliente, "carlos")).status_code == 200


def test_usuario_inexistente_da_404(cliente, papeis):
    resposta = cliente.patch(
        "/api/v1/usuarios/999999", json={"ativo": False}, headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 404


@pytest.mark.parametrize("conta", ["carlos", "ana"])
def test_admin_e_coordenacao_abrem_o_perfil_de_qualquer_pessoa(cliente, papeis, conta):
    resposta = cliente.get(
        f"/api/v1/usuarios/{papeis['educador'].id}", headers=_cabecalhos(cliente, conta)
    )
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["papeis"] == ["educador"]
    assert "senhaHash" not in corpo and "senha_hash" not in corpo


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_so_abrem_o_proprio_perfil(cliente, papeis, conta):
    cabecalhos = _cabecalhos(cliente, conta)
    proprio = papeis["educador" if conta == "rafael" else "psicologo"]
    assert cliente.get(f"/api/v1/usuarios/{proprio.id}", headers=cabecalhos).status_code == 200
    # Nem de outra pessoa existente, nem de id inexistente: o mesmo 403.
    assert cliente.get(f"/api/v1/usuarios/{papeis['admin'].id}", headers=cabecalhos).status_code == 403
    assert cliente.get("/api/v1/usuarios/999999", headers=cabecalhos).status_code == 403


def test_perfil_inexistente_da_404_para_quem_pode_ver(cliente, papeis):
    resposta = cliente.get("/api/v1/usuarios/999999", headers=_cabecalhos(cliente, "carlos"))
    assert resposta.status_code == 404


def test_filtro_por_situacao(cliente, db, papeis):
    cliente.patch(
        f"/api/v1/usuarios/{papeis['educador'].id}",
        json={"ativo": False},
        headers=_cabecalhos(cliente, "carlos"),
    )
    cabecalhos = _cabecalhos(cliente, "carlos")
    assert cliente.get("/api/v1/usuarios?ativo=false", headers=cabecalhos).json()["total"] == 1
    assert cliente.get("/api/v1/usuarios?ativo=true", headers=cabecalhos).json()["total"] == 3


# ---------------------------------------------------- ciclos e eixos
def test_ciclos_filtram_por_projeto(cliente, db, papeis, projeto_id):
    db.execute(
        text(
            "INSERT INTO pessoas.ciclo (projeto_id, ano, data_inicio, data_fim, vagas, status) "
            "VALUES (:p, 2026, '2026-03-02', '2026-12-11', 30, 'em_execucao')"
        ),
        {"p": projeto_id},
    )
    db.commit()
    cabecalhos = _cabecalhos(cliente, "rafael")

    assert cliente.get(f"/api/v1/ciclos?projeto_id={projeto_id}", headers=cabecalhos).json()["total"] == 1
    assert cliente.get("/api/v1/ciclos?projeto_id=999999", headers=cabecalhos).json()["total"] == 0


def test_eixos_vem_da_migration(cliente, papeis):
    corpo = cliente.get("/api/v1/eixos-de-atuacao", headers=_cabecalhos(cliente, "marina")).json()
    assert {e["codigo"] for e in corpo["itens"]} == {"educacao", "nutricao", "apoio_psicossocial"}


def test_toda_rota_exige_token(cliente):
    for caminho in (
        "/api/v1/projetos",
        "/api/v1/usuarios",
        "/api/v1/usuarios/1",
        "/api/v1/ciclos",
        "/api/v1/eixos-de-atuacao",
    ):
        assert cliente.get(caminho).status_code == 401, caminho
