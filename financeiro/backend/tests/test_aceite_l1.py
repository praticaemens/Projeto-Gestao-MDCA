"""Aceite integrado L1: da despesa restaurada ao fechamento mensal."""

from tests.conftest import cabecalhos, novo_lancamento


def test_da_despesa_ao_fechamento_mensal(cliente, cenario, administracao, usuario_de_teste):
    tesouraria_id = usuario_de_teste(nome="Tesouraria do aceite", papeis=("educador",))
    tesouraria = cabecalhos(tesouraria_id)
    assert cliente.get("/api/v1/lancamentos", headers=tesouraria).status_code == 403
    concessao = cliente.put(
        f"/api/v1/acessos/{tesouraria_id}", json={"papeis": ["tesouraria"]}, headers=administracao
    )
    assert concessao.status_code == 200, concessao.text
    eu = cliente.get("/api/v1/auth/eu", headers=tesouraria).json()
    assert eu["permissoes"]["lancar"] is True and "educador" in eu["papeis"]

    categoria = cliente.post(
        "/api/v1/categorias",
        json={"nome": "Material de teste", "tipo": "saida"},
        headers=administracao,
    )
    assert categoria.status_code == 201, categoria.text
    categoria_id = categoria.json()["id"]
    assert "Material de teste" in cliente.get("/api/v1/opcoes", headers=tesouraria).json()["categorias"]["saida"]

    despesa = cliente.post(
        "/api/v1/lancamentos",
        json=novo_lancamento(
            cenario, valor=-120, rubrica="Material de teste", dataISO="2026-07-03",
            descricao="L1 — despesa com comprovante",
        ),
        headers=tesouraria,
    )
    assert despesa.status_code == 201, despesa.text
    lancamento_id = despesa.json()["id"]
    assert despesa.json()["categoriaId"] == categoria_id

    pdf = b"%PDF-1.4\nL1 fake receipt\n"
    comprovante = cliente.put(
        f"/api/v1/lancamentos/{lancamento_id}/comprovante",
        files={"arquivo": ("despesa-l1.pdf", pdf, "application/pdf")},
        headers=tesouraria,
    )
    assert comprovante.status_code == 200, comprovante.text
    editado = cliente.patch(
        f"/api/v1/lancamentos/{lancamento_id}", json={"valor": -150}, headers=tesouraria
    )
    assert editado.status_code == 200 and editado.json()["valor"] == -150

    diretoria = cabecalhos(usuario_de_teste(nome="Diretoria L1", papel_financeiro="diretoria"))
    assert cliente.patch(
        f"/api/v1/lancamentos/{lancamento_id}", json={"valor": -180}, headers=diretoria
    ).status_code == 403

    assert cliente.delete(f"/api/v1/lancamentos/{lancamento_id}", headers=tesouraria).status_code == 204
    assert cliente.get(f"/api/v1/lancamentos/{lancamento_id}", headers=tesouraria).status_code == 404
    restaurado = cliente.post(f"/api/v1/lancamentos/{lancamento_id}/restaurar", headers=tesouraria)
    assert restaurado.status_code == 200 and restaurado.json()["id"] == lancamento_id
    baixado = cliente.get(f"/api/v1/lancamentos/{lancamento_id}/comprovante", headers=tesouraria)
    assert baixado.status_code == 200 and baixado.content == pdf

    for campos in (
        dict(valor=1000, tipo="entrada", rubrica="Doação PF", status="Recebido", dataISO="2026-07-02"),
        dict(valor=-150, rubrica="Material de teste", status="Pago", dataISO="2026-07-04"),
        dict(valor=-200, rubrica="Material de teste", status="A pagar", dataISO="2026-07-05", vencimentoISO="2026-07-20"),
        dict(valor=-50, rubrica="Material de teste", status="Vencido", dataISO="2026-07-06", vencimentoISO="2026-07-10"),
        dict(valor=-80, rubrica="Material de teste", status="Aguardando NF", dataISO="2026-07-07"),
        dict(valor=120, tipo="entrada", rubrica="Doação PF", status="Recebido", dataISO="2026-08-01"),
    ):
        resposta = cliente.post(
            "/api/v1/lancamentos", json=novo_lancamento(cenario, **campos), headers=tesouraria
        )
        assert resposta.status_code == 201, resposta.text

    prestacao = cliente.get(
        "/api/v1/prestacao-contas",
        params={"modo": "mensal", "inicio": "2026-07-01", "fim": "2026-07-31", "projeto": str(cenario["projeto_id"])},
        headers=tesouraria,
    )
    assert prestacao.status_code == 200, prestacao.text
    relatorio = prestacao.json()
    assert (relatorio["totalEntradas"], relatorio["totalSaidas"], relatorio["resultado"]) == (1000, 550, 450)
    assert {item["valor"] for item in relatorio["pendenciasNF"]} == {-150, -200, -50, -80}
    assert all(item["dataISO"].startswith("2026-07") for item in relatorio["pendenciasNF"])
    sem_acesso = cabecalhos(usuario_de_teste(nome="Sem acesso à prestação", papeis=("educador",)))
    negada = cliente.get(
        "/api/v1/prestacao-contas",
        params={"modo": "mensal", "inicio": "2026-07-01", "fim": "2026-07-31"},
        headers=sem_acesso,
    )
    assert negada.status_code == 403

    trilha = cliente.get(
        "/api/v1/auditoria",
        params={"entidade": "lancamento", "entidade_id": lancamento_id},
        headers=administracao,
    )
    assert trilha.status_code == 200, trilha.text
    eventos = {evento["acao"]: evento for evento in trilha.json()["itens"]}
    assert {"criar", "editar", "excluir", "restaurar"} <= eventos.keys()
    assert eventos["excluir"]["antes"]["excluido_em"] is None
    assert eventos["excluir"]["depois"]["excluido_em"] is not None
    assert eventos["restaurar"]["antes"]["excluido_em"] is not None
    assert eventos["restaurar"]["depois"]["excluido_em"] is None
    assert all(
        eventos[acao]["usuarioNome"] == "Tesouraria do aceite"
        and eventos[acao]["entidadeId"] == lancamento_id
        and eventos[acao]["ocorridoEm"]
        for acao in ("criar", "editar", "excluir", "restaurar")
    )
