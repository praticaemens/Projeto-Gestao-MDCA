"""Painel, prestação de contas e composição patrimonial feitas no servidor."""

from io import BytesIO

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


def test_composicao_patrimonial_corta_por_aquisicao_baixa_e_movimentos(cliente, cenario, administracao):
    from tests.test_itens import criar_categoria_item, novo_item

    # Saldo até 10/07: R$ 1.000 recebido antes menos R$ 400 pagos no dia.
    for campos in (
        dict(valor=1000, rubrica="Doação PJ", status="Recebido", dataISO="2026-07-09"),
        dict(valor=-400, rubrica="Material didático", status="Pago", dataISO="2026-07-10"),
        dict(valor=900, rubrica="Doação PF", status="Recebido", dataISO="2026-07-12"),
    ):
        resposta = cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario, **campos), headers=cenario["h"])
        assert resposta.status_code == 201, resposta.text

    categoria = criar_categoria_item(cliente, administracao, "Bens de teste")
    def criar_bem(nome, valor, aquisicao):
        retorno = cliente.post(
            "/api/v1/itens",
            json=novo_item(cenario, categoria["id"], nome=nome, quantidade=1, valorUnitario=valor,
                           dataAquisicao=aquisicao, numeroPatrimonio=None),
            headers=cenario["h"],
        )
        assert retorno.status_code == 201, retorno.text
        return retorno.json()["id"]

    criar_bem("Bem de R$ 600", 600, "2026-07-09")
    baixa_futura_id = criar_bem("Bem de R$ 400", 400, "2026-07-01")
    criar_bem("Aquisição posterior", 250, "2026-07-11")
    baixa = cliente.post(
        f"/api/v1/itens/{baixa_futura_id}/baixa",
        json={"tipoBaixa": "descartado", "motivoBaixa": "Fim da vida útil", "dataBaixa": "2026-07-11"},
        headers=administracao,
    )
    assert baixa.status_code == 200, baixa.text

    antes = cliente.get("/api/v1/patrimonio/relatorio", params={"referencia": "2026-07-10"}, headers=cenario["h"])
    assert antes.status_code == 200, antes.text
    corpo_antes = antes.json()
    assert float(corpo_antes["saldoContas"]) == 600
    assert float(corpo_antes["valorItensPermanentesAquisicao"]) == 1000
    assert float(corpo_antes["patrimonioTotal"]) == 1600
    assert {i["nome"] for i in corpo_antes["itens"]} == {"Bem de R$ 600", "Bem de R$ 400"}

    no_dia = cliente.get("/api/v1/patrimonio/relatorio", params={"referencia": "2026-07-11"}, headers=cenario["h"]).json()
    assert float(no_dia["saldoContas"]) == 600
    assert float(no_dia["valorItensPermanentesAquisicao"]) == 850
    assert float(no_dia["patrimonioTotal"]) == 1450
    assert [i["nome"] for i in no_dia["itens"]] == ["Aquisição posterior", "Bem de R$ 600"]

    depois = cliente.get("/api/v1/patrimonio/relatorio", params={"referencia": "2026-07-12"}, headers=cenario["h"]).json()
    assert float(depois["saldoContas"]) == 1500
    assert float(depois["valorItensPermanentesAquisicao"]) == 850
    assert float(depois["patrimonioTotal"]) == 2350


def test_exportacoes_patrimoniais_abrem_e_conciliam_com_consulta(cliente, cenario, administracao):
    from tests.test_itens import criar_categoria_item, novo_item

    categoria = criar_categoria_item(cliente, administracao, "Imobilizado")
    item = cliente.post(
        "/api/v1/itens",
        json=novo_item(cenario, categoria["id"], nome="Mesa do relatório", quantidade=2, valorUnitario=300,
                       dataAquisicao="2026-06-01", numeroPatrimonio=None),
        headers=cenario["h"],
    )
    assert item.status_code == 201, item.text
    parametros = {"referencia": "2026-06-30"}
    consulta = cliente.get("/api/v1/patrimonio/relatorio", params=parametros, headers=cenario["h"])
    assert consulta.status_code == 200, consulta.text
    esperado = float(consulta.json()["patrimonioTotal"])

    pdf = cliente.get("/api/v1/patrimonio/exportacao", params={**parametros, "formato": "pdf"}, headers=cenario["h"])
    assert pdf.status_code == 200, pdf.text
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert pdf.content.startswith(b"%PDF-")
    assert pdf.content.rstrip().endswith(b"%%EOF")

    xlsx = cliente.get("/api/v1/patrimonio/exportacao", params={**parametros, "formato": "xlsx"}, headers=cenario["h"])
    assert xlsx.status_code == 200, xlsx.text
    assert "spreadsheetml" in xlsx.headers["content-type"]
    from openpyxl import load_workbook
    arquivo = load_workbook(BytesIO(xlsx.content), data_only=True)
    planilha = arquivo["Patrimônio"]
    valores = [c.value for linha in planilha.iter_rows() for c in linha]
    assert "Mesa do relatório" in valores
    assert esperado in valores


def test_patrimonio_detalhe_e_exportacao_negam_projeto_fora_do_vinculo(
    cliente, cenario, usuario_de_teste, engine_dono, projeto_de_teste
):
    from sqlalchemy import text
    from tests.conftest import cabecalhos

    projeto_a = cenario["projeto_id"]
    projeto_b = projeto_de_teste("Projeto patrimonial fora do vínculo")
    coordenador_id = usuario_de_teste(nome="Coordenação patrimonial", papeis=("coordenacao",))
    with engine_dono.begin() as conn:
        conn.execute(
            text("INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) VALUES (:p, :u, 'coordenador')"),
            {"p": projeto_a, "u": coordenador_id},
        )
    headers = cabecalhos(coordenador_id)
    detalhe = cliente.get("/api/v1/patrimonio/relatorio", params={"projeto": projeto_b}, headers=headers)
    assert detalhe.status_code == 403
    arquivo = cliente.get(
        "/api/v1/patrimonio/exportacao", params={"projeto": projeto_b, "formato": "pdf"}, headers=headers
    )
    assert arquivo.status_code == 403
