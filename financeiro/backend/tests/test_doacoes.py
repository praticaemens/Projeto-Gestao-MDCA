"""Filtros de doações, total da seleção e proteção de identificação."""

from sqlalchemy import text

from tests.conftest import cabecalhos, novo_lancamento

URL = "/api/v1/doacoes"


def criar_doacao(cliente, cenario, *, valor, data="2026-04-10", tipo_doador=None, doador_anonimo=False, nome="Doador de teste", documento="12345678900", pagamento="PIX"):
    corpo = novo_lancamento(
        cenario,
        tipo="entrada",
        valor=valor,
        dataISO=data,
        rubrica="Doação PF",
        status="Recebido",
        descricao="Doação recebida",
        contato=nome,
        contatoDocumento=documento,
        doadorAnonimo=doador_anonimo,
        formaPagamento=pagamento,
    )
    if tipo_doador is not None:
        corpo["tipoDoador"] = tipo_doador
    resposta = cliente.post("/api/v1/lancamentos", json=corpo, headers=cenario["h"])
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def test_filtros_combinados_paginacao_e_total_da_selecao(cliente, cenario):
    criar_doacao(cliente, cenario, valor=100, tipo_doador="pessoa", nome="Pessoa A")
    criar_doacao(cliente, cenario, valor=250, tipo_doador="instituicao", nome="Instituto B", pagamento="Boleto")
    criar_doacao(cliente, cenario, valor=400, tipo_doador="instituicao", nome="Instituto C", data="2026-04-20", pagamento="PIX")
    criar_doacao(cliente, cenario, valor=75, tipo_doador="anonimo", nome="Nao deve aparecer")

    params = {"inicio": "2026-04-01", "fim": "2026-04-30", "doador": "instituicao", "valor_minimo": 200, "valor_maximo": 400, "pagamento": "PIX", "pagina": 1, "tamanho": 1}
    resposta = cliente.get(URL, params=params, headers=cenario["h"])
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["total"] == 1
    assert corpo["itens"][0]["nomeDoador"] == "Instituto C"
    assert corpo["totais"] == {"valorTotal": 400.0, "quantidade": 1}

    pagina = cliente.get(URL, params={"pagina": 2, "tamanho": 1}, headers=cenario["h"]).json()
    assert pagina["total"] == 4
    assert pagina["totais"]["quantidade"] == 4
    assert pagina["totais"]["valorTotal"] == 825.0


def test_registro_legado_sem_tipo_nao_infere_identidade(cliente, cenario):
    criada = criar_doacao(cliente, cenario, valor=60, nome="Legado sem classificação")
    consulta = cliente.get(URL, headers=cenario["h"]).json()
    legado = next(row for row in consulta["itens"] if row["id"] == criada["id"])
    assert legado["tipoDoador"] == "nao_informado"
    assert legado["nomeDoador"] == "Legado sem classificação"


def test_flag_legada_de_anonimato_mantem_tipo_anonimo(cliente, cenario):
    criada = criar_doacao(cliente, cenario, valor=60, doador_anonimo=True, nome="Nome privado")
    consulta = cliente.get(URL, headers=cenario["h"]).json()
    anonimizada = next(row for row in consulta["itens"] if row["id"] == criada["id"])
    assert anonimizada["tipoDoador"] == "anonimo"
    assert anonimizada["nomeDoador"] is None
    assert anonimizada["documentoDoador"] is None


def test_diretoria_nao_recebe_nomes_csv_e_anonimato_permanece(cliente, cenario, usuario_de_teste):
    criar_doacao(cliente, cenario, valor=80, tipo_doador="pessoa", nome="Nome reservado", documento="11122233344")
    criar_doacao(cliente, cenario, valor=90, tipo_doador="anonimo", nome="Anonimo reservado", documento="99988877766")
    diretoria = cabecalhos(usuario_de_teste(nome="Diretoria", papel_financeiro="diretoria"))
    consulta = cliente.get(URL, headers=diretoria).json()
    assert {row["nomeDoador"] for row in consulta["itens"]} == {None}
    assert {row["documentoDoador"] for row in consulta["itens"]} == {None}
    csv = cliente.get(f"{URL}/exportar", headers=diretoria)
    assert csv.status_code == 200
    assert "Nome reservado" not in csv.text
    assert "11122233344" not in csv.text
    assert "Anonimo reservado" not in csv.text
    assert "99988877766" not in csv.text


def test_tesouraria_e_admin_identificam_doador_autorizado_mas_nao_anonimo(cliente, cenario, administracao):
    criar_doacao(cliente, cenario, valor=80, tipo_doador="pessoa", nome="Doadora visivel", documento="11122233344")
    criar_doacao(cliente, cenario, valor=90, tipo_doador="anonimo", nome="Anonimo invisivel", documento="99988877766")
    consulta = cliente.get(URL, headers=cenario["h"]).json()
    identificada = next(row for row in consulta["itens"] if row["tipoDoador"] == "pessoa")
    anonima = next(row for row in consulta["itens"] if row["tipoDoador"] == "anonimo")
    assert identificada["nomeDoador"] == "Doadora visivel"
    assert identificada["documentoDoador"] == "11122233344"
    assert anonima["nomeDoador"] is None
    assert anonima["documentoDoador"] is None
    csv = cliente.get(f"{URL}/exportar", headers=cenario["h"])
    assert "Doadora visivel" in csv.text
    assert "11122233344" in csv.text
    assert "Anonimo invisivel" not in csv.text
    assert "99988877766" not in csv.text
    consulta_admin = cliente.get(URL, headers=administracao).json()
    identificada_admin = next(row for row in consulta_admin["itens"] if row["tipoDoador"] == "pessoa")
    assert identificada_admin["nomeDoador"] == "Doadora visivel"
    csv_admin = cliente.get(f"{URL}/exportar", headers=administracao)
    assert "Doadora visivel" in csv_admin.text
    assert "Anonimo invisivel" not in csv_admin.text


def test_coordenacao_nao_consulta_doacao_de_projeto_fora_do_vinculo(cliente, cenario, projeto_de_teste, usuario_de_teste, engine_dono):
    projeto_b = projeto_de_teste("Projeto B")
    usuario_id = usuario_de_teste(nome="Coordenacao", papeis=("coordenacao",))
    with engine_dono.begin() as conexao:
        conexao.execute(
            text("INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) VALUES (:p, :u, 'coordenador')"),
            {"p": cenario["projeto_id"], "u": usuario_id},
        )
    cab = cabecalhos(usuario_id)
    assert cliente.get(URL, params={"projeto": projeto_b}, headers=cab).status_code == 403
    assert cliente.get(URL, headers=cab).status_code == 200
