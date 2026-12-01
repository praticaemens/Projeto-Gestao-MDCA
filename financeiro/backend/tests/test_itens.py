"""Inventario, bens patrimoniais, baixa, comprovante e patrimonio total (E1: US 7-12)."""

from tests.conftest import cabecalhos, novo_lancamento

URL = "/api/v1/itens"


def criar_categoria_item(cliente, administracao, nome="Equipamentos"):
    r = cliente.post("/api/v1/categorias", json={"nome": nome, "tipo": "item"}, headers=administracao)
    assert r.status_code == 201, r.text
    return r.json()


def novo_item(cenario, categoria_id: int, **campos) -> dict:
    corpo = {
        "tipo": "permanente",
        "nome": "Notebook Dell",
        "descricao": "Para oficina de informatica",
        "categoriaId": categoria_id,
        "projetoId": cenario["projeto_id"],
        "quantidade": 2,
        "valorUnitario": 2500.00,
        "dataAquisicao": "2026-01-01",
        "numeroPatrimonio": "PAT-001",
        "localizacao": "Sala 2",
    }
    corpo.update(campos)
    return corpo


# ------------------------------------------------------------------ US 7 & US 8
def test_cria_item_calcula_valor_total_e_lista_com_filtros(cliente, cenario, administracao):
    cat_eq = criar_categoria_item(cliente, administracao, "Equipamentos")
    cat_mat = criar_categoria_item(cliente, administracao, "Material de consumo")

    r1 = cliente.post(URL, json=novo_item(cenario, cat_eq["id"]), headers=cenario["h"])
    assert r1.status_code == 201, r1.text
    item1 = r1.json()
    assert item1["valorTotal"] == 5000.0
    assert item1["categoria"] == "Equipamentos"
    assert item1["status"] == "em_estoque"

    r2 = cliente.post(
        URL,
        json=novo_item(
            cenario,
            cat_mat["id"],
            tipo="consumo",
            nome="Resma A4",
            projetoId=None,
            quantidade=10,
            valorUnitario=25.50,
            numeroPatrimonio=None,
            status="em_uso",
        ),
        headers=cenario["h"],
    )
    assert r2.status_code == 201, r2.text
    assert r2.json()["valorTotal"] == 255.0

    # Filtros combinaveis (US 8)
    por_tipo = cliente.get(URL, params={"tipo": "consumo"}, headers=cenario["h"]).json()
    assert por_tipo["total"] == 1
    assert por_tipo["itens"][0]["nome"] == "Resma A4"
    assert por_tipo["valorTotalFiltrado"] == 255.0

    por_projeto = cliente.get(URL, params={"projeto": "geral"}, headers=cenario["h"]).json()
    assert por_projeto["total"] == 1
    assert por_projeto["itens"][0]["nome"] == "Resma A4"

    por_busca = cliente.get(URL, params={"busca": "PAT-001"}, headers=cenario["h"]).json()
    assert por_busca["total"] == 1
    assert por_busca["itens"][0]["id"] == item1["id"]

    por_status = cliente.get(URL, params={"status": "em_uso"}, headers=cenario["h"]).json()
    assert por_status["total"] == 1


def test_validacoes_de_item_e_rbac(cliente, cenario, administracao, usuario_de_teste):
    cat_item = criar_categoria_item(cliente, administracao, "Mobiliario")
    cat_saida = next(
        c for c in cliente.get("/api/v1/categorias", headers=administracao).json() if c["tipo"] == "saida"
    )

    # Diretoria le, mas nao cria item
    diretoria = cabecalhos(usuario_de_teste(papel_financeiro="diretoria"))
    assert cliente.get(URL, headers=diretoria).status_code == 200
    assert cliente.post(URL, json=novo_item(cenario, cat_item["id"]), headers=diretoria).status_code == 403

    # Categoria de lancamento nao serve para item
    r_cat = cliente.post(URL, json=novo_item(cenario, cat_saida["id"]), headers=cenario["h"])
    assert r_cat.status_code == 422

    # Status baixado exige rota propria
    r_status = cliente.post(URL, json=novo_item(cenario, cat_item["id"], status="baixado"), headers=cenario["h"])
    assert r_status.status_code == 422

    # Valor residual > unitario e recusado
    r_res = cliente.post(
        URL,
        json=novo_item(cenario, cat_item["id"], valorUnitario=100, valorResidual=150),
        headers=cenario["h"],
    )
    assert r_res.status_code == 422

    # Numero de patrimonio duplicado e 409
    assert cliente.post(URL, json=novo_item(cenario, cat_item["id"]), headers=cenario["h"]).status_code == 201
    dup = cliente.post(URL, json=novo_item(cenario, cat_item["id"], nome="Outro"), headers=cenario["h"])
    assert dup.status_code == 409


def test_categoria_de_item_em_uso_inativa_em_vez_de_apagar(cliente, cenario, administracao):
    cat = criar_categoria_item(cliente, administracao, "Audio e video")
    cliente.post(URL, json=novo_item(cenario, cat["id"], numeroPatrimonio=None), headers=cenario["h"])
    res = cliente.delete(f"/api/v1/categorias/{cat['id']}", headers=administracao)
    assert res.status_code == 200
    assert res.json()["resultado"] == "inativada"
    assert res.json()["categoria"]["ativa"] is False


# ------------------------------------------------------------------ US 9 & auditoria
def test_edicao_e_baixa_de_item_com_auditoria(cliente, cenario, administracao):
    cat = criar_categoria_item(cliente, administracao, "Informatica")
    criado = cliente.post(URL, json=novo_item(cenario, cat["id"]), headers=cenario["h"]).json()

    editado = cliente.patch(
        f"{URL}/{criado['id']}",
        json={"status": "em_uso", "localizacao": "Laboratorio"},
        headers=cenario["h"],
    )
    assert editado.status_code == 200
    assert editado.json()["status"] == "em_uso"
    assert editado.json()["localizacao"] == "Laboratorio"

    # Baixa exige motivo nao vazio
    sem_motivo = cliente.post(
        f"{URL}/{criado['id']}/baixa",
        json={"tipoBaixa": "descartado", "motivoBaixa": "   "},
        headers=administracao,
    )
    assert sem_motivo.status_code == 422

    baixado = cliente.post(
        f"{URL}/{criado['id']}/baixa",
        json={"tipoBaixa": "doado", "motivoBaixa": "Repassado a escola parceira", "dataBaixa": "2026-08-15"},
        headers=administracao,
    )
    assert baixado.status_code == 200, baixado.text
    corpo = baixado.json()
    assert corpo["status"] == "baixado"
    assert corpo["tipoBaixa"] == "doado"
    assert corpo["motivoBaixa"] == "Repassado a escola parceira"
    assert corpo["dataBaixa"] == "2026-08-15"
    assert corpo["valorContabilAtual"] == 0.0

    # Baixar novamente ou editar apos baixa e 409
    assert (
        cliente.post(
            f"{URL}/{criado['id']}/baixa",
            json={"tipoBaixa": "perdido", "motivoBaixa": "Outro"},
            headers=administracao,
        ).status_code
        == 409
    )
    assert cliente.patch(f"{URL}/{criado['id']}", json={"localizacao": "Deposito"}, headers=administracao).status_code == 409

    trilha = cliente.get(
        "/api/v1/auditoria", params={"entidade": "item", "entidade_id": criado["id"]}, headers=administracao
    ).json()["itens"]
    assert [r["acao"] for r in trilha] == ["baixar", "editar", "criar"]


# ------------------------------------------------------------------ US 10 (lancamento + comprovante)
def test_vinculo_com_lancamento_e_comprovante_do_item(cliente, cenario, administracao):
    cat = criar_categoria_item(cliente, administracao, "Mobiliario")
    lanc = cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"]).json()

    criado = cliente.post(
        URL,
        json=novo_item(cenario, cat["id"], lancamentoId=lanc["id"], numeroPatrimonio=None),
        headers=cenario["h"],
    )
    assert criado.status_code == 201, criado.text
    item_id = criado.json()["id"]
    assert criado.json()["lancamentoId"] == lanc["id"]

    # Anexar, baixar e remover comprovante do item
    anexo = cliente.put(
        f"{URL}/{item_id}/comprovante",
        files={"arquivo": ("nf-notebook.pdf", b"%PDF-1.4\nnota", "application/pdf")},
        headers=cenario["h"],
    )
    assert anexo.status_code == 200, anexo.text
    assert anexo.json()["comprovante"]["nome"] == "nf-notebook.pdf"
    assert anexo.json()["comprovante"]["url"] == f"/api/v1/itens/{item_id}/comprovante"

    dl = cliente.get(f"{URL}/{item_id}/comprovante", headers=cenario["h"])
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-1.4")

    rem = cliente.delete(f"{URL}/{item_id}/comprovante", headers=cenario["h"])
    assert rem.status_code == 200
    assert rem.json()["comprovante"] is None


# ------------------------------------------------------------------ US 11 & US 12 (patrimonio + depreciacao)
def test_patrimonio_total_e_depreciacao(cliente, cenario, administracao):
    cat = criar_categoria_item(cliente, administracao, "Patrimonio")

    # Saldo financeiro: +1000 - 200 = 800
    cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(cenario, valor=1000, rubrica="Doação PJ", status="Recebido"),
        headers=cenario["h"],
    )
    cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(cenario, valor=-200, rubrica="Material didático", status="Pago"),
        headers=cenario["h"],
    )

    # Item permanente: 1000,00 com 20% a.a. e residual 300,00 em 2026-01-01
    perm = cliente.post(
        URL,
        json=novo_item(
            cenario,
            cat["id"],
            tipo="permanente",
            nome="Projetor",
            quantidade=1,
            valorUnitario=1000.00,
            valorResidual=300.00,
            taxaDepreciacaoAnual=20.00,
            dataAquisicao="2026-01-01",
            numeroPatrimonio="PAT-PROJ-1",
        ),
        headers=cenario["h"],
    ).json()

    # Item de consumo ativo: 2 x 50,00 = 100,00
    cliente.post(
        URL,
        json=novo_item(
            cenario,
            cat["id"],
            tipo="consumo",
            nome="Tinta",
            quantidade=2,
            valorUnitario=50.00,
            dataAquisicao="2026-06-01",
            numeroPatrimonio=None,
        ),
        headers=cenario["h"],
    )

    # Item baixado: nao entra no patrimonio ativo
    baixar_id = cliente.post(
        URL,
        json=novo_item(
            cenario,
            cat["id"],
            tipo="permanente",
            nome="Cadeira quebrada",
            quantidade=1,
            valorUnitario=400.00,
            dataAquisicao="2025-01-01",
            numeroPatrimonio="PAT-CAD-1",
        ),
        headers=cenario["h"],
    ).json()["id"]
    cliente.post(
        f"{URL}/{baixar_id}/baixa",
        json={"tipoBaixa": "quebrado", "motivoBaixa": "Sem conserto"},
        headers=administracao,
    )

    # O patrimônio usa valor de aquisição e ignora o consumo; o detalhe legado
    # do item ainda calcula depreciação para compatibilidade.
    res_1_ano = cliente.get(
        "/api/v1/patrimonio/resumo",
        params={"referencia": "2027-01-01"},
        headers=cenario["h"],
    ).json()
    assert res_1_ano["saldoContas"] == 800.0
    assert res_1_ano["valorItensConsumo"] == 100.0
    assert res_1_ano["valorItensPermanentesAquisicao"] == 1000.0
    assert res_1_ano["valorItensPermanentesContabil"] == 1000.0
    assert res_1_ano["valorInventarioAtivo"] == 1100.0
    assert res_1_ano["patrimonioTotal"] == 1800.0
    assert res_1_ano["itensAtivos"] == 2
    assert res_1_ano["itensBaixados"] == 1

    # Apos 10 anos (2036-01-01): valor contabil respeita o piso residual (300,00)
    item_depreciado = cliente.get(
        f"{URL}/{perm['id']}", params={"referencia": "2036-01-01"}, headers=cenario["h"]
    ).json()
    assert item_depreciado["valorContabilAtual"] == 300.0
