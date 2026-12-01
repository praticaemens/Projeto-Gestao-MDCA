"""Baixa administrativa e preservação da observação no item e na auditoria."""

from sqlalchemy import text

from tests.conftest import cabecalhos
from tests.test_itens import criar_categoria_item, novo_item


URL = "/api/v1/itens"


def _item(cliente, cenario, administracao):
    categoria = criar_categoria_item(cliente, administracao, "Baixa controlada")
    resposta = cliente.post(URL, json=novo_item(cenario, categoria["id"]), headers=cenario["h"])
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def test_baixa_so_admin_e_registra_observacao_no_historico(
    cliente, cenario, administracao, tesouraria, usuario_de_teste, engine_dono
):
    item = _item(cliente, cenario, administracao)
    coordenador_id = usuario_de_teste(nome="Coordenacao", papeis=("coordenacao",))
    with engine_dono.begin() as conexao:
        conexao.execute(
            text(
                "INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) "
                "VALUES (:projeto, :usuario, 'coordenador')"
            ),
            {"projeto": cenario["projeto_id"], "usuario": coordenador_id},
        )
    coordenador = cabecalhos(coordenador_id)
    corpo = {"tipoBaixa": "doado", "motivoBaixa": "Destinado a outra unidade"}

    assert cliente.post(f"{URL}/{item['id']}/baixa", json=corpo, headers=tesouraria).status_code == 403
    assert cliente.post(f"{URL}/{item['id']}/baixa", json=corpo, headers=coordenador).status_code == 403
    assert cliente.post(
        f"{URL}/{item['id']}/baixa",
        json={"tipoBaixa": "doado", "motivoBaixa": "   "},
        headers=administracao,
    ).status_code == 422

    baixado = cliente.post(
        f"{URL}/{item['id']}/baixa",
        json={**corpo, "observacaoBaixa": "Entregue com recibo assinado"},
        headers=administracao,
    )
    assert baixado.status_code == 200, baixado.text
    assert baixado.json()["motivoBaixa"] == corpo["motivoBaixa"]
    assert baixado.json()["observacaoBaixa"] == "Entregue com recibo assinado"

    assert cliente.post(
        f"{URL}/{item['id']}/baixa", json=corpo, headers=administracao
    ).status_code == 409
    assert cliente.patch(
        f"{URL}/{item['id']}", json={"nome": "Alterado"}, headers=administracao
    ).status_code == 409
    recarregado = cliente.get(f"{URL}/{item['id']}", headers=administracao)
    assert recarregado.status_code == 200
    assert recarregado.json()["observacaoBaixa"] == "Entregue com recibo assinado"

    trilha = cliente.get(
        "/api/v1/auditoria",
        params={"entidade": "item", "entidade_id": item["id"]},
        headers=administracao,
    ).json()["itens"]
    baixa = next(linha for linha in trilha if linha["acao"] == "baixar")
    assert baixa["depois"]["observacao_baixa"] == "Entregue com recibo assinado"
    assert baixa["depois"]["motivo_baixa"] == corpo["motivoBaixa"]


def test_baixa_admin_aceita_observacao_nula(cliente, cenario, administracao):
    item = _item(cliente, cenario, administracao)
    resposta = cliente.post(
        f"{URL}/{item['id']}/baixa",
        json={"tipoBaixa": "perdido", "motivoBaixa": "Não localizado", "observacaoBaixa": None},
        headers=administracao,
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["observacaoBaixa"] is None
