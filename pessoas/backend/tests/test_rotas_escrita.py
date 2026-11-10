"""Testes das rotas de escrita da spec 001: criacao de usuario e papeis,
organizacao e auditoria. As rotas de escrita de projetos, ciclos e grade
(spec 002) sao do PR #1/#12, com os testes delas (combinado no PR #17).

O que a PADROES secao 7 torna obrigatorio aqui: toda regra de RBAC negada,
toda escrita gerando auditoria, e nenhuma rota de exclusao de recurso.
"""

import pytest
from sqlalchemy import text

# Fixtures compartilhadas com os testes de leitura — importadas, nao
# copiadas, para os dois arquivos semearem o mesmo cenario.
from tests.test_rotas import SENHA, _cabecalhos, cliente, papeis  # noqa: F401

def _auditorias(db, entidade, acao, entidade_id=None):
    db.rollback()  # enxergar o que a rota commitou em outra sessao
    sql = "SELECT count(*) FROM pessoas.log_auditoria WHERE entidade = :e AND acao = :a"
    params = {"e": entidade, "a": acao}
    if entidade_id is not None:
        sql += " AND entidade_id = :i"
        params["i"] = entidade_id
    return db.execute(text(sql), params).scalar_one()


def _eixo_id(db, codigo="educacao"):
    return db.execute(
        text("SELECT id FROM pessoas.eixo_atuacao WHERE codigo = :c"), {"c": codigo}
    ).scalar_one()


# ------------------------------------------------------------- usuarios
NOVO = {"nome": "Joana Nova", "email": "Joana@Seed.MDCA.example", "senha": SENHA}


def test_admin_cria_usuario_com_papeis_e_ele_consegue_entrar(cliente, db, papeis):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/usuarios",
        json={**NOVO, "papeis": ["educador", "psicologo"]},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 201, resposta.text
    corpo = resposta.json()
    assert corpo["email"] == "joana@seed.mdca.example"  # normalizado
    assert corpo["papeis"] == ["educador", "psicologo"]
    assert "senha" not in resposta.text.lower()
    assert _auditorias(db, "usuario", "criar", corpo["id"]) == 1

    assert cliente.get("/api/v1/auth/eu", headers=_cabecalhos(cliente, "joana")).status_code == 200


def test_coordenacao_nao_cria_usuario(cliente, papeis):  # noqa: F811
    resposta = cliente.post("/api/v1/usuarios", json=NOVO, headers=_cabecalhos(cliente, "ana"))
    assert resposta.status_code == 403


def test_email_repetido_e_409(cliente, papeis):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/usuarios",
        json={**NOVO, "email": "ANA@seed.mdca.example"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "email_ja_cadastrado"


def test_papel_inexistente_nao_deixa_usuario_pela_metade(cliente, db, papeis):  # noqa: F811
    """Usuario + papeis e uma transacao so: papel invalido desfaz a criacao."""
    resposta = cliente.post(
        "/api/v1/usuarios",
        json={**NOVO, "papeis": ["educador", "financiador"]},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "papel_inexistente"
    db.rollback()
    assert db.execute(
        text("SELECT count(*) FROM pessoas.usuario WHERE email = 'joana@seed.mdca.example'")
    ).scalar_one() == 0


def test_senha_curta_e_recusada_sem_ecoar_a_senha(cliente, papeis):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/usuarios",
        json={**NOVO, "senha": "curta-xyz"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422
    # Barrada ja no schema (defesa em profundidade, revisao do PR #17).
    assert resposta.json()["erro"]["codigo"] == "dados_invalidos"
    assert [d["campo"] for d in resposta.json()["erro"]["detalhes"]] == ["senha"]
    assert "curta-xyz" not in resposta.text


@pytest.mark.parametrize("email", ["sem-arroba", "nulo\x00@exemplo.example"])
def test_email_obviamente_invalido_e_recusado_no_schema(cliente, papeis, email):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/usuarios",
        json={**NOVO, "email": email},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422
    assert "email" in [d["campo"] for d in resposta.json()["erro"]["detalhes"]]


def test_conceder_e_revogar_papel_valem_no_proximo_request(cliente, db, papeis):  # noqa: F811
    alvo = papeis["educador"].id
    cabecalhos_admin = _cabecalhos(cliente, "carlos")
    cabecalhos_rafael = _cabecalhos(cliente, "rafael")
    assert cliente.get("/api/v1/usuarios", headers=cabecalhos_rafael).status_code == 403
    # A fixture ja concedeu `educador` a ele, e isso tambem foi auditado.
    concessoes_antes = _auditorias(db, "usuario_papel", "conceder_papel", alvo)

    resposta = cliente.post(
        f"/api/v1/usuarios/{alvo}/papeis", json={"codigo": "coordenacao"}, headers=cabecalhos_admin
    )
    assert resposta.status_code == 200
    assert resposta.json()["papeis"] == ["coordenacao", "educador"]
    # Mesmo token: papeis sao lidos do banco a cada requisicao.
    assert cliente.get("/api/v1/usuarios", headers=cabecalhos_rafael).status_code == 200

    # Idempotente: conceder de novo nao e erro nem gera auditoria.
    cliente.post(f"/api/v1/usuarios/{alvo}/papeis", json={"codigo": "coordenacao"}, headers=cabecalhos_admin)
    assert _auditorias(db, "usuario_papel", "conceder_papel", alvo) == concessoes_antes + 1

    resposta = cliente.delete(f"/api/v1/usuarios/{alvo}/papeis/coordenacao", headers=cabecalhos_admin)
    assert resposta.status_code == 200
    assert resposta.json()["papeis"] == ["educador"]
    assert cliente.get("/api/v1/usuarios", headers=cabecalhos_rafael).status_code == 403
    assert _auditorias(db, "usuario_papel", "revogar_papel", alvo) == 1


def test_nao_tira_admin_do_ultimo_admin(cliente, papeis):  # noqa: F811
    resposta = cliente.delete(
        f"/api/v1/usuarios/{papeis['admin'].id}/papeis/admin", headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "ultimo_admin_ativo"


def test_papeis_so_admin_e_404_para_usuario_inexistente(cliente, papeis):  # noqa: F811
    alvo = papeis["educador"].id
    assert cliente.post(
        f"/api/v1/usuarios/{alvo}/papeis", json={"codigo": "admin"}, headers=_cabecalhos(cliente, "ana")
    ).status_code == 403
    assert cliente.delete(
        f"/api/v1/usuarios/{alvo}/papeis/educador", headers=_cabecalhos(cliente, "ana")
    ).status_code == 403

    cabecalhos = _cabecalhos(cliente, "carlos")
    assert cliente.post(
        "/api/v1/usuarios/999999/papeis", json={"codigo": "educador"}, headers=cabecalhos
    ).status_code == 404
    assert cliente.delete("/api/v1/usuarios/999999/papeis/educador", headers=cabecalhos).status_code == 404
    assert cliente.post(
        f"/api/v1/usuarios/{alvo}/papeis", json={"codigo": "financiador"}, headers=cabecalhos
    ).status_code == 422


# ----------------------------------------------------------- organizacao
@pytest.fixture
def organizacao_restaurada(engine_dono):
    """`organizacao` e `organizacao_eixo` nao sao truncadas pelo conftest (a
    linha unica vem da migration). Guarda o estado e devolve no fim, senao
    um teste deixa a organizacao editada para o proximo."""
    with engine_dono.begin() as c:
        linha = c.execute(
            text(
                "SELECT nome, capacidade_maxima_atendimento, horario_funcionamento "
                "FROM pessoas.organizacao"
            )
        ).one()
        eixos = c.execute(text("SELECT organizacao_id, eixo_atuacao_id FROM pessoas.organizacao_eixo")).all()
    yield
    with engine_dono.begin() as c:
        c.execute(
            text(
                "UPDATE pessoas.organizacao SET nome = :n, capacidade_maxima_atendimento = :c, "
                "horario_funcionamento = :h"
            ),
            {"n": linha[0], "c": linha[1], "h": linha[2]},
        )
        c.execute(text("DELETE FROM pessoas.organizacao_eixo"))
        for org, eixo in eixos:
            c.execute(
                text("INSERT INTO pessoas.organizacao_eixo (organizacao_id, eixo_atuacao_id) VALUES (:o, :e)"),
                {"o": org, "e": eixo},
            )


@pytest.mark.parametrize("conta", ["carlos", "ana", "rafael", "marina"])
def test_todo_papel_le_a_organizacao(cliente, papeis, conta):  # noqa: F811
    resposta = cliente.get("/api/v1/organizacao", headers=_cabecalhos(cliente, conta))
    assert resposta.status_code == 200
    assert {"nome", "capacidadeMaximaAtendimento", "eixos"} <= set(resposta.json())


def test_admin_edita_organizacao_e_eixos(cliente, db, papeis, organizacao_restaurada):  # noqa: F811
    eixos = [_eixo_id(db, "educacao"), _eixo_id(db, "nutricao")]
    resposta = cliente.patch(
        "/api/v1/organizacao",
        json={"capacidadeMaximaAtendimento": 180, "horarioFuncionamento": "8h-18h", "eixoIds": eixos},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["capacidadeMaximaAtendimento"] == 180
    assert {e["codigo"] for e in corpo["eixos"]} == {"educacao", "nutricao"}

    db.rollback()
    detalhes = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'organizacao' AND acao = 'atualizar' ORDER BY id DESC LIMIT 1"
        )
    ).scalar_one()
    assert detalhes["capacidade_maxima_atendimento"]["depois"] == 180
    assert detalhes["eixos"]["depois"] == ["educacao", "nutricao"]


@pytest.mark.parametrize("conta", ["ana", "rafael"])
def test_so_admin_edita_organizacao(cliente, papeis, organizacao_restaurada, conta):  # noqa: F811
    resposta = cliente.patch(
        "/api/v1/organizacao", json={"nome": "Outra"}, headers=_cabecalhos(cliente, conta)
    )
    assert resposta.status_code == 403


@pytest.mark.parametrize(
    "corpo", [{}, {"capacidadeMaximaAtendimento": 0}, {"nome": None}, {"eixoIds": [999999]}]
)
def test_organizacao_recusa_dado_invalido(cliente, papeis, organizacao_restaurada, corpo):  # noqa: F811
    resposta = cliente.patch("/api/v1/organizacao", json=corpo, headers=_cabecalhos(cliente, "carlos"))
    assert resposta.status_code == 422


# ------------------------------------------------------------- auditoria
def test_auditoria_lista_filtra_e_mostra_antes_e_depois(
    cliente, db, papeis, organizacao_restaurada  # noqa: F811
):
    cliente.patch(
        "/api/v1/organizacao",
        json={"horarioFuncionamento": "7h-19h"},
        headers=_cabecalhos(cliente, "carlos"),
    )
    organizacao_id = cliente.get(
        "/api/v1/organizacao", headers=_cabecalhos(cliente, "carlos")
    ).json()["id"]
    resposta = cliente.get(
        f"/api/v1/auditoria?entidade=organizacao&entidade_id={organizacao_id}",
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["total"] == 1
    registro = corpo["itens"][0]
    assert registro["acao"] == "atualizar"
    assert registro["usuarioNome"] == "Carlos Admin"
    assert registro["detalhes"]["horario_funcionamento"]["depois"] == "7h-19h"


def test_auditoria_vem_da_mais_recente_e_inclui_acao_de_sistema(cliente, papeis):  # noqa: F811
    corpo = cliente.get("/api/v1/auditoria?tamanho=200", headers=_cabecalhos(cliente, "ana")).json()
    datas = [r["ocorridoEm"] for r in corpo["itens"]]
    assert datas == sorted(datas, reverse=True)
    # O bootstrap do primeiro admin nao tem autor humano.
    assert any(r["usuarioId"] is None and r["usuarioNome"] is None for r in corpo["itens"])


def test_datas_da_api_saem_em_utc(cliente, papeis):  # noqa: F811
    """PADROES secao 2: data sempre em UTC. Sem fixar o fuso na conexao, um
    Postgres com fuso da maquina devolvia `ocorridoEm` com `-03:00`."""
    from app.core.db import engine

    # A sessao da APLICACAO, e nao o padrao do servidor: num Postgres que ja
    # nasce em UTC (o do CI) so olhar a resposta da API nao pegaria a regressao.
    with engine.connect() as conexao:
        assert conexao.execute(text("SHOW timezone")).scalar_one() == "UTC"

    corpo = cliente.get("/api/v1/auditoria?tamanho=5", headers=_cabecalhos(cliente, "ana")).json()
    assert corpo["itens"]
    assert all(r["ocorridoEm"].endswith("Z") for r in corpo["itens"])


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_nao_leem_auditoria(cliente, papeis, conta):  # noqa: F811
    assert cliente.get("/api/v1/auditoria", headers=_cabecalhos(cliente, conta)).status_code == 403


def test_auditoria_nao_se_edita_nem_se_apaga(cliente, papeis):  # noqa: F811
    """RN14: nenhuma rota de escrita sobre a trilha, para papel nenhum."""
    cabecalhos = _cabecalhos(cliente, "carlos")
    for metodo in ("post", "patch", "put", "delete"):
        assert getattr(cliente, metodo)("/api/v1/auditoria", headers=cabecalhos).status_code == 405


def test_auditoria_nunca_devolve_conteudo_confidencial(cliente, db, papeis, engine_dono):  # noqa: F811
    """RN08, defesa em profundidade: mesmo que um registro confidencial tenha
    `detalhes_json` gravado por fora do `registrar()`, a leitura nao devolve."""
    with engine_dono.begin() as c:
        c.execute(
            text(
                "INSERT INTO pessoas.log_auditoria (usuario_id, acao, entidade, entidade_id, detalhes_json) "
                "VALUES (NULL, 'criar', 'atendimento_conteudo', 1, '{\"conteudo\": \"segredo\"}')"
            )
        )
    resposta = cliente.get(
        "/api/v1/auditoria?entidade=atendimento_conteudo", headers=_cabecalhos(cliente, "carlos")
    )
    assert resposta.json()["itens"][0]["detalhes"] is None
    assert "segredo" not in resposta.text


def test_rotas_novas_exigem_token(cliente):  # noqa: F811
    for caminho in ("/api/v1/organizacao", "/api/v1/auditoria", "/api/v1/usuarios"):
        assert cliente.get(caminho).status_code == 401, caminho
