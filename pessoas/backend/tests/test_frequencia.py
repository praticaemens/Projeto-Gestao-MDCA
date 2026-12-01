"""Testes de frequencia (spec 006). Datas relativas a hoje: os testes nao
podem quebrar porque o calendario andou."""

from datetime import date, timedelta

import pytest
from sqlalchemy import text

from tests.test_rotas import _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

API = "/api/v1"
HOJE = date.today()
INICIO = HOJE - timedelta(days=70)
FIM = HOJE + timedelta(days=30)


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


@pytest.fixture
def ana(cliente, papeis):  # noqa: F811
    return _cabecalhos(cliente, "ana")


@pytest.fixture
def rafael(cliente, papeis):  # noqa: F811
    return _cabecalhos(cliente, "rafael")


def _ciclo(db, projeto, status="em_execucao") -> int:
    novo = db.execute(
        text(
            "INSERT INTO public.ciclo (projeto_id, ano, data_inicio, data_fim, vagas, status) "
            "VALUES (:p, :ano, :i, :f, 30, :s) RETURNING id"
        ),
        {"p": projeto, "ano": HOJE.year, "i": INICIO, "f": FIM, "s": status},
    ).scalar_one()
    # Grade: segunda e quarta.
    for dia in (1, 3):
        db.execute(
            text(
                "INSERT INTO public.dia_atividade (ciclo_id, dia_semana, hora_inicio, hora_fim) "
                "VALUES (:c, :d, '14:00', '16:00')"
            ),
            {"c": novo, "d": dia},
        )
    db.commit()
    return novo


@pytest.fixture
def ciclo_id(db, projeto_id):  # noqa: F811
    return _ciclo(db, projeto_id)


@pytest.fixture
def educador_no_ciclo(cliente, ana, papeis, ciclo_id):  # noqa: F811
    resposta = cliente.put(
        f"{API}/ciclos/{ciclo_id}/educadores",
        json={"usuarioIds": [papeis["educador"].id]},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text


def _sessao(cliente, cabecalhos, ciclo, dia: date, hora="09:00"):  # noqa: F811
    resposta = cliente.post(
        f"{API}/ciclos/{ciclo}/sessoes",
        json={"data": dia.isoformat(), "horaInicio": hora, "horaFim": "10:00"},
        headers=cabecalhos,
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


def _matriculadas(cliente, ana, ciclo, quantas=2, entrada=None):  # noqa: F811
    familia = cliente.post(
        f"{API}/familias", json={"nomeReferencia": "Familia Ficticia"}, headers=ana
    ).json()["id"]
    ids = []
    for i in range(quantas):
        crianca = cliente.post(
            f"{API}/criancas",
            # Confirmado: chamar o helper duas vezes repete "Aluno 0" com a
            # mesma data, e o aviso de duplicidade da spec 004 barraria.
            json={
                "familiaId": familia,
                "nome": f"Aluno {i}",
                "nascimento": f"201{i}-01-01",
                "responsavel": "Responsavel Ficticio",
                "confirmarDuplicidade": True,
            },
            headers=ana,
        ).json()["id"]
        matricula = cliente.post(
            f"{API}/matriculas",
            json={
                "criancaId": crianca,
                "cicloId": ciclo,
                "dataEntrada": (entrada or INICIO).isoformat(),
            },
            headers=ana,
        )
        assert matricula.status_code == 201, matricula.text
        ids.append(matricula.json()["id"])
    return ids


def _lancar(cliente, cabecalhos, sessao, registros):  # noqa: F811
    return cliente.put(
        f"{API}/sessoes/{sessao}/chamada",
        json={"registros": [{"matriculaId": m, "status": s} for m, s in registros]},
        headers=cabecalhos,
    )


# ---------------------------------------------------- educadores do ciclo
def test_so_educador_ativo_entra_no_ciclo(cliente, db, ana, papeis, ciclo_id):  # noqa: F811
    url = f"{API}/ciclos/{ciclo_id}/educadores"
    psicologa = cliente.put(url, json={"usuarioIds": [papeis["psicologo"].id]}, headers=ana)
    assert psicologa.status_code == 422
    assert psicologa.json()["erro"]["codigo"] == "educador_invalido"

    ok = cliente.put(url, json={"usuarioIds": [papeis["educador"].id]}, headers=ana)
    assert ok.status_code == 200
    assert [e["id"] for e in ok.json()["itens"]] == [papeis["educador"].id]
    assert len(_auditorias(db, "ciclo", "definir_educadores", ciclo_id)) == 1

    rafael = _cabecalhos(cliente, "rafael")
    assert cliente.put(url, json={"usuarioIds": []}, headers=rafael).status_code == 403


def test_ciclo_encerrado_nao_muda_educadores(cliente, db, ana, papeis, projeto_id):  # noqa: F811
    """Revisao do PR #19: ciclo encerrado e so leitura (US-06) tambem aqui."""
    encerrado = _ciclo(db, projeto_id, status="encerrado")
    resposta = cliente.put(
        f"{API}/ciclos/{encerrado}/educadores",
        json={"usuarioIds": [papeis["educador"].id]},
        headers=ana,
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "ciclo_encerrado"


# ------------------------------------------------------------------ sessoes
def test_gerar_sessoes_pela_grade_e_idempotente(cliente, db, ana, ciclo_id):  # noqa: F811
    esperado = sum(
        1
        for n in range((FIM - INICIO).days + 1)
        if (INICIO + timedelta(days=n)).isoweekday() in (1, 3)
    )
    primeira = cliente.post(f"{API}/ciclos/{ciclo_id}/sessoes/gerar", headers=ana).json()
    assert primeira == {"criadas": esperado, "total": esperado}
    segunda = cliente.post(f"{API}/ciclos/{ciclo_id}/sessoes/gerar", headers=ana).json()
    assert segunda == {"criadas": 0, "total": esperado}

    sessoes = cliente.get(f"{API}/ciclos/{ciclo_id}/sessoes", headers=ana).json()["itens"]
    assert {date.fromisoformat(s["data"]).isoweekday() for s in sessoes} == {1, 3}
    assert len(_auditorias(db, "ciclo", "gerar_sessoes", ciclo_id)) == 1


def test_ciclo_encerrado_nao_gera_nem_cria_sessao(cliente, db, ana, projeto_id):  # noqa: F811
    encerrado = _ciclo(db, projeto_id, status="encerrado")
    gerar = cliente.post(f"{API}/ciclos/{encerrado}/sessoes/gerar", headers=ana)
    assert gerar.status_code == 422 and gerar.json()["erro"]["codigo"] == "ciclo_encerrado"


def test_cancelar_sessao_exige_motivo_e_nao_vale_com_chamada(
    cliente, db, ana, ciclo_id  # noqa: F811
):
    feriado = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=3))
    url = f"{API}/sessoes/{feriado}"
    assert cliente.patch(url, json={"status": "cancelada"}, headers=ana).status_code == 422
    cancelada = cliente.patch(
        url, json={"status": "cancelada", "motivoCancelamento": "Feriado municipal"}, headers=ana
    )
    assert cancelada.status_code == 200 and cancelada.json()["status"] == "cancelada"
    reativada = cliente.patch(url, json={"status": "prevista"}, headers=ana)
    assert reativada.json()["motivoCancelamento"] is None

    (matricula,) = _matriculadas(cliente, ana, ciclo_id, 1)
    _lancar(cliente, ana, feriado, [(matricula, "presente")])
    bloqueado = cliente.patch(
        url, json={"status": "cancelada", "motivoCancelamento": "X"}, headers=ana
    )
    assert bloqueado.status_code == 422
    acoes = [a for a, _ in _auditorias(db, "sessao", entidade_id=feriado)]
    assert acoes[:3] == ["criar", "cancelar", "reativar"]


# ------------------------------------------------------------------ chamada
def test_chamada_lista_so_quem_estava_matriculado_na_data(
    cliente, ana, ciclo_id  # noqa: F811
):
    dia = HOJE - timedelta(days=10)
    sessao = _sessao(cliente, ana, ciclo_id, dia)
    antiga, desligada = _matriculadas(cliente, ana, ciclo_id, 2)
    cliente.post(
        f"{API}/matriculas/{desligada}/desligar",
        json={"dataSaida": (dia - timedelta(days=1)).isoformat(), "motivo": "Saiu"},
        headers=ana,
    )
    (depois,) = _matriculadas(cliente, ana, ciclo_id, 1, entrada=dia + timedelta(days=1))

    chamada = cliente.get(f"{API}/sessoes/{sessao}/chamada", headers=ana).json()
    assert [c["matriculaId"] for c in chamada["criancas"]] == [antiga]
    assert depois not in [c["matriculaId"] for c in chamada["criancas"]]

    fora = _lancar(cliente, ana, sessao, [(desligada, "presente")])
    assert fora.status_code == 422 and fora.json()["erro"]["codigo"] == "chamada_invalida"


def test_lancar_grava_quem_e_corrige_sem_duplicar(
    cliente, db, ana, papeis, ciclo_id, educador_no_ciclo, rafael  # noqa: F811
):
    sessao = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=2))
    um, dois = _matriculadas(cliente, ana, ciclo_id, 2)

    primeira = _lancar(cliente, rafael, sessao, [(um, "presente"), (dois, "falta")])
    assert primeira.status_code == 200, primeira.text
    corpo = primeira.json()
    assert {c["matriculaId"]: c["status"] for c in corpo["criancas"]} == {
        um: "presente",
        dois: "falta",
    }
    assert corpo["sessao"]["chamadaFeita"] is True
    assert corpo["atrasoDias"] == 2 and corpo["lancamentoAtrasado"] is False

    corrigida = _lancar(cliente, ana, sessao, [(dois, "falta_justificada")])
    assert corrigida.status_code == 200
    db.rollback()
    linhas = db.execute(
        text(
            "SELECT matricula_id, status, registrado_por_usuario_id FROM public.presenca "
            "WHERE sessao_id = :s ORDER BY matricula_id"
        ),
        {"s": sessao},
    ).all()
    assert [(m, s) for m, s, _ in linhas] == [(um, "presente"), (dois, "falta_justificada")]
    autores = {m: a for m, _, a in linhas}
    assert autores[um] == papeis["educador"].id
    assert autores[dois] == papeis["coordenacao"].id
    assert len(_auditorias(db, "sessao", "registrar_chamada", sessao)) == 2


def test_lancamento_atrasado_e_sinalizado_sem_impedir(
    cliente, db, ana, ciclo_id  # noqa: F811
):
    sessao = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=20))
    (matricula,) = _matriculadas(cliente, ana, ciclo_id, 1)
    resposta = _lancar(cliente, ana, sessao, [(matricula, "presente")])
    assert resposta.status_code == 200
    assert resposta.json()["atrasoDias"] == 20
    assert resposta.json()["lancamentoAtrasado"] is True
    (_, detalhes) = _auditorias(db, "sessao", "registrar_chamada", sessao)[0]
    assert detalhes["atraso_dias"] == 20


def test_sessao_futura_ou_cancelada_recusa_chamada(cliente, ana, ciclo_id):  # noqa: F811
    (matricula,) = _matriculadas(cliente, ana, ciclo_id, 1)
    futura = _sessao(cliente, ana, ciclo_id, HOJE + timedelta(days=5))
    assert _lancar(cliente, ana, futura, [(matricula, "presente")]).status_code == 422

    cancelada = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=1))
    cliente.patch(
        f"{API}/sessoes/{cancelada}",
        json={"status": "cancelada", "motivoCancelamento": "Chuva"},
        headers=ana,
    )
    assert _lancar(cliente, ana, cancelada, [(matricula, "presente")]).status_code == 422


def test_educador_so_no_seu_ciclo_e_psicologo_nunca(
    cliente, db, ana, papeis, projeto_id, ciclo_id, educador_no_ciclo, rafael  # noqa: F811
):
    sessao = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=1))
    assert cliente.get(f"{API}/sessoes/{sessao}/chamada", headers=rafael).status_code == 200
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/sessoes", headers=rafael).status_code == 200

    outro = _ciclo(db, projeto_id)
    sessao_alheia = _sessao(cliente, ana, outro, HOJE - timedelta(days=1))
    assert cliente.get(f"{API}/sessoes/{sessao_alheia}/chamada", headers=rafael).status_code == 403
    assert cliente.get(f"{API}/ciclos/{outro}/sessoes", headers=rafael).status_code == 403

    marina = _cabecalhos(cliente, "marina")
    assert cliente.get(f"{API}/sessoes/{sessao}/chamada", headers=marina).status_code == 403
    # Educador nao gera, nao cancela e nao ve o relatorio.
    assert cliente.post(f"{API}/ciclos/{ciclo_id}/sessoes/gerar", headers=rafael).status_code == 403
    assert cliente.get(f"{API}/ciclos/{ciclo_id}/frequencia", headers=rafael).status_code == 403


def test_nao_existe_rota_de_exclusao(cliente, ana, ciclo_id):  # noqa: F811
    sessao = _sessao(cliente, ana, ciclo_id, HOJE - timedelta(days=1))
    assert cliente.delete(f"{API}/sessoes/{sessao}", headers=ana).status_code == 405


# ---------------------------------------------------------------- relatorio
def test_relatorio_conta_na_data_da_sessao_e_destaca_faltas(
    cliente, ana, ciclo_id  # noqa: F811
):
    assiduo, faltoso = _matriculadas(cliente, ana, ciclo_id, 2)
    dias = [HOJE - timedelta(days=n) for n in (12, 9, 6, 3)]
    sessoes = [_sessao(cliente, ana, ciclo_id, d) for d in dias]
    _lancar(cliente, ana, sessoes[0], [(assiduo, "presente"), (faltoso, "presente")])
    _lancar(cliente, ana, sessoes[1], [(assiduo, "presente"), (faltoso, "falta")])
    _lancar(cliente, ana, sessoes[2], [(assiduo, "falta_justificada"), (faltoso, "falta_justificada")])
    _lancar(cliente, ana, sessoes[3], [(assiduo, "presente"), (faltoso, "falta")])

    corpo = cliente.get(
        f"{API}/ciclos/{ciclo_id}/frequencia", params={"limite_faltas": 2}, headers=ana
    ).json()
    por_id = {c["matriculaId"]: c for c in corpo["criancas"]}
    assert por_id[assiduo]["presentes"] == 3 and por_id[assiduo]["percentual"] == 75.0
    assert por_id[assiduo]["emAlerta"] is False
    # Justificada nao conta na sequencia, mas tambem nao a zera.
    assert por_id[faltoso]["faltasConsecutivas"] == 2
    assert por_id[faltoso]["emAlerta"] is True
    assert por_id[faltoso]["percentual"] == 25.0

    recorte = cliente.get(
        f"{API}/ciclos/{ciclo_id}/frequencia",
        params={"de": dias[0].isoformat(), "ate": dias[0].isoformat()},
        headers=ana,
    ).json()
    assert {c["matriculaId"]: c["registradas"] for c in recorte["criancas"]} == {
        assiduo: 1,
        faltoso: 1,
    }
