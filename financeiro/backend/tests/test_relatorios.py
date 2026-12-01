"""Painel e prestacao de contas: as contas de `PainelFinanceiro.jsx` e
`PrestacaoContasScreen.jsx`, feitas no servidor."""

from tests.conftest import novo_lancamento


def semear(cliente, cenario):
    for campos in (
        dict(valor=1000, rubrica="Doação PJ", status="Recebido", dataISO="2026-06-10"),
        dict(valor=-200, rubrica="Material didático", status="Pago", dataISO="2026-07-03"),
        dict(valor=-100, rubrica="Logística", status="Pago", dataISO="2026-07-05"),
        dict(valor=500, rubrica="Doação PF", status="Recebido", dataISO="2026-07-08"),
        dict(valor=-300, rubrica="Material didático", status="A pagar", dataISO="2026-07-01", vencimentoISO="2026-07-20"),
        dict(valor=-40, rubrica="Logística", status="Pago", dataISO="2025-07-02"),
    ):
        resposta = cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario, **campos), headers=cenario["h"])
        assert resposta.status_code == 201, resposta.text


def test_resumo_do_mes(cliente, cenario):
    semear(cliente, cenario)
    corpo = cliente.get(
        "/api/v1/painel/resumo", params={"inicio": "2026-07-01", "fim": "2026-07-31"}, headers=cenario["h"]
    ).json()
    # Saldo: concluidos ate o fim (inclui junho e 2025); o "A pagar" nao entra.
    assert corpo["saldo"] == 1000 - 200 - 100 + 500 - 40
    assert corpo["entradas"] == 500
    assert corpo["saidas"] == 300
    assert corpo["vencimentos"]["total"] == 1
    assert corpo["vencimentos"]["aPagar"] == 1
    assert corpo["vencimentos"]["itens"][0]["vencimentoISO"] == "2026-07-20"
    assert corpo["gastosPorCategoria"] == [
        {"nome": "Material didático", "valor": 200.0, "percentual": 67},
        {"nome": "Logística", "valor": 100.0, "percentual": 33},
    ]
    assert corpo["totalGastos"] == 300


def test_resumo_filtra_projeto(cliente, cenario):
    semear(cliente, cenario)
    corpo = cliente.get(
        "/api/v1/painel/resumo",
        params={"projeto": "geral", "inicio": "2026-07-01", "fim": "2026-07-31"},
        headers=cenario["h"],
    ).json()
    assert corpo["saldo"] == 0 and corpo["vencimentos"]["total"] == 0


def test_serie_mensal_e_diaria(cliente, cenario):
    semear(cliente, cenario)
    mensal = cliente.get("/api/v1/painel/serie", params={"ano": 2026}, headers=cenario["h"]).json()
    assert mensal["granularidade"] == "mensal" and len(mensal["pontos"]) == 12
    julho = mensal["pontos"][6]
    assert julho == {"periodo": "2026-07", "entradas": 500.0, "saidas": 300.0}

    diaria = cliente.get("/api/v1/painel/serie", params={"ano": 2026, "mes": 7}, headers=cenario["h"]).json()
    assert len(diaria["pontos"]) == 31
    assert diaria["pontos"][2] == {"periodo": "2026-07-03", "entradas": 0.0, "saidas": 200.0}


def test_anos_disponiveis(cliente, cenario):
    semear(cliente, cenario)
    anos = cliente.get("/api/v1/painel/anos", headers=cenario["h"]).json()
    assert 2026 in anos and 2025 in anos
    assert anos == sorted(anos, reverse=True)


def test_prestacao_de_contas_por_rubrica(cliente, cenario, administracao):
    semear(cliente, cenario)
    corpo = cliente.get("/api/v1/prestacao-contas", headers=administracao).json()
    por_rubrica = {i["rubrica"]: i for i in corpo["itens"]}
    # Todos os status, como a tela soma: inclui o "A pagar".
    assert por_rubrica["Material didático"] == {
        "rubrica": "Material didático", "tipo": "saida", "registros": 2, "total": -500.0,
    }
    assert corpo["totalEntradas"] == 1500
    assert corpo["totalSaidas"] == 640
    assert corpo["resultado"] == 860
    # Saidas antes das entradas, na ordem de cadastro.
    assert [i["tipo"] for i in corpo["itens"]] == sorted((i["tipo"] for i in corpo["itens"]), reverse=True)

    concluidos = cliente.get(
        "/api/v1/prestacao-contas", params={"apenas_concluidos": True}, headers=administracao
    ).json()
    assert {i["rubrica"]: i["total"] for i in concluidos["itens"]}["Material didático"] == -200


def test_prestacao_mensal_separa_situacoes_e_nf(cliente, cenario, tesouraria):
    for campos in (
        dict(valor=1000, rubrica="Doação PJ", status="Recebido", dataISO="2026-07-02"),
        dict(valor=-150, status="Pago", dataISO="2026-07-03"),
        dict(valor=-150, status="Pago", dataISO="2026-07-04"),
        dict(valor=-200, status="A pagar", dataISO="2026-07-05", vencimentoISO="2026-07-20"),
        dict(valor=-50, status="Vencido", dataISO="2026-07-06", vencimentoISO="2026-07-10"),
        dict(valor=-80, status="Aguardando NF", dataISO="2026-07-07"),
        dict(valor=120, rubrica="Doação PJ", status="Recebido", dataISO="2026-08-01"),
    ):
        resposta = cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario, **campos), headers=cenario["h"])
        assert resposta.status_code == 201, resposta.text
    nf = next(
        i for i in cliente.get("/api/v1/lancamentos", headers=cenario["h"]).json()["itens"]
        if i["nfPendente"] and i["status"] == "Pago"
    )
    anexar = cliente.put(
        f"/api/v1/lancamentos/{nf['id']}/comprovante",
        files={"arquivo": ("comprovante.pdf", b"%PDF-1.4\n", "application/pdf")},
        headers=cenario["h"],
    )
    assert anexar.status_code == 200 and anexar.json()["nfPendente"] is False

    params = {"modo": "mensal", "inicio": "2026-07-01", "fim": "2026-07-31"}
    corpo = cliente.get("/api/v1/prestacao-contas", params=params, headers=tesouraria).json()
    assert corpo["totalEntradas"] == 1000
    assert corpo["totalSaidas"] == 550
    assert corpo["resultado"] == 450
    assert corpo["realizados"] == 1300
    assert corpo["previstos"] == 200
    assert corpo["vencidos"] == 50
    assert {p["status"] for p in corpo["pendenciasNF"]} == {"Pago", "A pagar", "Vencido", "Aguardando NF"}
    assert all(p["nfPendente"] for p in corpo["pendenciasNF"])
    assert all(p["dataISO"].startswith("2026-07") for p in corpo["pendenciasNF"])

    agosto = cliente.get(
        "/api/v1/prestacao-contas",
        params={"modo": "mensal", "inicio": "2026-08-01", "fim": "2026-08-31"},
        headers=tesouraria,
    )
    assert agosto.status_code == 200, agosto.text
    assert agosto.json()["totalEntradas"] == 120
    assert agosto.json()["totalSaidas"] == 0
    assert agosto.json()["resultado"] == 120
    assert agosto.json()["pendenciasNF"] == []


def test_prestacao_mensal_exige_periodo_completo_e_legado_permanece(cliente, cenario, administracao):
    sem_periodo = cliente.get("/api/v1/prestacao-contas", params={"modo": "mensal"}, headers=administracao)
    assert sem_periodo.status_code == 422
    parcial = cliente.get(
        "/api/v1/prestacao-contas", params={"modo": "mensal", "inicio": "2026-07-02", "fim": "2026-07-31"}, headers=administracao
    )
    assert parcial.status_code == 422
    legado = cliente.get("/api/v1/prestacao-contas", headers=administracao)
    assert legado.status_code == 200
    assert "pendenciasNF" not in legado.json()


def test_projetos_com_totais(cliente, cenario):
    semear(cliente, cenario)
    projetos = cliente.get("/api/v1/projetos", headers=cenario["h"]).json()
    projeto = next(p for p in projetos if p["id"] == cenario["projeto_id"])
    assert projeto["lancamentos"] == 6
    assert projeto["entradas"] == 1500 and projeto["saidas"] == 640
    assert projeto["saldo"] == 860
    assert projeto["saldoRealizado"] == 1160
    assert cliente.get(f"/api/v1/projetos/{cenario['projeto_id']}", headers=cenario["h"]).json() == projeto
    assert cliente.get("/api/v1/projetos/999999999", headers=cenario["h"]).status_code == 404
