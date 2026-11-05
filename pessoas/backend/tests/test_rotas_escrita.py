"""Testes das rotas de escrita da primeira entrega: projetos, ciclos e grade
(spec 002), criacao de usuario e papeis, organizacao e auditoria (spec 001).

O que a PADROES secao 7 torna obrigatorio aqui: toda regra de RBAC negada,
toda escrita gerando auditoria, e nenhuma rota de exclusao de recurso.
"""

import pytest
from sqlalchemy import text

# Fixtures compartilhadas com os testes de leitura — importadas, nao
# copiadas, para os dois arquivos semearem o mesmo cenario.
from tests.test_rotas import SENHA, _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

LEITORES = [("educador", "rafael"), ("psicologo", "marina")]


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


@pytest.fixture
def ciclo_id(cliente, papeis, projeto_id):  # noqa: F811
    resposta = cliente.post(
        f"/api/v1/projetos/{projeto_id}/ciclos",
        json={"ano": 2026, "dataInicio": "2026-03-02", "dataFim": "2026-12-11", "vagas": 30},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


# ------------------------------------------------------------- projetos
def test_coordenacao_cria_projeto_e_gera_auditoria(cliente, db, papeis):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/projetos",
        json={
            "nome": "Oficina de leitura",
            "tipo": "edital_externo",
            "eixoAtuacaoId": _eixo_id(db),
            "descricao": "Turma da tarde",
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 201, resposta.text
    corpo = resposta.json()
    assert corpo["ativo"] is True and corpo["nome"] == "Oficina de leitura"
    assert _auditorias(db, "projeto", "criar", corpo["id"]) == 1


@pytest.mark.parametrize("papel_conta", LEITORES)
def test_quem_so_le_nao_cria_projeto(cliente, db, papeis, papel_conta):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/projetos",
        json={"nome": "X", "tipo": "projeto_da_casa", "eixoAtuacaoId": _eixo_id(db)},
        headers=_cabecalhos(cliente, papel_conta[1]),
    )
    assert resposta.status_code == 403


def test_criar_projeto_recusa_eixo_inexistente_e_tipo_fora_da_lista(cliente, db, papeis):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, "carlos")
    sem_eixo = cliente.post(
        "/api/v1/projetos",
        json={"nome": "X", "tipo": "projeto_da_casa", "eixoAtuacaoId": 999999},
        headers=cabecalhos,
    )
    assert sem_eixo.status_code == 422
    assert sem_eixo.json()["erro"]["codigo"] == "eixo_inexistente"

    tipo_errado = cliente.post(
        "/api/v1/projetos",
        json={"nome": "X", "tipo": "inventado", "eixoAtuacaoId": _eixo_id(db)},
        headers=cabecalhos,
    )
    assert tipo_errado.status_code == 422


def test_campo_desconhecido_e_recusado(cliente, db, papeis, projeto_id):  # noqa: F811
    """Sem `extra=forbid`, um nome de campo errado seria ignorado e a tela
    acharia que salvou."""
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"eixoId": _eixo_id(db, "nutricao")},
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 422


def test_editar_projeto_audita_so_o_que_mudou(cliente, db, papeis, projeto_id):  # noqa: F811
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"nome": "Reforco escolar 2", "eixoAtuacaoId": _eixo_id(db, "nutricao")},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["nome"] == "Reforco escolar 2"

    db.rollback()
    detalhes = db.execute(
        text(
            "SELECT detalhes_json FROM pessoas.log_auditoria "
            "WHERE entidade = 'projeto' AND acao = 'atualizar' AND entidade_id = :i"
        ),
        {"i": projeto_id},
    ).scalar_one()
    assert detalhes["nome"] == {"antes": "Reforco escolar", "depois": "Reforco escolar 2"}
    assert set(detalhes) == {"nome", "eixo_atuacao_id"}

    # Mandar de novo o mesmo valor nao e mudanca: nenhuma auditoria nova.
    cliente.patch(
        f"/api/v1/projetos/{projeto_id}",
        json={"nome": "Reforco escolar 2"},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert _auditorias(db, "projeto", "atualizar", projeto_id) == 1


def test_patch_de_projeto_ainda_aceita_so_ativo(cliente, papeis, projeto_id):  # noqa: F811
    """E o que a lista de projetos do frontend manda hoje."""
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"ativo": False}, headers=_cabecalhos(cliente, "ana")
    )
    assert resposta.status_code == 200
    assert resposta.json()["ativo"] is False


@pytest.mark.parametrize("corpo", [{}, {"nome": None}, {"tipo": None}])
def test_patch_de_projeto_recusa_vazio_e_nulo_em_campo_obrigatorio(
    cliente, papeis, projeto_id, corpo  # noqa: F811
):
    resposta = cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json=corpo, headers=_cabecalhos(cliente, "ana")
    )
    assert resposta.status_code == 422


def test_obter_projeto_e_404_no_envelope(cliente, papeis, projeto_id):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, "rafael")
    assert cliente.get(f"/api/v1/projetos/{projeto_id}", headers=cabecalhos).status_code == 200
    resposta = cliente.get("/api/v1/projetos/999999", headers=cabecalhos)
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "projeto_nao_encontrado"


# --------------------------------------------------------------- ciclos
def test_ciclo_nasce_planejado_e_gera_auditoria(cliente, db, papeis, ciclo_id):  # noqa: F811
    corpo = cliente.get(f"/api/v1/ciclos/{ciclo_id}", headers=_cabecalhos(cliente, "rafael")).json()
    assert corpo["status"] == "planejado"
    assert corpo["renovacaoDeCicloId"] is None
    assert _auditorias(db, "ciclo", "criar", ciclo_id) == 1


def test_renovacao_cria_ciclo_novo_no_mesmo_projeto(cliente, db, papeis, projeto_id, ciclo_id):  # noqa: F811
    """RN04: renovar e ciclo novo apontando o anterior; o projeto e o mesmo."""
    resposta = cliente.post(
        f"/api/v1/projetos/{projeto_id}/ciclos",
        json={
            "ano": 2027,
            "dataInicio": "2027-03-01",
            "dataFim": "2027-12-10",
            "vagas": 30,
            "renovacaoDeCicloId": ciclo_id,
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 201, resposta.text
    novo = resposta.json()
    assert novo["renovacaoDeCicloId"] == ciclo_id and novo["projetoId"] == projeto_id
    assert _auditorias(db, "ciclo", "renovar", novo["id"]) == 1

    lista = cliente.get(
        f"/api/v1/projetos/{projeto_id}/ciclos", headers=_cabecalhos(cliente, "rafael")
    ).json()
    assert lista["total"] == 2


def test_renovacao_nao_atravessa_projetos(cliente, db, papeis, ciclo_id):  # noqa: F811
    outro = cliente.post(
        "/api/v1/projetos",
        json={"nome": "Outro", "tipo": "projeto_da_casa", "eixoAtuacaoId": _eixo_id(db)},
        headers=_cabecalhos(cliente, "ana"),
    ).json()
    resposta = cliente.post(
        f"/api/v1/projetos/{outro['id']}/ciclos",
        json={
            "ano": 2027,
            "dataInicio": "2027-03-01",
            "dataFim": "2027-12-10",
            "vagas": 10,
            "renovacaoDeCicloId": ciclo_id,
        },
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "renovacao_invalida"


@pytest.mark.parametrize(
    "corpo",
    [
        # Mesmas regras dos CHECK da migration 0006, devolvidas como 422.
        {"ano": 2026, "dataInicio": "2026-12-01", "dataFim": "2026-03-01", "vagas": 10},
        {"ano": 2026, "dataInicio": "2026-03-01", "dataFim": "2026-12-01", "vagas": 0},
        {"ano": 20266, "dataInicio": "2026-03-01", "dataFim": "2026-12-01", "vagas": 10},
        {"ano": 2026, "dataInicio": "2026-03-01", "dataFim": "2026-12-01", "vagas": 10,
         "status": "encerrado"},
    ],
)
def test_ciclo_invalido_e_recusado(cliente, papeis, projeto_id, corpo):  # noqa: F811
    resposta = cliente.post(
        f"/api/v1/projetos/{projeto_id}/ciclos", json=corpo, headers=_cabecalhos(cliente, "ana")
    )
    assert resposta.status_code == 422


def test_ciclo_em_projeto_inexistente_e_404(cliente, papeis):  # noqa: F811
    resposta = cliente.post(
        "/api/v1/projetos/999999/ciclos",
        json={"ano": 2026, "dataInicio": "2026-03-01", "dataFim": "2026-12-01", "vagas": 10},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 404


def test_editar_ciclo_confere_a_vigencia_final(cliente, db, papeis, ciclo_id):  # noqa: F811
    """So `dataFim` no corpo: a checagem precisa usar o `dataInicio` que ja
    esta no banco."""
    cabecalhos = _cabecalhos(cliente, "ana")
    ruim = cliente.patch(f"/api/v1/ciclos/{ciclo_id}", json={"dataFim": "2026-01-01"}, headers=cabecalhos)
    assert ruim.status_code == 422
    assert ruim.json()["erro"]["codigo"] == "vigencia_invalida"

    bom = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}", json={"status": "em_execucao", "vagas": 25}, headers=cabecalhos
    )
    assert bom.status_code == 200, bom.text
    assert bom.json()["status"] == "em_execucao" and bom.json()["vagas"] == 25
    assert _auditorias(db, "ciclo", "atualizar", ciclo_id) == 1


@pytest.mark.parametrize("papel_conta", LEITORES)
def test_quem_so_le_nao_mexe_em_ciclo(cliente, papeis, projeto_id, ciclo_id, papel_conta):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, papel_conta[1])
    assert cliente.post(
        f"/api/v1/projetos/{projeto_id}/ciclos",
        json={"ano": 2026, "dataInicio": "2026-03-01", "dataFim": "2026-12-01", "vagas": 10},
        headers=cabecalhos,
    ).status_code == 403
    assert cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}", json={"vagas": 5}, headers=cabecalhos
    ).status_code == 403
    assert cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias", json={"dias": []}, headers=cabecalhos
    ).status_code == 403


def test_ciclo_nao_tem_rota_de_exclusao(cliente, papeis, ciclo_id):  # noqa: F811
    resposta = cliente.delete(f"/api/v1/ciclos/{ciclo_id}", headers=_cabecalhos(cliente, "carlos"))
    assert resposta.status_code == 405


# --------------------------------------------------------- grade de dias
GRADE = {
    "dias": [
        {"diaSemana": 2, "horaInicio": "14:00", "horaFim": "17:00"},
        {"diaSemana": 4, "horaInicio": "14:00", "horaFim": "17:00"},
    ]
}


def test_grade_e_substituida_inteira_e_auditada_uma_vez(cliente, db, papeis, ciclo_id):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, "ana")
    resposta = cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias", json=GRADE, headers=cabecalhos)
    assert resposta.status_code == 200, resposta.text
    assert [d["diaSemana"] for d in resposta.json()["itens"]] == [2, 4]

    # Troca a grade inteira: a terca some, entra a sexta.
    nova = {"dias": [{"diaSemana": 5, "horaInicio": "08:00", "horaFim": "11:30"}]}
    resposta = cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias", json=nova, headers=cabecalhos)
    assert [d["diaSemana"] for d in resposta.json()["itens"]] == [5]

    lida = cliente.get(f"/api/v1/ciclos/{ciclo_id}/dias", headers=_cabecalhos(cliente, "rafael")).json()
    assert lida["total"] == 1 and lida["itens"][0]["horaFim"] == "11:30:00"

    # Duas reescritas que mudaram algo = duas auditorias; repetir a mesma
    # grade nao gera a terceira.
    cliente.put(f"/api/v1/ciclos/{ciclo_id}/dias", json=nova, headers=cabecalhos)
    assert _auditorias(db, "dia_atividade", "definir_grade", ciclo_id) == 2


@pytest.mark.parametrize(
    "dias",
    [
        [{"diaSemana": 0, "horaInicio": "14:00", "horaFim": "17:00"}],
        [{"diaSemana": 8, "horaInicio": "14:00", "horaFim": "17:00"}],
        [{"diaSemana": 2, "horaInicio": "17:00", "horaFim": "14:00"}],
        [{"diaSemana": 2, "horaInicio": "14:00", "horaFim": "14:00"}],
        [
            {"diaSemana": 2, "horaInicio": "14:00", "horaFim": "17:00"},
            {"diaSemana": 2, "horaInicio": "14:00", "horaFim": "16:00"},
        ],
    ],
)
def test_grade_invalida_e_recusada(cliente, papeis, ciclo_id, dias):  # noqa: F811
    resposta = cliente.put(
        f"/api/v1/ciclos/{ciclo_id}/dias", json={"dias": dias}, headers=_cabecalhos(cliente, "ana")
    )
    assert resposta.status_code == 422


def test_grade_de_ciclo_inexistente_e_404(cliente, papeis):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, "ana")
    assert cliente.get("/api/v1/ciclos/999999/dias", headers=cabecalhos).status_code == 404
    assert cliente.put("/api/v1/ciclos/999999/dias", json=GRADE, headers=cabecalhos).status_code == 404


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


def test_ciclo_com_as_duas_datas_invertidas_e_recusado_no_schema(
    cliente, papeis, ciclo_id  # noqa: F811
):
    resposta = cliente.patch(
        f"/api/v1/ciclos/{ciclo_id}",
        json={"dataInicio": "2026-12-01", "dataFim": "2026-03-01"},
        headers=_cabecalhos(cliente, "ana"),
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "dados_invalidos"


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
def test_auditoria_lista_filtra_e_mostra_antes_e_depois(cliente, db, papeis, projeto_id):  # noqa: F811
    cliente.patch(
        f"/api/v1/projetos/{projeto_id}", json={"nome": "Novo nome"}, headers=_cabecalhos(cliente, "ana")
    )
    resposta = cliente.get(
        f"/api/v1/auditoria?entidade=projeto&entidade_id={projeto_id}",
        headers=_cabecalhos(cliente, "carlos"),
    )
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["total"] == 1
    registro = corpo["itens"][0]
    assert registro["acao"] == "atualizar"
    assert registro["usuarioNome"] == "Ana Coord"
    assert registro["detalhes"]["nome"] == {"antes": "Reforco escolar", "depois": "Novo nome"}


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
    for caminho in ("/api/v1/organizacao", "/api/v1/auditoria", "/api/v1/projetos/1", "/api/v1/ciclos/1/dias"):
        assert cliente.get(caminho).status_code == 401, caminho
