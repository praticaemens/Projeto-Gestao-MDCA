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
    for caminho in ("/api/v1/projetos", "/api/v1/usuarios", "/api/v1/ciclos", "/api/v1/eixos-de-atuacao"):
        assert cliente.get(caminho).status_code == 401, caminho


# ---------------------------------------- criacao e edicao (tarefa 3, spec 002)
def _eixo_id(db, codigo="educacao") -> int:
    return db.execute(
        text("SELECT id FROM pessoas.eixo_atuacao WHERE codigo = :c"), {"c": codigo}
    ).scalar_one()


@pytest.fixture
def ciclo_id(db, projeto_id):
    novo = db.execute(
        text(
            "INSERT INTO pessoas.ciclo (projeto_id, ano, data_inicio, data_fim, vagas) "
            "VALUES (:p, 2026, '2026-02-01', '2026-12-15', 30) RETURNING id"
        ),
        {"p": projeto_id},
    ).scalar_one()
    db.commit()
    return novo


@pytest.fixture
def outro_projeto_id(db):
    novo = db.execute(
        text(
            "INSERT INTO pessoas.projeto (nome, tipo, eixo_atuacao_id, ativo) "
            "SELECT 'Nutricao escolar', 'projeto_da_casa', id, true "
            "FROM pessoas.eixo_atuacao WHERE codigo = 'nutricao' RETURNING id"
        )
    ).scalar_one()
    db.commit()
    return novo


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_quem_so_le_nao_cria_projeto(cliente, db, papeis, conta):
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "X",
            "tipo": "projeto_da_casa",
            "eixoAtuacaoId": _eixo_id(db),
            "responsavelId": papeis["coordenacao"].id,
        },
        headers=_cabecalhos(cliente, conta),
    )
    assert resposta.status_code == 403


def test_coordenacao_cria_projeto_e_gera_auditoria(cliente, db, papeis):
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "Reforco de matematica",
            "tipo": "edital_externo",
            "eixoAtuacaoId": _eixo_id(db),
            "responsavelId": papeis["coordenacao"].id,
            "descricao": "Turma da tarde",
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["nome"] == "Reforco de matematica"
    assert corpo["ativo"] is True
    assert corpo["responsavelId"] == papeis["coordenacao"].id

    db.rollback()
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'criar' AND entidade_id = :i"
        ),
        {"i": corpo["id"]},
    ).scalar_one() == 1


def test_criar_projeto_com_eixo_inexistente_da_404(cliente, papeis):
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "X",
            "tipo": "projeto_da_casa",
            "eixoAtuacaoId": 999999,
            "responsavelId": papeis["coordenacao"].id,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "eixo_nao_encontrado"


def test_criar_projeto_com_tipo_invalido_da_422(cliente, db, papeis):
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "X",
            "tipo": "convenio_municipal",
            "eixoAtuacaoId": _eixo_id(db),
            "responsavelId": papeis["coordenacao"].id,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


def test_criar_projeto_sem_responsavel_da_422(cliente, db, papeis):
    resposta = cliente.post(
        "/api/v1/projetos",
        json={"nome": "X", "tipo": "projeto_da_casa", "eixoAtuacaoId": _eixo_id(db)},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


@pytest.mark.parametrize("situacao", ["inexistente", "inativo"])
def test_criar_projeto_com_responsavel_invalido_da_400(cliente, db, papeis, situacao):
    if situacao == "inexistente":
        responsavel_id = 999999
    else:
        responsavel_id = papeis["educador"].id
        db.execute(
            text("UPDATE pessoas.usuario SET ativo = false WHERE id = :i"), {"i": responsavel_id}
        )
        db.commit()
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "X",
            "tipo": "projeto_da_casa",
            "eixoAtuacaoId": _eixo_id(db),
            "responsavelId": responsavel_id,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "responsavel_invalido"


def test_trocar_responsavel_do_projeto_audita(cliente, db, papeis, projeto_id):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"responsavelId": papeis["educador"].id},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200
    assert resposta.json()["responsavelId"] == papeis["educador"].id

    db.rollback()
    detalhes = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'editar' AND entidade_id = :i"
        ),
        {"i": projeto_id},
    ).scalar_one()
    # projeto_id (fixture) e legado: nasceu sem responsavel.
    assert detalhes == {"responsavel_id_anterior": None, "responsavel_id": papeis["educador"].id}

    segunda = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"responsavelId": papeis["coordenacao"].id},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert segunda.status_code == 200
    db.rollback()
    ultima = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'editar' AND entidade_id = :i "
            "ORDER BY id DESC LIMIT 1"
        ),
        {"i": projeto_id},
    ).scalar_one()
    assert ultima == {
        "responsavel_id_anterior": papeis["educador"].id,
        "responsavel_id": papeis["coordenacao"].id,
    }


def test_trocar_responsavel_por_conta_inativa_da_400(cliente, db, papeis, projeto_id):
    db.execute(
        text("UPDATE pessoas.usuario SET ativo = false WHERE id = :i"), {"i": papeis["educador"].id}
    )
    db.commit()
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"responsavelId": papeis["educador"].id},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "responsavel_invalido"
    db.rollback()
    assert db.execute(
        text("SELECT responsavel_id FROM pessoas.projeto WHERE id = :i"), {"i": projeto_id}
    ).scalar_one() is None


def test_responsavel_null_explicito_da_422(cliente, db, papeis, projeto_id):
    db.execute(
        text("UPDATE pessoas.projeto SET responsavel_id = :r WHERE id = :p"),
        {"r": papeis["coordenacao"].id, "p": projeto_id},
    )
    db.commit()
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"responsavelId": None},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 422
    db.rollback()
    assert db.execute(
        text("SELECT responsavel_id FROM pessoas.projeto WHERE id = :i"), {"i": projeto_id}
    ).scalar_one() == papeis["coordenacao"].id


def test_trocar_responsavel_por_conta_inexistente_da_400(cliente, papeis, projeto_id):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"responsavelId": 999999},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "responsavel_invalido"


def test_editar_projeto_muda_campos_e_audita_editar(cliente, db, papeis, projeto_id):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"nome": "Reforco escolar (tarde)", "descricao": "Nova turma"},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200
    assert resposta.json()["nome"] == "Reforco escolar (tarde)"

    db.rollback()
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'editar' AND entidade_id = :i"
        ),
        {"i": projeto_id},
    ).scalar_one() == 1


def test_descricao_null_explicito_limpa_o_campo_e_audita(cliente, db, papeis, projeto_id):
    cabecalhos = _cabecalhos(cliente, "ana")
    cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"descricao": "Turma da tarde"}, headers=cabecalhos
    )

    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"descricao": None}, headers=cabecalhos
    )
    assert resposta.status_code == 200
    assert resposta.json()["descricao"] is None

    db.rollback()
    assert db.execute(
        text("SELECT descricao FROM pessoas.projeto WHERE id = :i"), {"i": projeto_id}
    ).scalar_one() is None
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'editar' AND entidade_id = :i"
        ),
        {"i": projeto_id},
    ).scalar_one() == 2


def test_descricao_ausente_no_patch_nao_mexe_no_campo(cliente, papeis, projeto_id):
    cabecalhos = _cabecalhos(cliente, "ana")
    cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"descricao": "Turma da tarde"}, headers=cabecalhos
    )

    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"nome": "Outro nome"}, headers=cabecalhos
    )
    assert resposta.status_code == 200
    assert resposta.json()["descricao"] == "Turma da tarde"


def test_editar_e_ativo_juntos_geram_duas_auditorias(cliente, db, papeis, projeto_id):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"nome": "Novo nome", "ativo": False},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200

    db.rollback()
    acoes = (
        db.execute(
            text(
                "SELECT acao FROM pessoas.log_auditoria "
                "WHERE entidade = 'projeto' AND entidade_id = :i ORDER BY id"
            ),
            {"i": projeto_id},
        )
        .scalars()
        .all()
    )
    assert acoes == ["editar", "desativar"]


def _auditorias_do_projeto(db, projeto_id):
    db.rollback()
    return db.execute(
        text("SELECT count(*) FROM pessoas.log_auditoria WHERE entidade = 'projeto' AND entidade_id = :i"),
        {"i": projeto_id},
    ).scalar_one()


def test_patch_de_projeto_vazio_devolve_200_sem_auditoria(cliente, db, papeis, projeto_id):
    resposta = cliente.patch(f"/api/v1/projetos/{projeto_id}", json={}, headers=_cabecalhos(cliente, "ana"))
    assert resposta.status_code == 200
    assert resposta.json()["id"] == projeto_id
    assert _auditorias_do_projeto(db, projeto_id) == 0


def test_patch_de_projeto_vazio_em_projeto_inexistente_da_404(cliente, papeis):
    resposta = cliente.patch("/api/v1/projetos/999999", json={}, headers=_cabecalhos(cliente, "ana"))
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "projeto_nao_encontrado"


@pytest.mark.parametrize("campo", ["nome", "tipo", "eixoAtuacaoId"])
def test_null_explicito_em_campo_nao_anulavel_da_422(cliente, db, papeis, projeto_id, campo):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={campo: None}, headers=_cabecalhos(cliente, "ana")
    )
    assert resposta.status_code == 422
    db.rollback()
    assert db.execute(
        text("SELECT nome FROM pessoas.projeto WHERE id = :i"), {"i": projeto_id}
    ).scalar_one() == "Reforco escolar"
    assert _auditorias_do_projeto(db, projeto_id) == 0


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_leem_projetos_e_ciclos(cliente, papeis, ciclo_id, conta):
    cabecalhos = _cabecalhos(cliente, conta)
    projetos = cliente.get("/api/v1/projetos", headers=cabecalhos)
    ciclos = cliente.get("/api/v1/ciclos", headers=cabecalhos)
    assert projetos.status_code == 200
    assert projetos.json()["total"] == 1
    assert ciclos.status_code == 200
    assert [c["id"] for c in ciclos.json()["itens"]] == [ciclo_id]


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_quem_so_le_nao_cria_ciclo(cliente, papeis, projeto_id, conta):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={
            "projetoId": projeto_id,
            "ano": 2026,
            "dataInicio": "2026-02-01",
            "dataFim": "2026-12-15",
            "vagas": 20,
        },
        headers=_cabecalhos(cliente, conta),
    )
    assert resposta.status_code == 403


def test_admin_cria_ciclo_e_gera_auditoria(cliente, db, papeis, projeto_id):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={
            "projetoId": projeto_id,
            "ano": 2027,
            "dataInicio": "2027-02-01",
            "dataFim": "2027-12-15",
            "vagas": 25,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["projetoId"] == projeto_id

    db.rollback()
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'criar' AND entidade_id = :i"
        ),
        {"i": corpo["id"]},
    ).scalar_one() == 1


def test_criar_ciclo_com_projeto_inexistente_da_404(cliente, papeis):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={
            "projetoId": 999999,
            "ano": 2026,
            "dataInicio": "2026-02-01",
            "dataFim": "2026-12-15",
            "vagas": 20,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "projeto_nao_encontrado"


@pytest.mark.parametrize(
    "campos",
    [
        {"dataInicio": "2026-12-01", "dataFim": "2026-02-01"},
        {"vagas": 0},
    ],
)
def test_criar_ciclo_com_dados_invalidos_da_422(cliente, papeis, projeto_id, campos):
    corpo = {
        "projetoId": projeto_id,
        "ano": 2026,
        "dataInicio": "2026-02-01",
        "dataFim": "2026-12-15",
        "vagas": 20,
        **campos,
    }
    resposta = cliente.post("/api/v1/ciclos", json=corpo, headers=_cabecalhos(cliente, "carlos"))
    assert resposta.status_code == 422


def test_renovacao_de_ciclo_de_outro_projeto_e_recusada(
    cliente, papeis, ciclo_id, outro_projeto_id
):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={
            "projetoId": outro_projeto_id,
            "ano": 2027,
            "dataInicio": "2027-02-01",
            "dataFim": "2027-12-15",
            "vagas": 20,
            "renovacaoDeCicloId": ciclo_id,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "ciclo_invalido"


def test_renovacao_de_ciclo_inexistente_da_404(cliente, papeis, projeto_id):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={
            "projetoId": projeto_id,
            "ano": 2027,
            "dataInicio": "2027-02-01",
            "dataFim": "2027-12-15",
            "vagas": 20,
            "renovacaoDeCicloId": 999999,
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "ciclo_de_renovacao_nao_encontrado"


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_quem_so_le_nao_edita_ciclo(cliente, papeis, ciclo_id, conta):
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}", json={"vagas": 10}, headers=_cabecalhos(cliente, conta)
    )
    assert resposta.status_code == 403


def test_editar_ciclo_so_data_fim_que_fica_antes_do_inicio_salvo_e_recusada(
    cliente, papeis, ciclo_id
):
    # ciclo_id (fixture): data_inicio=2026-02-01, data_fim=2026-12-15.
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"dataFim": "2026-01-01"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "ciclo_invalido"


def test_editar_ciclo_so_data_inicio_que_passa_do_fim_salvo_e_recusada(
    cliente, db, papeis, ciclo_id
):
    # ciclo_id (fixture): data_inicio=2026-02-01, data_fim=2026-12-15.
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"dataInicio": "2027-01-10"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "ciclo_invalido"
    db.rollback()
    assert str(
        db.execute(text("SELECT data_inicio FROM pessoas.ciclo WHERE id = :i"), {"i": ciclo_id}).scalar_one()
    ) == "2026-02-01"


def test_editar_ciclo_muda_vagas_e_audita(cliente, db, papeis, ciclo_id):
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}", json={"vagas": 40}, headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 200
    assert resposta.json()["vagas"] == 40

    db.rollback()
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'editar' AND entidade_id = :i"
        ),
        {"i": ciclo_id},
    ).scalar_one() == 1


def test_ciclo_inexistente_da_404_no_patch(cliente, papeis):
    resposta = cliente.patch(
        "/api/v1/ciclos/999999", json={"vagas": 10}, headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 404


def test_status_do_ciclo_anda_planejado_execucao_encerrado_e_audita(
    cliente, db, papeis, ciclo_id
):
    cabecalhos = _cabecalhos(cliente, "ana")
    for novo in ("em_execucao", "encerrado"):
        resposta = cliente.patch(
            f"/api/v1/ciclos/{ciclo_id}", json={"status": novo}, headers=cabecalhos
        )
        assert resposta.status_code == 200
        assert resposta.json()["status"] == novo

    db.rollback()
    detalhes = (
        db.execute(
            text(
                "SELECT detalhes_json FROM pessoas.log_auditoria "
                "WHERE entidade = 'ciclo' AND acao = 'editar' AND entidade_id = :i ORDER BY id"
            ),
            {"i": ciclo_id},
        )
        .scalars()
        .all()
    )
    assert [(d["status_anterior"], d["status"]) for d in detalhes] == [
        ("planejado", "em_execucao"),
        ("em_execucao", "encerrado"),
    ]


@pytest.mark.parametrize(
    ("atual", "pedido"),
    [
        ("planejado", "encerrado"),  # pular etapa
        ("em_execucao", "planejado"),  # voltar
    ],
)
def test_transicao_de_status_fora_da_maquina_da_409_e_nao_muda_nada(
    cliente, db, papeis, ciclo_id, atual, pedido
):
    db.execute(
        text("UPDATE pessoas.ciclo SET status = :s WHERE id = :i"), {"s": atual, "i": ciclo_id}
    )
    db.commit()

    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"status": pedido, "vagas": 99},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "transicao_de_status_invalida"

    db.rollback()
    assert tuple(
        db.execute(
            text("SELECT status, vagas FROM pessoas.ciclo WHERE id = :i"), {"i": ciclo_id}
        ).one()
    ) == (atual, 30)
    assert db.execute(
        text(
            "SELECT count(*) FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND entidade_id = :i"
        ),
        {"i": ciclo_id},
    ).scalar_one() == 0


def test_status_igual_ao_atual_nao_e_transicao(cliente, papeis, ciclo_id):
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"status": "planejado"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 200
    assert resposta.json()["status"] == "planejado"


def test_status_desconhecido_da_422(cliente, papeis, ciclo_id):
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"status": "cancelado"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_quem_so_le_nao_grava_grade_de_dias(cliente, papeis, ciclo_id, conta):
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": [{"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"}]},
        headers=_cabecalhos(cliente, conta),
    )
    assert resposta.status_code == 403


def test_grava_grade_de_dias_substitui_a_anterior_e_audita(cliente, db, papeis, ciclo_id):
    primeira = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": [{"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"}]},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert primeira.status_code == 200
    assert len(primeira.json()) == 1

    segunda = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 2, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
                {"diaSemana": 4, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
            ]
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert segunda.status_code == 200
    assert len(segunda.json()) == 2

    db.rollback()
    # A grade antiga nao sobrevive: so os dois dias novos estao na tabela.
    assert (
        db.execute(
            text("SELECT count(*) FROM pessoas.dia_atividade WHERE ciclo_id = :c"),
            {"c": ciclo_id},
        ).scalar_one()
        == 2
    )
    detalhes = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'definir_dias_atividade' AND entidade_id = :i "
            "ORDER BY id"
        ),
        {"i": ciclo_id},
    ).scalars().all()
    assert len(detalhes) == 2  # uma auditoria por chamada de PUT, nao por dia da grade
    assert detalhes[0] == {
        "antes": [],
        "depois": [{"dia_semana": 2, "hora_inicio": "14:00:00", "hora_fim": "17:00:00"}],
    }
    assert detalhes[1]["antes"] == detalhes[0]["depois"]
    assert [d["dia_semana"] for d in detalhes[1]["depois"]] == [2, 4]
    # Nada mais e auditado com a entidade antiga.
    assert db.execute(
        text("SELECT count(*) FROM pessoas.log_auditoria WHERE entidade = 'dia_atividade'")
    ).scalar_one() == 0


def _auditorias_da_grade(db, ciclo_id):
    db.rollback()
    return db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'definir_dias_atividade' AND entidade_id = :i "
            "ORDER BY id"
        ),
        {"i": ciclo_id},
    ).scalars().all()


def test_grade_identica_a_atual_nao_gera_auditoria(cliente, db, papeis, ciclo_id):
    grade = {
        "dias": [
            {"diaSemana": 4, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
            {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
        ]
    }
    cabecalhos = _cabecalhos(cliente, "ana")
    assert cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", json=grade, headers=cabecalhos).status_code == 200
    # Mesma grade, em outra ordem: continua sendo a mesma grade.
    grade["dias"].reverse()
    repetida = cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", json=grade, headers=cabecalhos)
    assert repetida.status_code == 200
    assert len(repetida.json()) == 2
    assert len(_auditorias_da_grade(db, ciclo_id)) == 1


def test_grade_vazia_limpa_a_grade_e_audita_antes_e_depois(cliente, db, papeis, ciclo_id):
    cabecalhos = _cabecalhos(cliente, "ana")
    cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": [{"diaSemana": 3, "horaInicio": "08:00:00", "horaFim": "10:00:00"}]},
        headers=cabecalhos,
    )
    vazia = cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", json={"dias": []}, headers=cabecalhos)
    assert vazia.status_code == 200
    assert vazia.json() == []

    detalhes = _auditorias_da_grade(db, ciclo_id)
    assert db.execute(
        text("SELECT count(*) FROM pessoas.dia_atividade WHERE ciclo_id = :c"), {"c": ciclo_id}
    ).scalar_one() == 0
    assert len(detalhes) == 2
    assert detalhes[1] == {
        "antes": [{"dia_semana": 3, "hora_inicio": "08:00:00", "hora_fim": "10:00:00"}],
        "depois": [],
    }


def test_grade_com_dia_fora_do_intervalo_iso_da_422(cliente, papeis, ciclo_id):
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": [{"diaSemana": 8, "horaInicio": "14:00:00", "horaFim": "17:00:00"}]},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


def test_grade_com_dias_duplicados_no_mesmo_request_da_erro_limpo(cliente, papeis, ciclo_id):
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "18:00:00"},
            ]
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "dia_atividade_sobreposto"


def test_grade_com_horarios_sobrepostos_no_mesmo_dia_e_recusada(cliente, papeis, ciclo_id):
    # Inicios diferentes: o UNIQUE do banco nao pegaria, mas viraria duas
    # sessoes sobrepostas na spec 004.
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 2, "horaInicio": "15:00:00", "horaFim": "18:00:00"},
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
            ]
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 400
    assert resposta.json()["erro"]["codigo"] == "dia_atividade_sobreposto"


def test_grade_aceita_horarios_encostados_e_mesmo_horario_em_dias_diferentes(
    cliente, papeis, ciclo_id
):
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
                {"diaSemana": 2, "horaInicio": "17:00:00", "horaFim": "19:00:00"},
                {"diaSemana": 4, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
            ]
        },
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 200
    assert len(resposta.json()) == 3


def test_resposta_do_put_da_grade_vem_na_ordem_do_get(cliente, papeis, ciclo_id):
    cabecalhos = _cabecalhos(cliente, "ana")
    gravacao = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 5, "horaInicio": "08:00:00", "horaFim": "10:00:00"},
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
                {"diaSemana": 2, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
            ]
        },
        headers=cabecalhos,
    )
    assert gravacao.status_code == 200
    leitura = cliente.get(f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", headers=cabecalhos)
    chave = [(d["diaSemana"], d["horaInicio"]) for d in gravacao.json()]
    assert chave == [(2, "09:00:00"), (2, "14:00:00"), (5, "08:00:00")]
    assert chave == [(d["diaSemana"], d["horaInicio"]) for d in leitura.json()]


@pytest.mark.parametrize(
    "inicio, fim",
    [("14:00:00-03:00", "17:00:00"), ("14:00:00", "17:00:00Z"), ("14:00:00+00:00", "17:00:00+00:00")],
)
def test_grade_com_horario_com_fuso_da_422(cliente, papeis, ciclo_id, inicio, fim):
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 2, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
                {"diaSemana": 2, "horaInicio": inicio, "horaFim": fim},
            ]
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 422


@pytest.mark.parametrize("conta", ["carlos", "ana", "rafael", "marina"])
def test_todo_papel_le_grade_de_dias_em_ordem(cliente, papeis, ciclo_id, conta):
    gravacao = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={
            "dias": [
                {"diaSemana": 4, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
                {"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"},
                {"diaSemana": 2, "horaInicio": "09:00:00", "horaFim": "11:00:00"},
            ]
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert gravacao.status_code == 200

    resposta = cliente.get(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", headers=_cabecalhos(cliente, conta)
    )
    assert resposta.status_code == 200
    assert [(d["diaSemana"], d["horaInicio"]) for d in resposta.json()] == [
        (2, "09:00:00"),
        (2, "14:00:00"),
        (4, "09:00:00"),
    ]


def test_ler_grade_de_ciclo_sem_dias_devolve_lista_vazia(cliente, papeis, ciclo_id):
    resposta = cliente.get(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", headers=_cabecalhos(cliente, "rafael")
    )
    assert resposta.status_code == 200
    assert resposta.json() == []


def test_ler_grade_de_ciclo_inexistente_da_404(cliente, papeis):
    resposta = cliente.get(
        "/api/v1/ciclos/999999/dias-de-atividade", headers=_cabecalhos(cliente, "rafael")
    )
    assert resposta.status_code == 404


def test_grade_de_ciclo_inexistente_da_404(cliente, papeis):
    resposta = cliente.put(
        "/api/v1/ciclos/999999/dias-de-atividade",
        json={"dias": []},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 404


# ------------------------------------------- US-06: encerrado e somente leitura
def _encerrar(db, ciclo_id):
    db.execute(
        text("UPDATE pessoas.ciclo SET status = 'encerrado' WHERE id = :i"), {"i": ciclo_id}
    )
    db.commit()


@pytest.mark.parametrize(
    "corpo",
    [{"vagas": 10}, {"status": "em_execucao"}, {"status": "planejado"}, {"dataFim": "2026-12-31"}],
)
def test_ciclo_encerrado_nao_aceita_patch(cliente, db, papeis, ciclo_id, corpo):
    _encerrar(db, ciclo_id)
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}", json=corpo, headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "ciclo_encerrado"


def test_ciclo_encerrado_nao_aceita_grade_nova_mas_continua_legivel(
    cliente, db, papeis, ciclo_id
):
    cabecalhos = _cabecalhos(cliente, "ana")
    gravacao = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": [{"diaSemana": 2, "horaInicio": "14:00:00", "horaFim": "17:00:00"}]},
        headers=cabecalhos,
    )
    assert gravacao.status_code == 200
    _encerrar(db, ciclo_id)

    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade",
        json={"dias": []},
        headers=cabecalhos,
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "ciclo_encerrado"

    leitura = cliente.get(
        f"/api/v1/ciclos/{ciclo_id}/dias-de-atividade", headers=_cabecalhos(cliente, "rafael")
    )
    assert leitura.status_code == 200
    assert len(leitura.json()) == 1


# ------------------------------------------- US-06: encerramento automatico
def _novo_ciclo(db, projeto_id, inicio, fim, status="planejado", renova=None):
    novo = db.execute(
        text(
            "INSERT INTO pessoas.ciclo "
            "(projeto_id, ano, data_inicio, data_fim, vagas, status, renovacao_de_ciclo_id) "
            "VALUES (:p, :ano, :i, :f, 30, :s, :r) RETURNING id"
        ),
        {"p": projeto_id, "ano": int(inicio[:4]), "i": inicio, "f": fim, "s": status, "r": renova},
    ).scalar_one()
    db.commit()
    return novo


def test_encerramento_automatico_so_pega_em_execucao_que_passou_da_data_fim(db, projeto_id):
    from datetime import date

    from app.services import projetos

    vencido_em_execucao = _novo_ciclo(db, projeto_id, "2025-02-01", "2025-12-15", "em_execucao")
    vencido_planejado = _novo_ciclo(db, projeto_id, "2025-03-01", "2025-11-30")
    termina_hoje = _novo_ciclo(db, projeto_id, "2026-02-01", "2026-06-10", "em_execucao")
    ja_encerrado = _novo_ciclo(db, projeto_id, "2024-02-01", "2024-12-15", "encerrado")

    encerrados = projetos.encerrar_ciclos_vencidos(db, hoje=date(2026, 6, 10))
    db.commit()
    assert encerrados == [vencido_em_execucao]

    status = dict(
        db.execute(
            text("SELECT id, status FROM pessoas.ciclo WHERE projeto_id = :p"), {"p": projeto_id}
        ).all()
    )
    assert status[termina_hoje] == "em_execucao"  # data_fim e o ultimo dia: ainda vale
    assert status[ja_encerrado] == "encerrado"
    # Provisorio ate a P-9 da spec 002: `planejado` vencido nao e encerrado.
    assert status[vencido_planejado] == "planejado"

    auditoria = db.execute(
        text(
            "SELECT entidade_id, usuario_id, detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'encerrar' ORDER BY entidade_id"
        )
    ).all()
    assert [(a.entidade_id, a.usuario_id) for a in auditoria] == [(vencido_em_execucao, None)]
    assert auditoria[0].detalhes_json["status_anterior"] == "em_execucao"

    # Idempotente: a segunda rodada no mesmo dia nao encontra nada.
    assert projetos.encerrar_ciclos_vencidos(db, hoje=date(2026, 6, 10)) == []


def test_hoje_na_operacao_vem_do_banco(db):
    from datetime import date

    from app.services import projetos

    assert isinstance(projetos.hoje_na_operacao(db), date)


def test_script_de_encerramento_em_simulacao_nao_grava(db, projeto_id, capsys):
    from scripts import encerra_ciclos_vencidos

    vencido = _novo_ciclo(db, projeto_id, "2020-02-01", "2020-12-15", "em_execucao")
    assert encerra_ciclos_vencidos.main(["--simular"]) == 0
    assert f": encerraria 1 ciclo(s): {vencido}." in capsys.readouterr().out

    db.rollback()
    assert db.execute(
        text("SELECT status FROM pessoas.ciclo WHERE id = :i"), {"i": vencido}
    ).scalar_one() == "em_execucao"

    assert encerra_ciclos_vencidos.main([]) == 0
    db.rollback()
    assert db.execute(
        text("SELECT status FROM pessoas.ciclo WHERE id = :i"), {"i": vencido}
    ).scalar_one() == "encerrado"


def test_lista_de_ciclos_filtra_pendencia_de_renovacao_e_responsavel(
    cliente, db, papeis, projeto_id, outro_projeto_id
):
    db.execute(
        text("UPDATE pessoas.projeto SET responsavel_id = :r WHERE id = :p"),
        {"r": papeis["coordenacao"].id, "p": projeto_id},
    )
    db.commit()
    renovado = _novo_ciclo(db, projeto_id, "2024-02-01", "2024-12-15", "encerrado")
    _novo_ciclo(db, projeto_id, "2025-02-01", "2025-12-15", "encerrado", renova=renovado)
    pendente_meu = db.execute(
        text("SELECT id FROM pessoas.ciclo WHERE renovacao_de_ciclo_id = :r"), {"r": renovado}
    ).scalar_one()
    pendente_de_outro = _novo_ciclo(db, outro_projeto_id, "2025-02-01", "2025-12-15", "encerrado")
    _novo_ciclo(db, projeto_id, "2026-02-01", "2026-12-15", "em_execucao")

    cabecalhos = _cabecalhos(cliente, "ana")
    todos = cliente.get("/api/v1/ciclos?pendente_renovacao=true", headers=cabecalhos).json()
    assert sorted(c["id"] for c in todos["itens"]) == sorted([pendente_meu, pendente_de_outro])
    assert all(c["pendenteRenovacao"] for c in todos["itens"])

    meus = cliente.get(
        f"/api/v1/ciclos?pendente_renovacao=true&responsavel_id={papeis['coordenacao'].id}",
        headers=cabecalhos,
    ).json()
    assert [c["id"] for c in meus["itens"]] == [pendente_meu]


# ------------------------------------------- US-07: renovacao
def _corpo_de_renovacao(**campos):
    return {
        "ano": 2027,
        "dataInicio": "2027-02-01",
        "dataFim": "2027-12-15",
        "vagas": 25,
        **campos,
    }


def test_renovar_ciclo_encerrado_cria_o_seguinte_no_mesmo_projeto_e_audita(
    cliente, db, papeis, projeto_id, ciclo_id
):
    _encerrar(db, ciclo_id)
    cabecalhos = _cabecalhos(cliente, "ana")
    antes = cliente.get(f"/api/v1/projetos/{projeto_id}/ciclos", headers=cabecalhos).json()
    assert antes[0]["pendenteRenovacao"] is True

    resposta = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar", json=_corpo_de_renovacao(), headers=cabecalhos
    )
    assert resposta.status_code == 201
    novo = resposta.json()
    assert novo["projetoId"] == projeto_id
    assert novo["renovacaoDeCicloId"] == ciclo_id
    assert novo["status"] == "planejado"
    assert novo["pendenteRenovacao"] is False

    depois = cliente.get(f"/api/v1/projetos/{projeto_id}/ciclos", headers=cabecalhos).json()
    assert [c["pendenteRenovacao"] for c in depois] == [False, False]

    db.rollback()
    detalhes = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'ciclo' AND acao = 'criar' AND entidade_id = :i"
        ),
        {"i": novo["id"]},
    ).scalar_one()
    assert detalhes["renovacao_de_ciclo_id"] == ciclo_id


@pytest.mark.parametrize("status", ["planejado", "em_execucao"])
def test_renovar_ciclo_que_nao_encerrou_da_409(cliente, db, papeis, ciclo_id, status):
    db.execute(
        text("UPDATE pessoas.ciclo SET status = :s WHERE id = :i"), {"s": status, "i": ciclo_id}
    )
    db.commit()
    resposta = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar",
        json=_corpo_de_renovacao(),
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "renovacao_invalida"


def test_ciclo_so_e_renovado_uma_vez_por_qualquer_das_duas_rotas(
    cliente, db, papeis, projeto_id, ciclo_id
):
    _encerrar(db, ciclo_id)
    cabecalhos = _cabecalhos(cliente, "carlos")
    primeira = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar", json=_corpo_de_renovacao(), headers=cabecalhos
    )
    assert primeira.status_code == 201

    pela_mesma_rota = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar", json=_corpo_de_renovacao(), headers=cabecalhos
    )
    pela_criacao = cliente.post(
        "/api/v1/ciclos",
        json={**_corpo_de_renovacao(), "projetoId": projeto_id, "renovacaoDeCicloId": ciclo_id},
        headers=cabecalhos,
    )
    for resposta in (pela_mesma_rota, pela_criacao):
        assert resposta.status_code == 409
        assert resposta.json()["erro"]["codigo"] == "renovacao_invalida"


def test_criar_ciclo_renovando_ciclo_nao_encerrado_da_409(cliente, papeis, projeto_id, ciclo_id):
    resposta = cliente.post(
        "/api/v1/ciclos",
        json={**_corpo_de_renovacao(), "projetoId": projeto_id, "renovacaoDeCicloId": ciclo_id},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "renovacao_invalida"


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_quem_so_le_nao_renova_ciclo(cliente, db, papeis, ciclo_id, conta):
    _encerrar(db, ciclo_id)
    resposta = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar",
        json=_corpo_de_renovacao(),
        headers=_cabecalhos(cliente, conta),
    )
    assert resposta.status_code == 403


def test_renovar_ciclo_inexistente_da_404(cliente, papeis):
    resposta = cliente.post(
        "/api/v1/ciclos/999999/renovar",
        json=_corpo_de_renovacao(),
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "ciclo_nao_encontrado"


def test_renovar_com_vigencia_invertida_da_422(cliente, db, papeis, ciclo_id):
    _encerrar(db, ciclo_id)
    resposta = cliente.post(
        f"/api/v1/ciclos/{ciclo_id}/renovar",
        json=_corpo_de_renovacao(dataInicio="2027-12-15", dataFim="2027-02-01"),
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


# ------------------------------------------- US-07: historico do projeto
@pytest.mark.parametrize("conta", ["carlos", "ana", "rafael", "marina"])
def test_historico_do_projeto_vem_em_ordem_cronologica(cliente, db, papeis, projeto_id, conta):
    # Inseridos fora de ordem, e com `ano` repetido (a spec permite).
    c2026 = _novo_ciclo(db, projeto_id, "2026-02-01", "2026-12-15")
    c2024 = _novo_ciclo(db, projeto_id, "2024-02-01", "2024-06-30", "encerrado")
    c2024b = _novo_ciclo(db, projeto_id, "2024-08-01", "2024-12-15", "encerrado")

    resposta = cliente.get(
        f"/api/v1/projetos/{projeto_id}/ciclos", headers=_cabecalhos(cliente, conta)
    )
    assert resposta.status_code == 200
    assert [c["id"] for c in resposta.json()] == [c2024, c2024b, c2026]


def test_historico_de_projeto_inexistente_da_404(cliente, papeis):
    resposta = cliente.get(
        "/api/v1/projetos/999999/ciclos", headers=_cabecalhos(cliente, "rafael")
    )
    assert resposta.status_code == 404


def test_historico_desempata_mesmo_inicio_pelo_id(cliente, db, papeis, projeto_id):
    primeiro = _novo_ciclo(db, projeto_id, "2026-02-01", "2026-06-30")
    segundo = _novo_ciclo(db, projeto_id, "2026-02-01", "2026-12-15")
    anterior = _novo_ciclo(db, projeto_id, "2025-02-01", "2025-12-15", "encerrado")

    resposta = cliente.get(
        f"/api/v1/projetos/{projeto_id}/ciclos", headers=_cabecalhos(cliente, "ana")
    )
    assert [c["id"] for c in resposta.json()] == [anterior, primeiro, segundo]


# ------------------------------------- revisao do PR #12: pendencia e filtros
def test_pendencia_em_projeto_legado_sem_responsavel(cliente, db, papeis, projeto_id):
    # projeto_id (fixture) tem responsavel_id NULL, como os anteriores a 0008.
    pendente = _novo_ciclo(db, projeto_id, "2025-02-01", "2025-12-15", "encerrado")
    cabecalhos = _cabecalhos(cliente, "ana")

    todos = cliente.get("/api/v1/ciclos?pendente_renovacao=true", headers=cabecalhos).json()
    assert [(c["id"], c["pendenteRenovacao"]) for c in todos["itens"]] == [(pendente, True)]

    # Sem responsavel, a pendencia nao aparece no filtro de ninguem (P-12).
    de_alguem = cliente.get(
        f"/api/v1/ciclos?pendente_renovacao=true&responsavel_id={papeis['coordenacao'].id}",
        headers=cabecalhos,
    ).json()
    assert de_alguem["total"] == 0


def test_lista_de_ciclos_sem_pendencia(cliente, db, papeis, projeto_id):
    renovado = _novo_ciclo(db, projeto_id, "2024-02-01", "2024-12-15", "encerrado")
    continuacao = _novo_ciclo(db, projeto_id, "2025-02-01", "2025-12-15", "em_execucao", renova=renovado)
    planejado = _novo_ciclo(db, projeto_id, "2026-02-01", "2026-12-15")
    _novo_ciclo(db, projeto_id, "2023-02-01", "2023-12-15", "encerrado")  # pendente

    resposta = cliente.get(
        "/api/v1/ciclos?pendente_renovacao=false", headers=_cabecalhos(cliente, "rafael")
    ).json()
    assert sorted(c["id"] for c in resposta["itens"]) == sorted([renovado, continuacao, planejado])
    assert not any(c["pendenteRenovacao"] for c in resposta["itens"])


# ------------------------------------- revisao do PR #12: guarda do script
def test_script_de_encerramento_recusa_role_que_nao_e_pessoas_app(db, projeto_id, monkeypatch, capsys):
    import os

    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import NullPool

    from app.core import db as modulo_db
    from scripts import encerra_ciclos_vencidos

    vencido = _novo_ciclo(db, projeto_id, "2020-02-01", "2020-12-15", "em_execucao")
    # A URL da role DONA das tabelas: exatamente o que o script deve recusar.
    engine_dono = create_engine(os.environ["DATABASE_URL_MIGRATIONS"], poolclass=NullPool)
    monkeypatch.setattr(modulo_db, "SessionLocal", sessionmaker(bind=engine_dono))
    try:
        assert encerra_ciclos_vencidos.main([]) == 1
    finally:
        engine_dono.dispose()

    erro = capsys.readouterr().err
    assert "so roda como 'pessoas_app'" in erro
    assert "dono_dev" not in erro and "postgresql" not in erro  # nunca a URL
    db.rollback()
    assert db.execute(
        text("SELECT status FROM pessoas.ciclo WHERE id = :i"), {"i": vencido}
    ).scalar_one() == "em_execucao"
    assert db.execute(
        text("SELECT count(*) FROM pessoas.log_auditoria WHERE acao = 'encerrar'")
    ).scalar_one() == 0


# ------------------------------------- revisao do PR #12: B-12-2, concorrencia real
def test_renovacao_concorrente_do_mesmo_ciclo_da_renovacao_invalida_nunca_duas(db, papeis, ciclo_id):
    """Duas sessoes reais: a 1a trava o ciclo anterior e renova; a 2a tenta
    renovar o mesmo ciclo e fica BLOQUEADA no FOR UPDATE; a 1a commita; a 2a
    tem de terminar em RenovacaoInvalida — nunca criar uma segunda renovacao
    (sem indice unico, o `foi_renovado` lido junto com o lock a deixaria
    passar) nem estourar IntegrityError."""
    import threading
    import time
    from datetime import date

    from sqlalchemy import select

    from app.core.db import SessionLocal
    from app.models.ciclo import Ciclo
    from app.services import projetos

    _encerrar(db, ciclo_id)
    autor = papeis["coordenacao"].id
    dados = {"ano": 2027, "data_inicio": date(2027, 2, 1), "data_fim": date(2027, 12, 15), "vagas": 25}
    resultado: dict[str, object] = {}

    def segunda_renovacao() -> None:
        sessao = SessionLocal()
        try:
            projetos.renovar_ciclo(sessao, autor_id=autor, ciclo_id=ciclo_id, **dados)
            sessao.commit()
            resultado["fim"] = "renovou"
        except Exception as erro:  # noqa: BLE001 — o tipo e o que o teste confere
            sessao.rollback()
            resultado["fim"] = erro
        finally:
            sessao.close()

    primeira = SessionLocal()
    try:
        primeira.execute(select(Ciclo).where(Ciclo.id == ciclo_id).with_for_update()).one()
        thread = threading.Thread(target=segunda_renovacao)
        thread.start()

        # Barreira: so segue quando a 2a sessao estiver de fato esperando lock.
        limite = time.monotonic() + 10
        while True:
            db.rollback()
            esperando = db.execute(
                text(
                    "SELECT count(*) FROM pg_stat_activity "
                    "WHERE datname = current_database() AND wait_event_type = 'Lock'"
                )
            ).scalar_one()
            if esperando:
                break
            assert time.monotonic() < limite, "a 2a sessao nunca chegou a esperar o lock"
            time.sleep(0.05)

        projetos.renovar_ciclo(primeira, autor_id=autor, ciclo_id=ciclo_id, **dados)
        primeira.commit()
    finally:
        primeira.close()

    thread.join(timeout=10)
    assert not thread.is_alive()
    assert isinstance(resultado["fim"], projetos.RenovacaoInvalida), resultado["fim"]

    db.rollback()
    assert db.execute(
        text("SELECT count(*) FROM pessoas.ciclo WHERE renovacao_de_ciclo_id = :c"),
        {"c": ciclo_id},
    ).scalar_one() == 1
