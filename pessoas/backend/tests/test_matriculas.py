"""Testes de matriculas (spec 005). Um ou mais por criterio de aceite."""

from datetime import date, timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from tests.test_rotas import _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

API = "/api/v1"


def _auditorias(db, entidade, acao=None, entidade_id=None):
    db.rollback()
    sql = "SELECT acao, detalhes_json FROM public.log_auditoria WHERE entidade = :e"
    params: dict = {"e": entidade}
    if acao:
        sql += " AND acao = :a"
        params["a"] = acao
    if entidade_id is not None:
        sql += " AND entidade_id = :i"
        params["i"] = entidade_id
    return db.execute(text(sql + " ORDER BY id"), params).all()


def _novo_ciclo(db, projeto, *, ano=2026, vagas=2, status="em_execucao", renova=None):
    novo = db.execute(
        text(
            "INSERT INTO public.ciclo (projeto_id, ano, data_inicio, data_fim, vagas, "
            "status, renovacao_de_ciclo_id) VALUES (:p, :ano, make_date(:ano, 2, 2), "
            "make_date(:ano, 12, 11), :vagas, :status, :renova) RETURNING id"
        ),
        {"p": projeto, "ano": ano, "vagas": vagas, "status": status, "renova": renova},
    ).scalar_one()
    db.commit()
    return novo


def _outro_projeto(db) -> int:
    novo = db.execute(
        text(
            "INSERT INTO public.projeto (nome, tipo, eixo_atuacao_id) "
            "SELECT 'Oficina ficticia', 'projeto_da_casa', id FROM public.eixo_atuacao "
            "WHERE codigo = 'educacao' RETURNING id"
        )
    ).scalar_one()
    db.commit()
    return novo


@pytest.fixture
def ana(cliente, papeis):  # noqa: F811
    return _cabecalhos(cliente, "ana")


@pytest.fixture
def ciclo_id(db, projeto_id):  # noqa: F811
    return _novo_ciclo(db, projeto_id)


@pytest.fixture
def familia_id(cliente, ana):  # noqa: F811
    return cliente.post(
        f"{API}/familias", json={"nomeReferencia": "Familia Ficticia"}, headers=ana
    ).json()["id"]


def _crianca(cliente, cabecalhos, familia, nome="Crianca Ficticia", nascimento="2016-05-10"):  # noqa: F811
    resposta = cliente.post(
        f"{API}/criancas",
        json={"familiaId": familia, "nome": nome, "nascimento": nascimento,
              "responsavel": "Responsavel Ficticio"},
        headers=cabecalhos,
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


@pytest.fixture
def crianca_id(cliente, ana, familia_id):  # noqa: F811
    return _crianca(cliente, ana, familia_id)


def _matricular(cliente, cabecalhos, crianca, ciclo, entrada="2026-03-02", **extra):  # noqa: F811
    return cliente.post(
        f"{API}/matriculas",
        json={"criancaId": crianca, "cicloId": ciclo, "dataEntrada": entrada, **extra},
        headers=cabecalhos,
    )


@pytest.fixture
def matricula_id(cliente, ana, crianca_id, ciclo_id):  # noqa: F811
    resposta = _matricular(cliente, ana, crianca_id, ciclo_id)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


# ------------------------------------------------------------------ RBAC
def test_psicologo_le_dentro_do_escopo_e_educador_nao(
    cliente, papeis, projeto_id, ciclo_id, matricula_id  # noqa: F811
):
    """`auth/permissoes.py`: "educador e psicologo so veem o que for dos
    projetos de que sao membros". Ate 2026-11-30 as rotas de matricula
    conferiam so o papel, entao bastava enumerar ids de ciclo para colher
    nome de crianca, entrada, saida e motivo de saida de qualquer projeto."""
    marina = _cabecalhos(cliente, "marina")
    ana = _cabecalhos(cliente, "ana")

    # Fora dos projetos dela: 404, nao 403 — dizer "existe, mas nao e seu"
    # ja entrega dado (mesma regra de `services/escopo.py`).
    assert cliente.get(f"{API}/matriculas/{matricula_id}", headers=marina).status_code == 404
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=marina).status_code == 404
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/matriculas", headers=marina).status_code == 404

    # Membro do projeto: le normalmente, que e o que a spec 005 promete.
    assert cliente.post(
        f"{API}/projetos/{projeto_id}/membros",
        json={"usuarioId": papeis["psicologo"].id, "papel": "membro"},
        headers=ana,
    ).status_code in (200, 201)
    assert cliente.get(f"{API}/matriculas/{matricula_id}", headers=marina).status_code == 200
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=marina).status_code == 200
    assert _matricular(cliente, marina, 1, ciclo_id).status_code == 403

    rafael = _cabecalhos(cliente, "rafael")
    assert cliente.get(f"{API}/matriculas/{matricula_id}", headers=rafael).status_code == 403
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/matriculas", headers=rafael).status_code == 403


def test_nao_existe_rota_de_exclusao(cliente, ana, matricula_id):  # noqa: F811
    assert cliente.delete(f"{API}/matriculas/{matricula_id}", headers=ana).status_code == 405


# -------------------------------------------------------------- matricula
def test_matricula_nasce_ativa_e_e_auditada(cliente, db, ana, matricula_id):  # noqa: F811
    corpo = cliente.get(f"{API}/matriculas/{matricula_id}", headers=ana).json()
    assert corpo["status"] == "ativa" and corpo["dataSaida"] is None
    assert len(_auditorias(db, "matricula", "criar", matricula_id)) == 1


def test_segunda_matricula_ativa_no_mesmo_ciclo_e_recusada(
    cliente, ana, crianca_id, ciclo_id, matricula_id  # noqa: F811
):
    resposta = _matricular(cliente, ana, crianca_id, ciclo_id)
    assert resposta.status_code == 409
    assert resposta.json()["erro"]["codigo"] == "ja_matriculada"


def test_banco_garante_uma_ativa_por_ciclo(db, crianca_id, ciclo_id, matricula_id):
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO public.matricula (crianca_id, ciclo_id, data_entrada) "
                "VALUES (:c, :ci, '2026-04-01')"
            ),
            {"c": crianca_id, "ci": ciclo_id},
        )
    db.rollback()


def test_volta_ao_mesmo_ciclo_depois_de_sair(
    cliente, ana, crianca_id, ciclo_id, matricula_id  # noqa: F811
):
    cliente.post(
        f"{API}/matriculas/{matricula_id}/desligar",
        json={"dataSaida": "2026-05-01", "motivo": "Parou"},
        headers=ana,
    )
    assert _matricular(cliente, ana, crianca_id, ciclo_id, "2026-08-03").status_code == 201


def test_regras_de_entrada(cliente, db, ana, familia_id, crianca_id, projeto_id):  # noqa: F811
    encerrado = _novo_ciclo(db, projeto_id, ano=2025, status="encerrado")
    assert (
        _matricular(cliente, ana, crianca_id, encerrado, "2025-03-03").json()["erro"]["codigo"]
        == "ciclo_encerrado"
    )
    aberto = _novo_ciclo(db, _outro_projeto(db))
    fora = _matricular(cliente, ana, crianca_id, aberto, "2027-01-10")
    assert fora.status_code == 422 and fora.json()["erro"]["codigo"] == "data_invalida"

    inativa = _crianca(cliente, ana, familia_id, nome="Inativa Ficticia")
    cliente.patch(
        f"{API}/criancas/{inativa}",
        json={"ativo": False, "motivo": "Mudou"},
        headers=ana,
    )
    assert (
        _matricular(cliente, ana, inativa, aberto).json()["erro"]["codigo"] == "crianca_inativa"
    )
    assert _matricular(cliente, ana, 999999, aberto).status_code == 422
    assert _matricular(cliente, ana, crianca_id, 999999).status_code == 404


def test_pendencia_externa_bloqueia_ate_dispensar(
    cliente, ana, familia_id, ciclo_id  # noqa: F811
):
    """RN11 / US-11 corrigida."""
    candidato = cliente.post(
        f"{API}/fila-espera",
        json={"nome": "Candidato Cras", "aprovacaoExterna": "aguardando"},
        headers=ana,
    ).json()["id"]
    crianca = cliente.post(
        f"{API}/fila-espera/{candidato}/promover",
        json={"familiaId": familia_id, "dataNascimento": "2015-07-07"},
        headers=ana,
    ).json()["crianca"]["id"]

    bloqueada = _matricular(cliente, ana, crianca, ciclo_id)
    assert bloqueada.status_code == 422
    assert bloqueada.json()["erro"]["codigo"] == "aprovacao_externa_pendente"

    cliente.patch(
        f"{API}/fila-espera/{candidato}", json={"aprovacaoExterna": "dispensada"}, headers=ana
    )
    assert _matricular(cliente, ana, crianca, ciclo_id).status_code == 201


# ------------------------------------------------------------------ vagas
def test_ciclo_cheio_avisa_e_confirmar_grava(
    cliente, db, ana, familia_id, ciclo_id  # noqa: F811
):
    criancas = [
        _crianca(cliente, ana, familia_id, nome=f"Vaga {i}", nascimento=f"201{i}-01-01")
        for i in range(3)
    ]
    assert _matricular(cliente, ana, criancas[0], ciclo_id).status_code == 201
    assert _matricular(cliente, ana, criancas[1], ciclo_id).status_code == 201

    cheio = _matricular(cliente, ana, criancas[2], ciclo_id)
    assert cheio.status_code == 409
    assert cheio.json()["erro"]["codigo"] == "ciclo_sem_vagas"
    assert cheio.json()["erro"]["detalhes"] == [{"vagas": 2, "ocupadas": 2, "pedidas": 1}]

    vagas = cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=ana).json()
    assert vagas == {"cicloId": ciclo_id, "vagas": 2, "ocupadas": 2, "disponiveis": 0}

    confirmada = _matricular(cliente, ana, criancas[2], ciclo_id, confirmarSemVaga=True)
    assert confirmada.status_code == 201
    (linha,) = _auditorias(db, "matricula", "criar", confirmada.json()["id"])
    assert linha.detalhes_json["acima_das_vagas"] is True


def test_desligamento_libera_a_vaga_na_hora(
    cliente, db, ana, ciclo_id, matricula_id  # noqa: F811
):
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=ana).json()["ocupadas"] == 1
    resposta = cliente.post(
        f"{API}/matriculas/{matricula_id}/desligar",
        json={"dataSaida": "2026-06-30", "motivo": "Mudou de escola"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["status"] == "encerrada"
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=ana).json()["ocupadas"] == 0
    assert len(_auditorias(db, "matricula", "desligar", matricula_id)) == 1


# ------------------------------------------------------------ desligamento
def test_desligar_valida_data_e_motivo(cliente, ana, matricula_id):  # noqa: F811
    url = f"{API}/matriculas/{matricula_id}/desligar"
    futura = (date.today() + timedelta(days=3)).isoformat()
    assert cliente.post(url, json={"dataSaida": futura, "motivo": "X"}, headers=ana).status_code == 422
    assert (
        cliente.post(url, json={"dataSaida": "2026-02-10", "motivo": "X"}, headers=ana).status_code
        == 422
    )
    assert (
        cliente.post(url, json={"dataSaida": "2026-05-01", "motivo": " "}, headers=ana).status_code
        == 422
    )
    cliente.post(url, json={"dataSaida": "2026-05-01", "motivo": "Saiu"}, headers=ana)
    assert cliente.post(url, json={"dataSaida": "2026-05-02", "motivo": "De novo"}, headers=ana).status_code == 409


def test_historico_da_crianca_mostra_todas_as_matriculas(
    cliente, db, ana, crianca_id, ciclo_id, matricula_id  # noqa: F811
):
    """US-13 (fechada pela spec 005) e US-16: matriculas simultaneas e
    passadas, com o projeto e o ano."""
    outro = _novo_ciclo(db, _outro_projeto(db))
    _matricular(cliente, ana, crianca_id, outro)
    cliente.post(
        f"{API}/matriculas/{matricula_id}/desligar",
        json={"dataSaida": "2026-06-30", "motivo": "Concluiu"},
        headers=ana,
    )
    corpo = cliente.get(f"{API}/criancas/{crianca_id}", headers=ana).json()
    situacoes = sorted((m["projetoNome"], m["status"], m["cicloAno"]) for m in corpo["matriculas"])
    assert situacoes == [
        ("Oficina ficticia", "ativa", 2026),
        ("Reforco escolar", "encerrada", 2026),
    ]


# ------------------------------------------------------------ transferencia
def test_transferencia_encerra_e_cria_numa_operacao(
    cliente, db, ana, crianca_id, matricula_id  # noqa: F811
):
    destino_ciclo = _novo_ciclo(db, _outro_projeto(db))
    resposta = cliente.post(
        f"{API}/matriculas/{matricula_id}/transferir",
        json={"cicloDestinoId": destino_ciclo, "data": "2026-07-01", "motivo": "Mudou de turno"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["origem"]["status"] == "encerrada"
    assert corpo["origem"]["dataSaida"] == "2026-07-01"
    assert corpo["destino"]["status"] == "ativa"
    assert corpo["destino"]["origemMatriculaId"] == matricula_id
    assert len(_auditorias(db, "matricula", "transferir", matricula_id)) == 1


def test_transferencia_que_falha_no_destino_nao_encerra_a_origem(
    cliente, db, ana, matricula_id, projeto_id  # noqa: F811
):
    encerrado = _novo_ciclo(db, _outro_projeto(db), ano=2025, status="encerrado")
    resposta = cliente.post(
        f"{API}/matriculas/{matricula_id}/transferir",
        json={"cicloDestinoId": encerrado, "data": "2026-07-01", "motivo": "X"},
        headers=ana,
    )
    assert resposta.status_code == 422
    assert cliente.get(f"{API}/matriculas/{matricula_id}", headers=ana).json()["status"] == "ativa"


# -------------------------------------------------------------- rematricula
def test_rematricula_em_bloco_no_ciclo_renovado(
    cliente, db, ana, familia_id, projeto_id  # noqa: F811
):
    anterior = _novo_ciclo(db, projeto_id, ano=2025, status="encerrado", vagas=10)
    # Matriculas no ciclo anterior gravadas direto: ele ja esta encerrado.
    criancas = [
        _crianca(cliente, ana, familia_id, nome=f"Remat {i}", nascimento=f"201{i}-02-02")
        for i in range(2)
    ]
    for c in criancas:
        db.execute(
            text(
                "INSERT INTO public.matricula (crianca_id, ciclo_id, data_entrada) "
                "VALUES (:c, :ci, '2025-03-03')"
            ),
            {"c": c, "ci": anterior},
        )
    db.commit()
    novo = _novo_ciclo(db, projeto_id, ano=2026, vagas=10, renova=anterior)

    lista = cliente.get(f"{API}/ciclos/{novo}/rematricula", headers=ana).json()
    assert sorted(i["criancaId"] for i in lista["itens"]) == sorted(criancas)

    fora = cliente.post(
        f"{API}/ciclos/{novo}/rematricula",
        json={"criancaIds": [criancas[0], 999999], "dataEntrada": "2026-02-02"},
        headers=ana,
    )
    assert fora.status_code == 409

    resposta = cliente.post(
        f"{API}/ciclos/{novo}/rematricula",
        json={"criancaIds": criancas, "dataEntrada": "2026-02-02"},
        headers=ana,
    )
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["total"] == 2
    assert all(m["origemMatriculaId"] for m in resposta.json()["itens"])
    assert cliente.get(f"{API}/ciclos/{novo}/rematricula", headers=ana).json()["total"] == 0
    assert len(_auditorias(db, "matricula", "rematricular")) == 2


# ------------------------------------------------- desativacao da crianca
def test_desativar_crianca_encerra_as_matriculas_ativas(
    cliente, db, ana, crianca_id, ciclo_id, matricula_id  # noqa: F811
):
    """Spec 005: a crianca desativada (PATCH das telas, spec 016) sai das
    matriculas ativas na mesma operacao, com a data de hoje."""
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}",
        json={"ativo": False, "motivo": "Parou de vir"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    matricula = cliente.get(f"{API}/matriculas/{matricula_id}", headers=ana).json()
    assert matricula["status"] == "encerrada"
    assert matricula["dataSaida"] == date.today().isoformat()
    assert matricula["motivoSaida"] == "Cadastro desativado: Parou de vir"
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/vagas", headers=ana).json()["ocupadas"] == 0


def test_desativar_com_matricula_que_ainda_nao_comecou(
    cliente, db, ana, familia_id, projeto_id  # noqa: F811
):
    """Matricula com entrada futura (ciclo planejado) sai no proprio dia da
    entrada: a saida nunca fica antes da entrada."""
    futuro = date.today() + timedelta(days=40)
    ciclo = db.execute(
        text(
            "INSERT INTO public.ciclo (projeto_id, ano, data_inicio, data_fim, vagas, status) "
            "VALUES (:p, :ano, :i, :f, 10, 'planejado') RETURNING id"
        ),
        {"p": projeto_id, "ano": futuro.year, "i": futuro, "f": futuro + timedelta(days=100)},
    ).scalar_one()
    db.commit()
    crianca = _crianca(cliente, ana, familia_id, nome="Futura Ficticia")
    matricula = _matricular(cliente, ana, crianca, ciclo, futuro.isoformat()).json()["id"]
    resposta = cliente.patch(
        f"{API}/criancas/{crianca}", json={"ativo": False, "motivo": "Desistiu"}, headers=ana
    )
    assert resposta.status_code == 200, resposta.text
    corpo = cliente.get(f"{API}/matriculas/{matricula}", headers=ana).json()
    assert corpo["status"] == "encerrada" and corpo["dataSaida"] == futuro.isoformat()
