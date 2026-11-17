"""Contas financeiras, categorias, opcoes e acessos."""

from tests.conftest import cabecalhos, novo_lancamento


# ------------------------------------------------------------------ contas
def test_contas_padrao_sao_idempotentes(cliente, cenario):
    url = "/api/v1/contas-financeiras/padrao"
    de_novo = cliente.post(url, json={"projetoId": cenario["projeto_id"]}, headers=cenario["h"]).json()
    assert [c["nome"] for c in de_novo] == [
        "Conta corrente — Reforco escolar", "Poupança — Reforco escolar", "Caixa — Reforco escolar",
    ]


def test_conta_com_nome_repetido_no_projeto_e_409(cliente, cenario):
    resposta = cliente.post("/api/v1/contas-financeiras", json={"nome": "CAIXA GERAL"}, headers=cenario["h"])
    assert resposta.status_code == 409


def test_listar_contas_por_projeto_com_saldo(cliente, cenario):
    cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"])
    contas = cliente.get(
        "/api/v1/contas-financeiras", params={"projeto": cenario["projeto_id"]}, headers=cenario["h"]
    ).json()
    assert len(contas) == 3
    assert contas[0]["saldo"] == -150.5
    geral = cliente.get("/api/v1/contas-financeiras", params={"projeto": "geral"}, headers=cenario["h"]).json()
    assert [c["nome"] for c in geral] == ["Caixa geral"]


def test_conta_desativada_sai_da_lista_e_nao_recebe_lancamento(cliente, cenario):
    url = f"/api/v1/contas-financeiras/{cenario['conta_id']}"
    assert cliente.patch(url, json={"ativa": False}, headers=cenario["h"]).json()["ativa"] is False
    contas = cliente.get(
        "/api/v1/contas-financeiras", params={"projeto": cenario["projeto_id"]}, headers=cenario["h"]
    ).json()
    assert cenario["conta_id"] not in [c["id"] for c in contas]
    resposta = cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"])
    assert resposta.status_code == 422


# ------------------------------------------------------------------ categorias
def test_categorias_iniciais_sao_as_da_tela(cliente, tesouraria):
    opcoes = cliente.get("/api/v1/opcoes", headers=tesouraria).json()
    assert opcoes["categorias"]["saida"] == ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"]
    assert opcoes["categorias"]["entrada"] == ["Doação PJ", "Doação PF", "Eventos", "Editais e convênios", "Outras entradas"]
    assert opcoes["statusCadastro"] == {"saida": ["Pago", "A pagar"], "entrada": ["Recebido", "A receber"]}
    assert "Transferência" in opcoes["formasPagamento"]


def test_so_administracao_mexe_em_categoria(cliente, tesouraria):
    resposta = cliente.post("/api/v1/categorias", json={"nome": "Alimentação", "tipo": "saida"}, headers=tesouraria)
    assert resposta.status_code == 403


def test_nome_de_categoria_unico_sem_caixa(cliente, administracao):
    resposta = cliente.post("/api/v1/categorias", json={"nome": "logística", "tipo": "saida"}, headers=administracao)
    assert resposta.status_code == 409


def test_remover_categoria_sem_uso_apaga_com_uso_inativa(cliente, cenario, administracao):
    nova = cliente.post("/api/v1/categorias", json={"nome": "Alimentação", "tipo": "saida"}, headers=administracao)
    assert nova.status_code == 201
    removida = cliente.delete(f"/api/v1/categorias/{nova.json()['id']}", headers=administracao).json()
    assert removida["resultado"] == "removida"

    cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"])
    em_uso = next(
        c for c in cliente.get("/api/v1/categorias", headers=administracao).json() if c["nome"] == "Material didático"
    )
    inativada = cliente.delete(f"/api/v1/categorias/{em_uso['id']}", headers=administracao).json()
    assert inativada["resultado"] == "inativada" and inativada["categoria"]["ativa"] is False
    # O lancamento antigo continua mostrando a categoria; um novo, nao pode usa-la.
    assert cliente.get("/api/v1/lancamentos", headers=cenario["h"]).json()["itens"][0]["rubrica"] == "Material didático"
    assert cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"]).status_code == 422


def test_renomear_categoria_reflete_nos_lancamentos(cliente, cenario, administracao):
    cliente.post("/api/v1/lancamentos", json=novo_lancamento(cenario), headers=cenario["h"])
    categoria = next(
        c for c in cliente.get("/api/v1/categorias", headers=administracao).json() if c["nome"] == "Material didático"
    )
    cliente.patch(f"/api/v1/categorias/{categoria['id']}", json={"nome": "Material pedagógico"}, headers=administracao)
    assert cliente.get("/api/v1/lancamentos", headers=cenario["h"]).json()["itens"][0]["rubrica"] == "Material pedagógico"


# ------------------------------------------------------------------ acessos
def test_admin_de_pessoas_concede_o_primeiro_acesso(cliente, usuario_de_teste):
    admin = cabecalhos(usuario_de_teste(papeis=("admin",)))
    marisa = usuario_de_teste(nome="Marisa")
    candidata = cabecalhos(marisa)
    controle = cabecalhos(usuario_de_teste(nome="Controle"))
    lancamentos = "/api/v1/lancamentos"
    acesso = f"/api/v1/acessos/{marisa}"

    assert cliente.get(lancamentos, headers=candidata).status_code == 403
    assert cliente.get(lancamentos, headers=controle).status_code == 403

    resposta = cliente.put(acesso, json={"papeis": ["tesouraria"]}, headers=admin)
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["nome"] == "Marisa"
    assert resposta.json()["papeis"] == ["tesouraria"]

    assert cliente.get(lancamentos, headers=candidata).status_code == 200
    assert cliente.get(lancamentos, headers=controle).status_code == 403
    eu = cliente.get("/api/v1/auth/eu", headers=candidata)
    assert eu.status_code == 200, eu.text
    assert eu.json()["permissoes"]["lancar"] is True

    assert cliente.delete(acesso, headers=admin).status_code == 204
    assert cliente.get(lancamentos, headers=candidata).status_code == 403


def test_ninguem_altera_o_proprio_acesso(cliente, usuario_de_teste):
    admin_id = usuario_de_teste(papeis=("admin",))
    resposta = cliente.delete(f"/api/v1/acessos/{admin_id}", headers=cabecalhos(admin_id))
    assert resposta.status_code == 409


def test_acesso_para_usuario_inexistente_e_422(cliente, administracao):
    resposta = cliente.put("/api/v1/acessos/999999999", json={"papeis": ["diretoria"]}, headers=administracao)
    assert resposta.status_code == 422


def test_acesso_troca_os_papeis_e_mantem_os_de_pessoas(cliente, administracao, usuario_de_teste):
    pessoa = usuario_de_teste(papeis=("educador", "tesouraria"))
    resposta = cliente.put(f"/api/v1/acessos/{pessoa}", json={"papeis": ["diretoria"]}, headers=administracao)
    assert resposta.json()["papeis"] == ["diretoria"]
    eu = cliente.get("/api/v1/auth/eu", headers=cabecalhos(pessoa)).json()
    assert eu["papeis"] == ["diretoria", "educador"]
    assert cliente.delete(f"/api/v1/acessos/{pessoa}", headers=administracao).status_code == 204
    assert cliente.get("/api/v1/auth/eu", headers=cabecalhos(pessoa)).json()["papeis"] == ["educador"]


def test_admin_nao_se_concede_por_aqui(cliente, administracao, usuario_de_teste):
    pessoa = usuario_de_teste()
    resposta = cliente.put(f"/api/v1/acessos/{pessoa}", json={"papeis": ["admin"]}, headers=administracao)
    assert resposta.status_code == 422
