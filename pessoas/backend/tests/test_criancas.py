"""Testes das rotas de familias, responsaveis e criancas (spec 004).

Cada criterio de aceite da spec tem pelo menos um teste aqui (os de banco
estao em test_criancas_no_banco.py). O que a PADROES secao 7 torna
obrigatorio: toda regra de RBAC negada, toda escrita gerando auditoria, e
nenhuma rota de exclusao.

Nomes, datas e contatos sao inventados (constituicao secao 1).
"""

from datetime import date, timedelta

import pytest
from sqlalchemy import text

from tests.test_rotas import _cabecalhos, cliente, papeis  # noqa: F401

API = "/api/v1"
ESCRITORES = ["carlos", "ana"]  # admin, coordenacao


def _auditorias(db, entidade, acao=None, entidade_id=None):
    db.rollback()  # enxergar o que a rota commitou em outra sessao
    sql = "SELECT acao, detalhes_json FROM pessoas.log_auditoria WHERE entidade = :e"
    params: dict = {"e": entidade}
    if acao is not None:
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
def familia_id(cliente, ana):  # noqa: F811
    resposta = cliente.post(
        f"{API}/familias",
        json={"nomeReferencia": "Familia Ficticia Souza", "endereco": "Rua Inventada, 10"},
        headers=ana,
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


@pytest.fixture
def responsavel_id(cliente, ana, familia_id):  # noqa: F811
    resposta = cliente.post(
        f"{API}/familias/{familia_id}/responsaveis",
        json={"nome": "Maria Ficticia", "parentesco": "mae", "telefone": "(51) 90000-1111"},
        headers=ana,
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


def _nova_crianca(cliente, cabecalhos, familia_id, **campos):  # noqa: F811
    corpo = {
        "familiaId": familia_id,
        "nome": "Joao Ficticio",
        "dataNascimento": "2016-05-10",
        **campos,
    }
    return cliente.post(f"{API}/criancas", json=corpo, headers=cabecalhos)


@pytest.fixture
def crianca_id(cliente, ana, familia_id):  # noqa: F811
    resposta = _nova_crianca(cliente, ana, familia_id)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


# ------------------------------------------------------------------ RBAC
@pytest.mark.parametrize("conta", ESCRITORES)
def test_admin_e_coordenacao_cadastram_tudo(cliente, db, papeis, conta):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, conta)
    familia = cliente.post(
        f"{API}/familias", json={"nomeReferencia": "Familia Ficticia"}, headers=cabecalhos
    )
    assert familia.status_code == 201, familia.text
    familia_id = familia.json()["id"]

    responsavel = cliente.post(
        f"{API}/familias/{familia_id}/responsaveis",
        json={"nome": "Pai Ficticio", "parentesco": "pai", "email": "pai@exemplo.example"},
        headers=cabecalhos,
    )
    assert responsavel.status_code == 201, responsavel.text

    crianca = _nova_crianca(cliente, cabecalhos, familia_id)
    assert crianca.status_code == 201, crianca.text
    corpo = crianca.json()
    # US-13: nasce ativa, e a consulta traz a familia e os responsaveis.
    assert corpo["ativo"] is True
    assert corpo["familia"]["id"] == familia_id
    assert [r["nome"] for r in corpo["responsaveis"]] == ["Pai Ficticio"]


def test_psicologo_le_mas_nao_escreve(cliente, papeis, familia_id, crianca_id):  # noqa: F811
    marina = _cabecalhos(cliente, "marina")
    for rota in (
        "/familias",
        f"/familias/{familia_id}",
        "/criancas",
        f"/criancas/{crianca_id}",
    ):
        assert cliente.get(API + rota, headers=marina).status_code == 200, rota

    assert (
        cliente.post(f"{API}/familias", json={"nomeReferencia": "X"}, headers=marina).status_code
        == 403
    )
    assert (
        cliente.patch(
            f"{API}/criancas/{crianca_id}", json={"nome": "Outro"}, headers=marina
        ).status_code
        == 403
    )


def test_educador_recebe_403_em_todas_as_rotas(
    cliente, papeis, familia_id, responsavel_id, crianca_id  # noqa: F811
):
    """Pergunta em aberto #1: sem o vinculo educador <-> ciclo, ler seria ler
    TODAS as criancas. Ate la, nada."""
    rafael = _cabecalhos(cliente, "rafael")
    chamadas = [
        ("get", "/familias", None),
        ("post", "/familias", {"nomeReferencia": "X"}),
        ("get", f"/familias/{familia_id}", None),
        ("patch", f"/familias/{familia_id}", {"endereco": "Rua X"}),
        ("post", f"/familias/{familia_id}/responsaveis",
         {"nome": "X", "parentesco": "tio", "telefone": "51900001111"}),
        ("patch", f"/responsaveis/{responsavel_id}", {"nome": "Y"}),
        ("get", "/criancas", None),
        ("post", "/criancas",
         {"familiaId": familia_id, "nome": "X", "dataNascimento": "2015-01-01"}),
        ("get", f"/criancas/{crianca_id}", None),
        ("patch", f"/criancas/{crianca_id}", {"nome": "Y"}),
    ]
    for metodo, rota, corpo in chamadas:
        kwargs = {"headers": rafael}
        if corpo is not None:
            kwargs["json"] = corpo
        resposta = getattr(cliente, metodo)(API + rota, **kwargs)
        assert resposta.status_code == 403, (metodo, rota)
        assert resposta.json()["erro"]["codigo"] == "sem_permissao"


def test_sem_token_e_401(cliente, papeis):  # noqa: F811
    assert cliente.get(f"{API}/criancas").status_code == 401


@pytest.mark.parametrize(
    "rota", ["/familias/{f}", "/responsaveis/{r}", "/criancas/{c}"]
)
def test_nao_existe_rota_de_exclusao(
    cliente, ana, familia_id, responsavel_id, crianca_id, rota  # noqa: F811
):
    url = API + rota.format(f=familia_id, r=responsavel_id, c=crianca_id)
    assert cliente.delete(url, headers=ana).status_code == 405


# ------------------------------------------------------- familia e responsavel
def test_responsavel_sem_contato_e_recusado(cliente, ana, familia_id):  # noqa: F811
    for corpo in (
        {"nome": "X", "parentesco": "avo"},
        {"nome": "X", "parentesco": "avo", "telefone": "", "email": "  "},
    ):
        resposta = cliente.post(
            f"{API}/familias/{familia_id}/responsaveis", json=corpo, headers=ana
        )
        assert resposta.status_code == 422, corpo


def test_editar_nao_pode_tirar_o_ultimo_contato(cliente, ana, responsavel_id):  # noqa: F811
    resposta = cliente.patch(
        f"{API}/responsaveis/{responsavel_id}", json={"telefone": None}, headers=ana
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "contato_obrigatorio"


def test_email_do_responsavel_e_normalizado_e_validado(cliente, ana, familia_id):  # noqa: F811
    ok = cliente.post(
        f"{API}/familias/{familia_id}/responsaveis",
        json={"nome": "X", "parentesco": "tia", "email": " Tia.Ficticia@Exemplo.EXAMPLE "},
        headers=ana,
    )
    assert ok.status_code == 201, ok.text
    assert ok.json()["email"] == "tia.ficticia@exemplo.example"

    ruim = cliente.post(
        f"{API}/familias/{familia_id}/responsaveis",
        json={"nome": "X", "parentesco": "tia", "email": "sem-arroba"},
        headers=ana,
    )
    assert ruim.status_code == 422
    assert ruim.json()["erro"]["codigo"] == "email_invalido"


def test_telefone_invalido_e_recusado(cliente, ana, familia_id):  # noqa: F811
    resposta = cliente.post(
        f"{API}/familias/{familia_id}/responsaveis",
        json={"nome": "X", "parentesco": "tia", "telefone": "ligar depois"},
        headers=ana,
    )
    assert resposta.status_code == 422


def test_responsavel_em_familia_inexistente_e_404(cliente, ana):  # noqa: F811
    resposta = cliente.post(
        f"{API}/familias/999999/responsaveis",
        json={"nome": "X", "parentesco": "tia", "telefone": "51900001111"},
        headers=ana,
    )
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "familia_nao_encontrada"


def test_irmaos_compartilham_responsaveis_e_endereco(
    cliente, ana, familia_id, responsavel_id  # noqa: F811
):
    """US-12: o contato e o endereco estao NA FAMILIA. Mudar uma vez muda
    para todos os filhos."""
    um = _nova_crianca(cliente, ana, familia_id, nome="Irmao Um").json()["id"]
    dois = _nova_crianca(
        cliente, ana, familia_id, nome="Irmao Dois", dataNascimento="2018-02-03"
    ).json()["id"]

    assert cliente.patch(
        f"{API}/responsaveis/{responsavel_id}", json={"telefone": "(51) 98888-7777"}, headers=ana
    ).status_code == 200
    assert cliente.patch(
        f"{API}/familias/{familia_id}", json={"endereco": "Rua Nova Ficticia, 20"}, headers=ana
    ).status_code == 200

    for crianca in (um, dois):
        corpo = cliente.get(f"{API}/criancas/{crianca}", headers=ana).json()
        assert corpo["responsaveis"][0]["telefone"] == "(51) 98888-7777"
        assert corpo["familia"]["endereco"] == "Rua Nova Ficticia, 20"

    familia = cliente.get(f"{API}/familias/{familia_id}", headers=ana).json()
    assert {c["id"] for c in familia["criancas"]} == {um, dois}


def test_desativar_responsavel_tira_da_lista_de_ativos(
    cliente, db, ana, familia_id, responsavel_id, crianca_id  # noqa: F811
):
    sem_motivo = cliente.patch(
        f"{API}/responsaveis/{responsavel_id}", json={"ativo": False}, headers=ana
    )
    assert sem_motivo.status_code == 422

    resposta = cliente.patch(
        f"{API}/responsaveis/{responsavel_id}",
        json={"ativo": False, "desativadoEm": "2026-09-30", "motivoDesativacao": "Perdeu a guarda"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["ativo"] is False

    # A crianca mostra so os ativos; a familia mostra todos (para reativar).
    assert cliente.get(f"{API}/criancas/{crianca_id}", headers=ana).json()["responsaveis"] == []
    familia = cliente.get(f"{API}/familias/{familia_id}", headers=ana).json()
    assert [r["ativo"] for r in familia["responsaveis"]] == [False]
    assert len(_auditorias(db, "responsavel", "desativar", responsavel_id)) == 1


def test_editar_familia_audita_so_o_que_mudou(cliente, db, ana, familia_id):  # noqa: F811
    resposta = cliente.patch(
        f"{API}/familias/{familia_id}",
        json={"nomeReferencia": "Familia Ficticia Souza", "endereco": "Rua Outra, 5"},
        headers=ana,
    )
    assert resposta.status_code == 200
    (linha,) = _auditorias(db, "familia", "atualizar", familia_id)
    assert linha.detalhes_json == {
        "endereco": {"antes": "Rua Inventada, 10", "depois": "Rua Outra, 5"}
    }


def test_busca_de_familia_trata_curinga_como_texto(cliente, ana, familia_id):  # noqa: F811
    achou = cliente.get(f"{API}/familias", params={"busca": "souza"}, headers=ana).json()
    assert achou["total"] == 1
    curinga = cliente.get(f"{API}/familias", params={"busca": "%"}, headers=ana).json()
    assert curinga["total"] == 0


# -------------------------------------------------------------- duplicidade
@pytest.mark.parametrize("nome", ["Joao Ficticio", "  JOÃO   fictício ", "joão ficticio"])
def test_possivel_duplicidade_avisa_antes_de_salvar(
    cliente, db, ana, familia_id, crianca_id, nome  # noqa: F811
):
    """Acento, caixa e espaco sobrando nao escondem a duplicata."""
    resposta = _nova_crianca(cliente, ana, familia_id, nome=nome)
    assert resposta.status_code == 409
    erro = resposta.json()["erro"]
    assert erro["codigo"] == "possivel_duplicidade"
    assert erro["detalhes"] == [{"criancaId": crianca_id}]
    assert len(_auditorias(db, "crianca", "criar")) == 1  # nada foi gravado


def test_confirmar_duplicidade_grava_e_audita(
    cliente, db, ana, familia_id, crianca_id  # noqa: F811
):
    resposta = _nova_crianca(cliente, ana, familia_id, confirmarDuplicidade=True)
    assert resposta.status_code == 201, resposta.text
    nova = resposta.json()["id"]
    (linha,) = _auditorias(db, "crianca", "criar", nova)
    assert linha.detalhes_json["duplicidade_confirmada"] == [crianca_id]


def test_mesmo_nome_com_outra_data_nao_e_duplicata(
    cliente, ana, familia_id, crianca_id  # noqa: F811
):
    resposta = _nova_crianca(cliente, ana, familia_id, dataNascimento="2017-05-10")
    assert resposta.status_code == 201


def test_editar_para_nome_de_outra_crianca_tambem_avisa(
    cliente, ana, familia_id, crianca_id  # noqa: F811
):
    outra = _nova_crianca(cliente, ana, familia_id, nome="Pedro Ficticio").json()["id"]
    aviso = cliente.patch(
        f"{API}/criancas/{outra}", json={"nome": "João Fictício"}, headers=ana
    )
    assert aviso.status_code == 409
    assert aviso.json()["erro"]["detalhes"] == [{"criancaId": crianca_id}]

    confirmado = cliente.patch(
        f"{API}/criancas/{outra}",
        json={"nome": "João Fictício", "confirmarDuplicidade": True},
        headers=ana,
    )
    assert confirmado.status_code == 200


def test_editar_a_propria_crianca_nao_e_duplicata_dela_mesma(
    cliente, ana, crianca_id  # noqa: F811
):
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"nome": "JOÃO FICTÍCIO"}, headers=ana
    )
    assert resposta.status_code == 200, resposta.text


# --------------------------------------------------- desativar e reativar
def test_desativar_exige_data_e_motivo(cliente, ana, crianca_id):  # noqa: F811
    for corpo in (
        {"ativo": False},
        {"ativo": False, "desativadoEm": "2026-10-01"},
        {"ativo": False, "motivoDesativacao": "Mudou de bairro"},
        {"ativo": False, "desativadoEm": "2026-10-01", "motivoDesativacao": "   "},
    ):
        resposta = cliente.patch(f"{API}/criancas/{crianca_id}", json=corpo, headers=ana)
        assert resposta.status_code == 422, corpo
        assert resposta.json()["erro"]["codigo"] == "situacao_invalida"


def test_data_e_motivo_sem_desativar_e_erro(cliente, ana, crianca_id):  # noqa: F811
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"desativadoEm": "2026-10-01"}, headers=ana
    )
    assert resposta.status_code == 422


def test_data_de_desativacao_no_futuro_e_recusada(cliente, ana, crianca_id):  # noqa: F811
    amanha = (date.today() + timedelta(days=2)).isoformat()
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}",
        json={"ativo": False, "desativadoEm": amanha, "motivoDesativacao": "Mudou"},
        headers=ana,
    )
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "data_invalida"


def test_nascimento_no_futuro_e_recusado(cliente, ana, familia_id):  # noqa: F811
    amanha = (date.today() + timedelta(days=2)).isoformat()
    resposta = _nova_crianca(cliente, ana, familia_id, dataNascimento=amanha)
    assert resposta.status_code == 422


def test_desativar_e_reativar_mantem_o_historico(
    cliente, db, ana, crianca_id  # noqa: F811
):
    """US-15 de ponta a ponta: some da listagem de ativos, volta, e a
    auditoria guarda a saida — data e motivo inclusive."""
    desativa = cliente.patch(
        f"{API}/criancas/{crianca_id}",
        json={"ativo": False, "desativadoEm": "2026-08-15", "motivoDesativacao": "Parou de frequentar"},
        headers=ana,
    )
    assert desativa.status_code == 200, desativa.text
    assert desativa.json()["desativadoEm"] == "2026-08-15"

    ativos = cliente.get(f"{API}/criancas", params={"ativo": "true"}, headers=ana).json()
    assert crianca_id not in [c["id"] for c in ativos["itens"]]
    inativos = cliente.get(f"{API}/criancas", params={"ativo": "false"}, headers=ana).json()
    assert [c["id"] for c in inativos["itens"]] == [crianca_id]

    reativa = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"ativo": True}, headers=ana
    )
    assert reativa.status_code == 200
    corpo = reativa.json()
    assert corpo["ativo"] is True
    assert corpo["desativadoEm"] is None and corpo["motivoDesativacao"] is None

    ativos = cliente.get(f"{API}/criancas", params={"ativo": "true"}, headers=ana).json()
    assert crianca_id in [c["id"] for c in ativos["itens"]]

    acoes = [a for a, _ in _auditorias(db, "crianca", entidade_id=crianca_id)]
    assert acoes == ["criar", "desativar", "reativar"]
    (_, detalhes) = _auditorias(db, "crianca", "reativar", crianca_id)[0]
    assert detalhes["motivo_desativacao"] == {"antes": "Parou de frequentar", "depois": None}


def test_corrigir_motivo_de_quem_ja_esta_inativo(cliente, db, ana, crianca_id):  # noqa: F811
    cliente.patch(
        f"{API}/criancas/{crianca_id}",
        json={"ativo": False, "desativadoEm": "2026-08-15", "motivoDesativacao": "Mudou"},
        headers=ana,
    )
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}",
        json={"motivoDesativacao": "Mudou de cidade"},
        headers=ana,
    )
    assert resposta.status_code == 200
    assert resposta.json()["ativo"] is False
    assert len(_auditorias(db, "crianca", "atualizar", crianca_id)) == 1


# ----------------------------------------------------------------- criancas
def test_trocar_de_familia_e_auditado(cliente, db, ana, familia_id, crianca_id):  # noqa: F811
    outra = cliente.post(
        f"{API}/familias", json={"nomeReferencia": "Familia Ficticia Lima"}, headers=ana
    ).json()["id"]
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"familiaId": outra}, headers=ana
    )
    assert resposta.status_code == 200
    assert resposta.json()["familia"]["id"] == outra
    (linha,) = _auditorias(db, "crianca", "atualizar", crianca_id)
    assert linha.detalhes_json == {"familia_id": {"antes": familia_id, "depois": outra}}


def test_familia_inexistente_no_corpo_e_422(cliente, ana, crianca_id):  # noqa: F811
    criar = _nova_crianca(cliente, ana, 999999)
    assert criar.status_code == 422
    assert criar.json()["erro"]["codigo"] == "familia_inexistente"
    editar = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"familiaId": 999999}, headers=ana
    )
    assert editar.status_code == 422


def test_crianca_inexistente_e_404(cliente, ana):  # noqa: F811
    assert cliente.get(f"{API}/criancas/999999", headers=ana).status_code == 404
    resposta = cliente.patch(f"{API}/criancas/999999", json={"nome": "X"}, headers=ana)
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "crianca_nao_encontrada"


def test_patch_sem_mudanca_nao_gera_auditoria(cliente, db, ana, crianca_id):  # noqa: F811
    resposta = cliente.patch(
        f"{API}/criancas/{crianca_id}", json={"nome": "Joao Ficticio"}, headers=ana
    )
    assert resposta.status_code == 200
    assert _auditorias(db, "crianca", "atualizar", crianca_id) == []


def test_campo_desconhecido_e_campo_de_ficha_sao_recusados(
    cliente, ana, familia_id  # noqa: F811
):
    """Minimizacao: CPF nao entra sem uso declarado (pergunta em aberto #4)."""
    resposta = _nova_crianca(cliente, ana, familia_id, cpf="000.000.000-00")
    assert resposta.status_code == 422


def test_lista_de_criancas_filtra_e_pagina(cliente, ana, familia_id):  # noqa: F811
    for i in range(3):
        _nova_crianca(cliente, ana, familia_id, nome=f"Crianca Ficticia {i}")
    outra = cliente.post(
        f"{API}/familias", json={"nomeReferencia": "Outra Familia"}, headers=ana
    ).json()["id"]
    _nova_crianca(cliente, ana, outra, nome="Fora Da Familia")

    pagina = cliente.get(
        f"{API}/criancas",
        params={"familia_id": familia_id, "tamanho": 2},
        headers=ana,
    ).json()
    assert pagina["total"] == 3 and len(pagina["itens"]) == 2
    busca = cliente.get(f"{API}/criancas", params={"busca": "fora"}, headers=ana).json()
    assert [c["nome"] for c in busca["itens"]] == ["Fora Da Familia"]


def test_toda_escrita_gera_auditoria(
    cliente, db, ana, familia_id, responsavel_id, crianca_id  # noqa: F811
):
    assert len(_auditorias(db, "familia", "criar", familia_id)) == 1
    assert len(_auditorias(db, "responsavel", "criar", responsavel_id)) == 1
    (linha,) = _auditorias(db, "crianca", "criar", crianca_id)
    assert linha.detalhes_json == {
        "familia_id": familia_id,
        "nome": "Joao Ficticio",
        "data_nascimento": "2016-05-10",
    }
