"""A autorização por projeto é resolvida a cada requisição."""

from sqlalchemy import text

from tests.conftest import cabecalhos, novo_lancamento


def vincular(engine_dono, usuario_id: int, projeto_id: int) -> None:
    with engine_dono.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) "
                "VALUES (:p, :u, 'coordenador')"
            ),
            {"p": projeto_id, "u": usuario_id},
        )


def criar_projeto_e_contas(cliente, projeto_de_teste, tesouraria, nome):
    projeto_id = projeto_de_teste(nome)
    resposta = cliente.post(
        "/api/v1/contas-financeiras/padrao",
        json={"projetoId": projeto_id},
        headers=tesouraria,
    )
    assert resposta.status_code == 200, resposta.text
    return projeto_id, resposta.json()[0]["id"]


def test_coordenacao_ve_somente_projeto_vinculado_em_listas_totais_e_arquivos(
    cliente, usuario_de_teste, projeto_de_teste, tesouraria, cenario, engine_dono, administracao
):
    from tests.test_itens import criar_categoria_item, novo_item

    projeto_a = cenario["projeto_id"]
    projeto_b, conta_b = criar_projeto_e_contas(
        cliente, projeto_de_teste, tesouraria, "Projeto B confidencial"
    )
    lanc_a = cliente.post(
        "/api/v1/lancamentos", json=novo_lancamento(cenario, descricao="Despesa Projeto A"), headers=tesouraria
    )
    lanc_b = cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(
            cenario,
            projetoId=projeto_b,
            contaFinanceiraId=conta_b,
            descricao="Despesa Projeto B confidencial",
        ),
        headers=tesouraria,
    )
    assert lanc_a.status_code == 201, lanc_a.text
    assert lanc_b.status_code == 201, lanc_b.text
    pdf = b"%PDF-1.4\n%fake\n"
    for resposta in (lanc_a, lanc_b):
        upload = cliente.put(
            f"/api/v1/lancamentos/{resposta.json()['id']}/comprovante",
            files={"arquivo": ("comprovante.pdf", pdf, "application/pdf")},
            headers=tesouraria,
        )
        assert upload.status_code == 200, upload.text

    categoria = criar_categoria_item(cliente, administracao, "Equipamento de teste")
    item_a = cliente.post(
        "/api/v1/itens",
        json=novo_item(cenario, categoria["id"], numeroPatrimonio="A-001"),
        headers=tesouraria,
    )
    item_b = cliente.post(
        "/api/v1/itens",
        json=novo_item(
            cenario,
            categoria["id"],
            projetoId=projeto_b,
            nome="Item Projeto B confidencial",
            numeroPatrimonio="B-001",
        ),
        headers=tesouraria,
    )
    assert item_a.status_code == item_b.status_code == 201
    upload_item_b = cliente.put(
        f"/api/v1/itens/{item_b.json()['id']}/comprovante",
        files={"arquivo": ("comprovante-item.pdf", pdf, "application/pdf")},
        headers=tesouraria,
    )
    assert upload_item_b.status_code == 200, upload_item_b.text

    usuario_id = usuario_de_teste(nome="Coordenação A", papeis=("coordenacao",))
    h = cabecalhos(usuario_id)
    vincular(engine_dono, usuario_id, projeto_a)

    eu = cliente.get("/api/v1/auth/eu", headers=h)
    assert eu.status_code == 200
    assert eu.json()["projetosIds"] == [projeto_a]
    projetos = cliente.get("/api/v1/projetos", headers=h)
    assert [p["id"] for p in projetos.json()] == [projeto_a]
    contas = cliente.get("/api/v1/contas-financeiras", headers=h)
    assert {c["projetoId"] for c in contas.json()} == {projeto_a}
    assert cliente.get(f"/api/v1/contas-financeiras?projeto={projeto_b}", headers=h).status_code == 403
    assert cliente.get("/api/v1/contas-financeiras?projeto=geral", headers=h).status_code == 403

    lista = cliente.get("/api/v1/lancamentos", headers=h)
    assert lista.status_code == 200
    assert lista.json()["total"] == 1
    assert [row["id"] for row in lista.json()["itens"]] == [lanc_a.json()["id"]]
    assert lista.json()["totais"]["saidas"] == 150.5
    assert cliente.get(f"/api/v1/lancamentos?projeto={projeto_b}", headers=h).status_code == 403
    assert cliente.get("/api/v1/lancamentos?projeto=geral", headers=h).status_code == 403
    assert cliente.get(f"/api/v1/lancamentos/{lanc_b.json()['id']}", headers=h).status_code == 403
    assert cliente.get(f"/api/v1/lancamentos/{lanc_a.json()['id']}", headers=h).status_code == 200
    assert cliente.get(
        f"/api/v1/lancamentos/{lanc_a.json()['id']}/comprovante", headers=h
    ).content == pdf
    assert cliente.get(
        f"/api/v1/lancamentos/{lanc_b.json()['id']}/comprovante", headers=h
    ).status_code == 403

    csv = cliente.get("/api/v1/lancamentos/exportar", headers=h)
    assert csv.status_code == 200
    assert "Despesa Projeto A" in csv.text
    assert "Projeto B confidencial" not in csv.text
    prestacao = cliente.get(
        "/api/v1/prestacao-contas?inicio=2026-01-01&fim=2026-12-31", headers=h
    )
    assert prestacao.status_code == 200
    assert prestacao.json()["totalSaidas"] == 150.5
    resumo = cliente.get(
        "/api/v1/painel/resumo?projeto=todos&inicio=2026-07-01&fim=2026-07-31", headers=h
    )
    assert resumo.status_code == 200
    assert resumo.json()["saidas"] == 150.5

    itens = cliente.get("/api/v1/itens", headers=h)
    assert itens.status_code == 200
    assert itens.json()["total"] == 1
    assert itens.json()["itens"][0]["id"] == item_a.json()["id"]
    assert cliente.get(f"/api/v1/itens/{item_b.json()['id']}", headers=h).status_code == 403
    assert cliente.get(
        f"/api/v1/itens/{item_b.json()['id']}/comprovante", headers=h
    ).status_code == 403
    assert cliente.get("/api/v1/itens?projeto=geral", headers=h).status_code == 403
    patrimonio = cliente.get("/api/v1/patrimonio/resumo", headers=h)
    assert patrimonio.status_code == 200
    assert patrimonio.json()["itensAtivos"] == 1


def test_coordenacao_grava_no_projeto_e_vinculo_revogado_vale_no_request_seguinte(
    cliente, usuario_de_teste, engine_dono, cenario, projeto_de_teste, tesouraria
):
    projeto_a = cenario["projeto_id"]
    projeto_b, conta_b = criar_projeto_e_contas(cliente, projeto_de_teste, tesouraria, "Projeto B")
    usuario_id = usuario_de_teste(nome="Coordenação A", papeis=("coordenacao",))
    h = cabecalhos(usuario_id)
    vincular(engine_dono, usuario_id, projeto_a)

    permitido = cliente.post(
        "/api/v1/lancamentos", json=novo_lancamento(cenario, descricao="Registro em A"), headers=h
    )
    conta_alheia = cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(cenario, contaFinanceiraId=conta_b, descricao="Conta de B em A"),
        headers=h,
    )
    negado = cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(
            cenario, projetoId=projeto_b, contaFinanceiraId=cliente.get(
                f"/api/v1/contas-financeiras?projeto={projeto_b}", headers=tesouraria
            ).json()[0]["id"], descricao="Tentativa em B",
        ),
        headers=h,
    )
    assert permitido.status_code == 201, permitido.text
    assert conta_alheia.status_code == 403
    assert negado.status_code == 403

    with engine_dono.begin() as conn:
        conn.execute(
            text("DELETE FROM public.projeto_membro WHERE usuario_id=:u AND projeto_id=:p"),
            {"u": usuario_id, "p": projeto_a},
        )
    assert cliente.get("/api/v1/projetos", headers=h).json() == []
    assert cliente.get(f"/api/v1/lancamentos/{permitido.json()['id']}", headers=h).status_code == 403
    assert cliente.post(
        "/api/v1/lancamentos", json=novo_lancamento(cenario, descricao="Após revogação"), headers=h
    ).status_code == 403
