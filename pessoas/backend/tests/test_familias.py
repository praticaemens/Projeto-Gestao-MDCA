"""Testes da spec 004 integrada a crianca das telas (spec 016): familias,
responsaveis, duplicidade no cadastro de crianca e a ficha completa da
crianca. Um ou mais por criterio de aceite; nomes e contatos inventados
(constituicao secao 1).

O cadastro basico da crianca (listar, criar, editar, desativar) tem os testes
dele em test_telas.py; aqui so o que a spec 004 acrescenta.
"""

import pytest
from sqlalchemy import text

from tests.test_rotas import _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

API = "/api/v1"


def _auditorias(db, entidade, acao=None, entidade_id=None):
    db.rollback()  # enxergar o que a rota commitou em outra sessao
    sql = "SELECT acao, detalhes_json, depois FROM public.log_auditoria WHERE entidade = :e"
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


def _crianca(cliente, cabecalhos, familia=None, **campos):  # noqa: F811
    corpo = {"nome": "Joao Ficticio", "nascimento": "2016-05-10", "responsavel": "Maria Ficticia"}
    if familia is not None:
        corpo["familiaId"] = familia
    return cliente.post(f"{API}/criancas", json={**corpo, **campos}, headers=cabecalhos)


@pytest.fixture
def crianca_id(cliente, ana, familia_id):  # noqa: F811
    resposta = _crianca(cliente, ana, familia_id)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


# ------------------------------------------------------------------ RBAC
@pytest.mark.parametrize("conta", ["carlos", "ana"])
def test_admin_e_coordenacao_cadastram_familia_e_responsavel(cliente, papeis, conta):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, conta)
    familia = cliente.post(f"{API}/familias", json={"nomeReferencia": "Familia Ficticia"}, headers=cabecalhos)
    assert familia.status_code == 201, familia.text
    responsavel = cliente.post(
        f"{API}/familias/{familia.json()['id']}/responsaveis",
        json={"nome": "Pai Ficticio", "parentesco": "pai", "email": "pai@exemplo.example"},
        headers=cabecalhos,
    )
    assert responsavel.status_code == 201, responsavel.text


def test_psicologo_le_familia_do_escopo_mas_nao_escreve(cliente, papeis, familia_id):  # noqa: F811
    """Familia nao tem projeto; a visibilidade vem das criancas dela. Ate
    2026-11-30 `/familias` nao filtrava por escopo, entao um psicologo sem
    projeto nenhum lia endereco de toda familia e telefone de todo
    responsavel — dado que a mesma conta recebe 404 em `/criancas/{id}`."""
    marina = _cabecalhos(cliente, "marina")

    # A lista responde, mas vazia; e o detalhe some.
    lista = cliente.get(f"{API}/familias", headers=marina)
    assert lista.status_code == 200
    assert lista.json()["itens"] == []
    assert cliente.get(f"{API}/familias/{familia_id}", headers=marina).status_code == 404

    assert (
        cliente.post(f"{API}/familias", json={"nomeReferencia": "X"}, headers=marina).status_code == 403
    )


def test_educador_nao_ve_familias(cliente, papeis, familia_id, responsavel_id):  # noqa: F811
    """Pergunta em aberto #1 da spec 004: contato e endereco da familia sao da
    coordenacao."""
    rafael = _cabecalhos(cliente, "rafael")
    for metodo, rota, corpo in (
        ("get", "/familias", None),
        ("get", f"/familias/{familia_id}", None),
        ("post", "/familias", {"nomeReferencia": "X"}),
        ("patch", f"/familias/{familia_id}", {"endereco": "Rua X"}),
        ("post", f"/familias/{familia_id}/responsaveis", {"nome": "X", "parentesco": "tio", "telefone": "51900001111"}),
        ("patch", f"/responsaveis/{responsavel_id}", {"nome": "Y"}),
    ):
        kwargs = {"headers": rafael}
        if corpo is not None:
            kwargs["json"] = corpo
        assert getattr(cliente, metodo)(API + rota, **kwargs).status_code == 403, (metodo, rota)


@pytest.mark.parametrize("rota", ["/familias/{f}", "/responsaveis/{r}"])
def test_nao_existe_rota_de_exclusao(cliente, ana, familia_id, responsavel_id, rota):  # noqa: F811
    url = API + rota.format(f=familia_id, r=responsavel_id)
    assert cliente.delete(url, headers=ana).status_code == 405


# ------------------------------------------------------- familia e responsavel
def test_responsavel_sem_contato_e_recusado(cliente, ana, familia_id):  # noqa: F811
    for corpo in (
        {"nome": "X", "parentesco": "avo"},
        {"nome": "X", "parentesco": "avo", "telefone": "", "email": "  "},
    ):
        resposta = cliente.post(f"{API}/familias/{familia_id}/responsaveis", json=corpo, headers=ana)
        assert resposta.status_code == 422, corpo


def test_editar_nao_pode_tirar_o_ultimo_contato(cliente, ana, responsavel_id):  # noqa: F811
    resposta = cliente.patch(f"{API}/responsaveis/{responsavel_id}", json={"telefone": None}, headers=ana)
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
    um = _crianca(cliente, ana, familia_id, nome="Irmao Um").json()["id"]
    dois = _crianca(cliente, ana, familia_id, nome="Irmao Dois", nascimento="2018-02-03").json()["id"]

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
    sem_motivo = cliente.patch(f"{API}/responsaveis/{responsavel_id}", json={"ativo": False}, headers=ana)
    assert sem_motivo.status_code == 422

    resposta = cliente.patch(
        f"{API}/responsaveis/{responsavel_id}",
        json={"ativo": False, "desativadoEm": "2026-09-30", "motivoDesativacao": "Perdeu a guarda"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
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
    assert linha.detalhes_json == {"endereco": {"antes": "Rua Inventada, 10", "depois": "Rua Outra, 5"}}


def test_busca_de_familia_trata_curinga_como_texto(cliente, ana, familia_id):  # noqa: F811
    assert cliente.get(f"{API}/familias", params={"busca": "souza"}, headers=ana).json()["total"] == 1
    assert cliente.get(f"{API}/familias", params={"busca": "%"}, headers=ana).json()["total"] == 0


# -------------------------------------------- crianca: familia e duplicidade
def test_crianca_ligada_a_familia(cliente, ana, familia_id, crianca_id):  # noqa: F811
    corpo = cliente.get(f"{API}/criancas/{crianca_id}", headers=ana).json()
    assert corpo["familiaId"] == familia_id
    assert corpo["familia"]["nomeReferencia"] == "Familia Ficticia Souza"
    # A lista das telas continua no formato delas, agora com a familia.
    lista = cliente.get(f"{API}/criancas", headers=ana).json()
    assert [c["familiaId"] for c in lista] == [familia_id]


def test_familia_inexistente_no_cadastro_e_422(cliente, ana, crianca_id):  # noqa: F811
    criar = _crianca(cliente, ana, 999999, nome="Outra Ficticia")
    assert criar.status_code == 422
    assert criar.json()["erro"]["codigo"] == "familia_inexistente"
    editar = cliente.patch(f"{API}/criancas/{crianca_id}", json={"familiaId": 999999}, headers=ana)
    assert editar.status_code == 422


@pytest.mark.parametrize("nome", ["Joao Ficticio", "  JOÃO   fictício ", "joão ficticio"])
def test_possivel_duplicidade_avisa_antes_de_salvar(
    cliente, db, ana, familia_id, crianca_id, nome  # noqa: F811
):
    """US-13: acento, caixa e espaco sobrando nao escondem a duplicata."""
    resposta = _crianca(cliente, ana, familia_id, nome=nome)
    assert resposta.status_code == 409
    erro = resposta.json()["erro"]
    assert erro["codigo"] == "possivel_duplicidade"
    assert erro["detalhes"] == [{"criancaId": crianca_id}]
    assert len(_auditorias(db, "crianca", "criar")) == 1  # nada foi gravado


def test_confirmar_duplicidade_grava_e_audita(cliente, db, ana, familia_id, crianca_id):  # noqa: F811
    resposta = _crianca(cliente, ana, familia_id, confirmarDuplicidade=True)
    assert resposta.status_code == 201, resposta.text
    nova = resposta.json()["id"]
    (linha,) = _auditorias(db, "crianca", "criar", nova)
    assert linha.depois["duplicidade_confirmada"] == [crianca_id]


def test_mesmo_nome_com_outra_data_nao_e_duplicata(cliente, ana, familia_id, crianca_id):  # noqa: F811
    assert _crianca(cliente, ana, familia_id, nascimento="2017-05-10").status_code == 201


def test_editar_para_nome_de_outra_crianca_tambem_avisa(
    cliente, ana, familia_id, crianca_id  # noqa: F811
):
    outra = _crianca(cliente, ana, familia_id, nome="Pedro Ficticio").json()["id"]
    aviso = cliente.patch(f"{API}/criancas/{outra}", json={"nome": "João Fictício"}, headers=ana)
    assert aviso.status_code == 409
    assert aviso.json()["erro"]["detalhes"] == [{"criancaId": crianca_id}]
    confirmado = cliente.patch(
        f"{API}/criancas/{outra}",
        json={"nome": "João Fictício", "confirmarDuplicidade": True},
        headers=ana,
    )
    assert confirmado.status_code == 200


def test_editar_a_propria_crianca_nao_e_duplicata_dela_mesma(cliente, ana, crianca_id):  # noqa: F811
    resposta = cliente.patch(f"{API}/criancas/{crianca_id}", json={"nome": "JOÃO FICTÍCIO"}, headers=ana)
    assert resposta.status_code == 200, resposta.text


def test_campo_de_ficha_e_recusado(cliente, ana, familia_id):  # noqa: F811
    """Minimizacao: CPF nao entra sem uso declarado (pergunta em aberto #4)."""
    assert _crianca(cliente, ana, familia_id, cpf="000.000.000-00").status_code == 422


# --------------------------------------------------------- ficha da crianca
def test_ficha_inexistente_e_404(cliente, ana):  # noqa: F811
    resposta = cliente.get(f"{API}/criancas/999999", headers=ana)
    assert resposta.status_code == 404
    assert resposta.json()["erro"]["codigo"] == "crianca_nao_encontrada"


def test_educador_ve_ficha_do_seu_projeto_sem_a_familia(
    cliente, db, papeis, ana, familia_id, responsavel_id, projeto_id  # noqa: F811
):
    """Regra das telas: o educador ve as criancas dos projetos de que e
    membro. Regra da spec 004: sem familia nem responsaveis."""
    db.execute(
        text(
            "INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) "
            "VALUES (:p, :u, 'educador')"
        ),
        {"p": projeto_id, "u": papeis["educador"].id},
    )
    db.commit()
    do_projeto = _crianca(cliente, ana, familia_id, nome="Do Projeto", projetoId=projeto_id).json()["id"]
    fora = _crianca(cliente, ana, familia_id, nome="Fora Do Projeto").json()["id"]

    rafael = _cabecalhos(cliente, "rafael")
    corpo = cliente.get(f"{API}/criancas/{do_projeto}", headers=rafael).json()
    assert corpo["nome"] == "Do Projeto"
    assert corpo["familia"] is None and corpo["responsaveis"] == []
    assert cliente.get(f"{API}/criancas/{fora}", headers=rafael).status_code == 404

    # Coordenacao ve tudo, com a familia.
    assert cliente.get(f"{API}/criancas/{do_projeto}", headers=ana).json()["familia"] is not None
