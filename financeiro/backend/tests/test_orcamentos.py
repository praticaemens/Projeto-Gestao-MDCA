"""Orçamento anual por categoria, preservação de limites antigos e excesso."""

from decimal import Decimal

from sqlalchemy import text

from tests.conftest import cabecalhos, novo_lancamento


def _categoria_saida(cliente, h):
    return next(c["id"] for c in cliente.get("/api/v1/categorias", headers=h).json()
                if c["nome"] == "Material didático")


def _criar_orcamento(cliente, cenario, categoria_id, limite="1000.00"):
    return cliente.post("/api/v1/orcamentos", headers=cenario["h"], json={
        "projetoId": cenario["projeto_id"], "exercicio": 2026,
        "categoriaId": categoria_id, "valorPrevisto": limite,
    })


def _criar_gasto(cliente, cenario, valor, status="Pago", **extras):
    valor_numero = float(Decimal(str(valor)))
    corpo = novo_lancamento(cenario, valor=-valor_numero, dataISO="2026-06-15", status=status)
    corpo.update(extras)
    return cliente.post("/api/v1/lancamentos", json=corpo, headers=cenario["h"])


def test_orcamento_concilia_1000_900_100_e_ignora_movimentos_inelegiveis(cliente, cenario):
    categoria_id = _categoria_saida(cliente, cenario["h"])
    criado = _criar_orcamento(cliente, cenario, categoria_id)
    assert criado.status_code == 201, criado.text

    assert _criar_gasto(cliente, cenario, 500.00).status_code == 201
    assert _criar_gasto(cliente, cenario, 300.00, status="A pagar", vencimentoISO="2026-06-20").status_code == 201
    assert _criar_gasto(cliente, cenario, 100.00, status="Vencido").status_code == 201
    assert _criar_gasto(cliente, cenario, 200.00, status="Aguardando NF").status_code == 201
    entrada = novo_lancamento(cenario, valor="200.00", tipo="entrada", rubrica="Doação PF",
                              status="Recebido", dataISO="2026-06-15")
    assert cliente.post("/api/v1/lancamentos", json=entrada, headers=cenario["h"]).status_code == 201

    resposta = cliente.get("/api/v1/orcamentos?exercicio=2026", headers=cenario["h"])
    assert resposta.status_code == 200, resposta.text
    linha = next(x for x in resposta.json() if x["projetoId"] == cenario["projeto_id"]
                 and x["categoriaId"] == categoria_id)
    assert linha["limite"] == 1000
    assert linha["consumo"] == 900
    assert linha["saldoDisponivel"] == 100
    assert linha["estado"] == "normal"


def test_orcamento_impede_duplicidade_categoria_entrada_e_limite_negativo(cliente, cenario):
    categoria_saida = _categoria_saida(cliente, cenario["h"])
    assert _criar_orcamento(cliente, cenario, categoria_saida).status_code == 201
    duplicado = _criar_orcamento(cliente, cenario, categoria_saida)
    assert duplicado.status_code == 409
    categoria_entrada = next(c["id"] for c in cliente.get("/api/v1/categorias", headers=cenario["h"]).json()
                             if c["nome"] == "Doação PF")
    corpo = {"projetoId": cenario["projeto_id"], "exercicio": 2026,
             "categoriaId": categoria_entrada, "valorPrevisto": 10}
    assert cliente.post("/api/v1/orcamentos", json=corpo, headers=cenario["h"]).status_code == 422
    corpo["categoriaId"] = categoria_saida
    corpo["valorPrevisto"] = -1
    assert cliente.post("/api/v1/orcamentos", json=corpo, headers=cenario["h"]).status_code == 422


def test_avaliacao_e_confirmacao_de_excesso_no_lancamento(cliente, cenario):
    categoria_id = _categoria_saida(cliente, cenario["h"])
    assert _criar_orcamento(cliente, cenario, categoria_id).status_code == 201
    assert _criar_gasto(cliente, cenario, 900.00).status_code == 201
    avaliacao = cliente.post("/api/v1/orcamentos/avaliar-lancamento", headers=cenario["h"], json={
        "projetoId": cenario["projeto_id"], "categoriaId": categoria_id,
        "exercicio": 2026, "valor": 200,
    })
    assert avaliacao.status_code == 200, avaliacao.text
    assert avaliacao.json() == {
        "excede": True, "limite": 1000, "consumoAtual": 900,
        "consumoProposto": 1100, "saldoDisponivel": 100,
        "excedente": 100, "requerConfirmacao": True,
        "limitesAplicaveis": [{"tipo": "categoria", "limite": 1000,
                               "consumoAtual": 900, "consumoProposto": 1100, "excedente": 100}],
    }
    sem_confirmar = _criar_gasto(cliente, cenario, 200.00)
    assert sem_confirmar.status_code == 409
    assert sem_confirmar.json()["erro"]["codigo"] == "orcamento_excedido"
    confirmado = _criar_gasto(cliente, cenario, 200.00, confirmarExcesso=True)
    assert confirmado.status_code == 201, confirmado.text
    linha = next(x for x in cliente.get("/api/v1/orcamentos?exercicio=2026", headers=cenario["h"]).json()
                 if x["projetoId"] == cenario["projeto_id"] and x["categoriaId"] == categoria_id)
    assert linha["consumo"] == 1100
    assert linha["saldoDisponivel"] == -100
    assert linha["valorExcedente"] == 100
    assert linha["estado"] == "excedido"


def test_validacao_normal_de_rubrica_prevalece_sobre_alerta_orcamentario(cliente, cenario, administracao):
    categoria_id = _categoria_saida(cliente, cenario["h"])
    assert _criar_orcamento(cliente, cenario, categoria_id, limite="0.00").status_code == 201
    categoria = cliente.patch(
        f"/api/v1/categorias/{categoria_id}", json={"ativa": False}, headers=administracao
    )
    assert categoria.status_code == 200

    resposta = _criar_gasto(cliente, cenario, 100, rubrica="Material didático")
    assert resposta.status_code == 422
    assert any(item["campo"] == "rubrica" for item in resposta.json()["erro"]["detalhes"])


def test_linha_legada_sem_categoria_permanece_total_do_projeto(cliente, cenario, engine_dono):
    with engine_dono.begin() as conn:
        conn.execute(text(
            "INSERT INTO public.orcamento (projeto_id, exercicio, valor_previsto, criado_por) "
            "VALUES (:p, 2026, 2500, NULL)"
        ), {"p": cenario["projeto_id"]})
    resposta = cliente.get("/api/v1/orcamentos?projeto=" + str(cenario["projeto_id"])
                           + "&exercicio=2026", headers=cenario["h"])
    assert resposta.status_code == 200, resposta.text
    legado = next(x for x in resposta.json() if x["legado"])
    assert legado["categoriaId"] is None
    assert legado["limite"] == 2500
    assert legado["estado"] == "legado"


def test_migration_adiciona_categoria_sem_apagar_orcamento_legado(engine_dono, projeto_de_teste):
    """Executa o upgrade sobre uma linha criada com o formato anterior.

    Downgrade/upgrade e a inserção ficam na mesma transação de teste, então
    a versão real do banco continua inalterada ao final.
    """
    import importlib

    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    migration = importlib.import_module("migrations.versions.0007_orcamento_categoria")
    projeto_id = projeto_de_teste("Projeto com orçamento legado")
    with engine_dono.connect() as conn:
        transacao = conn.begin()
        try:
            with Operations.context(MigrationContext.configure(conn)):
                migration.downgrade()
                legado_id = conn.execute(text(
                    "INSERT INTO public.orcamento (projeto_id, exercicio, valor_previsto, criado_por) "
                    "VALUES (:p, 2024, 3000, NULL) RETURNING id"
                ), {"p": projeto_id}).scalar_one()
                migration.upgrade()
                categoria = conn.execute(text(
                    "SELECT categoria_id FROM public.orcamento WHERE id = :id"
                ), {"id": legado_id}).scalar_one()
                assert categoria is None
        finally:
            transacao.rollback()


def test_sem_orcamento_e_sem_movimento_sao_estados_distintos(cliente, cenario):
    categoria_id = _categoria_saida(cliente, cenario["h"])
    sem_limite = cliente.get("/api/v1/orcamentos?projeto=" + str(cenario["projeto_id"])
                             + "&exercicio=2026", headers=cenario["h"])
    linha = next(x for x in sem_limite.json() if x["categoriaId"] == categoria_id)
    assert linha["estado"] == "sem_orcamento" and linha["saldoDisponivel"] is None
    _criar_orcamento(cliente, cenario, categoria_id)
    sem_movimento = cliente.get("/api/v1/orcamentos?projeto=" + str(cenario["projeto_id"])
                               + "&exercicio=2026", headers=cenario["h"])
    linha = next(x for x in sem_movimento.json() if x["categoriaId"] == categoria_id)
    assert linha["estado"] == "sem_movimento" and linha["consumo"] == 0


def test_orcamento_respeita_vinculo_e_nao_revela_outro_projeto(cliente, cenario, projeto_de_teste,
                                                               usuario_de_teste, engine_dono):
    projeto_a = cenario["projeto_id"]
    projeto_b = projeto_de_teste("Projeto B sem vínculo")
    coordenador_id = usuario_de_teste(papeis=("coordenacao",))
    with engine_dono.begin() as conn:
        conn.execute(text(
            "INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) "
            "VALUES (:p, :u, 'coordenador')"
        ), {"p": projeto_a, "u": coordenador_id})
    categoria_id = _categoria_saida(cliente, cenario["h"])
    for project_id in (projeto_a, projeto_b):
        criado = cliente.post("/api/v1/orcamentos", headers=cenario["h"], json={
            "projetoId": project_id, "exercicio": 2026,
            "categoriaId": categoria_id, "valorPrevisto": 1000,
        })
        assert criado.status_code == 201, criado.text
    h_coord = cabecalhos(coordenador_id)
    todos = cliente.get("/api/v1/orcamentos?exercicio=2026", headers=h_coord)
    assert todos.status_code == 200, todos.text
    assert {x["projetoId"] for x in todos.json()} == {projeto_a}
    fora = cliente.get(f"/api/v1/orcamentos?projeto={projeto_b}&exercicio=2026", headers=h_coord)
    assert fora.status_code == 403
    escrita = cliente.post("/api/v1/orcamentos", headers=h_coord, json={
        "projetoId": projeto_b, "exercicio": 2026,
        "categoriaId": categoria_id, "valorPrevisto": 100,
    })
    assert escrita.status_code == 403

