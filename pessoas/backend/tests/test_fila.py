"""Testes da fila de espera (spec 003). Um ou mais por criterio de aceite.
Nomes e contatos inventados (constituicao secao 1)."""

from datetime import date, timedelta

import pytest
from sqlalchemy import text

from tests.test_rotas import _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

API = "/api/v1"


def _auditorias(db, entidade, acao=None, entidade_id=None):
    db.rollback()
    sql = "SELECT acao, detalhes_json FROM public.log_auditoria WHERE entidade = :e"
    params: dict = {"e": entidade}
    if acao:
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
        f"{API}/familias", json={"nomeReferencia": "Familia Ficticia da Fila"}, headers=ana
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


def _candidato(cliente, cabecalhos, **campos):  # noqa: F811
    return cliente.post(
        f"{API}/fila-espera", json={"nome": "Candidata Ficticia", **campos}, headers=cabecalhos
    )


@pytest.fixture
def candidato_id(cliente, ana):  # noqa: F811
    resposta = _candidato(cliente, ana, entrouEm="2026-09-01")
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


# ------------------------------------------------------------------ RBAC
@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_nao_veem_a_fila(cliente, papeis, conta):  # noqa: F811
    cabecalhos = _cabecalhos(cliente, conta)
    assert cliente.get(f"{API}/fila-espera", headers=cabecalhos).status_code == 403
    assert _candidato(cliente, cabecalhos).status_code == 403


def test_nao_existe_rota_de_exclusao(cliente, ana, candidato_id):  # noqa: F811
    assert cliente.delete(f"{API}/fila-espera/{candidato_id}", headers=ana).status_code == 405


# --------------------------------------------------------------- registro
def test_so_o_nome_basta_e_a_entrada_e_hoje(cliente, db, ana):  # noqa: F811
    resposta = _candidato(cliente, ana)
    assert resposta.status_code == 201, resposta.text
    corpo = resposta.json()
    assert corpo["entrouEm"] == date.today().isoformat()
    assert corpo["status"] == "aguardando" and corpo["aprovacaoExterna"] == "nao_depende"
    assert corpo["diasDeEspera"] == 0
    assert len(_auditorias(db, "fila_espera", "criar", corpo["id"])) == 1


def test_entrada_no_futuro_e_recusada(cliente, ana):  # noqa: F811
    amanha = (date.today() + timedelta(days=2)).isoformat()
    resposta = _candidato(cliente, ana, entrouEm=amanha)
    assert resposta.status_code == 422
    assert resposta.json()["erro"]["codigo"] == "data_invalida"


def test_projeto_de_interesse_inexistente_e_recusado(cliente, ana):  # noqa: F811
    resposta = _candidato(cliente, ana, projetoInteresseId=999999)
    assert resposta.status_code == 422


def test_fila_ordenada_por_entrada_com_dias_de_espera(
    cliente, ana, projeto_id  # noqa: F811
):
    _candidato(cliente, ana, nome="Segundo", entrouEm="2026-10-01")
    _candidato(cliente, ana, nome="Primeiro", entrouEm="2026-08-01", projetoInteresseId=projeto_id)
    corpo = cliente.get(
        f"{API}/fila-espera", params={"status": "aguardando"}, headers=ana
    ).json()
    assert [c["nome"] for c in corpo["itens"]] == ["Primeiro", "Segundo"]
    esperado = (date.today() - date(2026, 8, 1)).days
    assert corpo["itens"][0]["diasDeEspera"] == esperado

    por_projeto = cliente.get(
        f"{API}/fila-espera", params={"projeto_id": projeto_id}, headers=ana
    ).json()
    assert [c["nome"] for c in por_projeto["itens"]] == ["Primeiro"]


# ------------------------------------------------------- aprovacao externa
def test_marcar_aguardando_cras_com_data_e_observacao(
    cliente, db, ana, candidato_id  # noqa: F811
):
    resposta = cliente.patch(
        f"{API}/fila-espera/{candidato_id}",
        json={
            "aprovacaoExterna": "aguardando",
            "aprovacaoExternaEm": "2026-10-10",
            "aprovacaoExternaObs": "Encaminhado ao CRAS ficticio",
        },
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["aprovacaoExterna"] == "aguardando"
    (linha,) = _auditorias(db, "fila_espera", "atualizar", candidato_id)
    assert linha.detalhes_json["aprovacao_externa"] == {
        "antes": "nao_depende",
        "depois": "aguardando",
    }


# ------------------------------------------------------ promover e encerrar
def test_promover_cria_a_crianca_com_o_nome_da_fila(
    cliente, db, ana, familia_id, candidato_id  # noqa: F811
):
    resposta = cliente.post(
        f"{API}/fila-espera/{candidato_id}/promover",
        json={"familiaId": familia_id, "dataNascimento": "2017-03-03"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["crianca"]["nome"] == "Candidata Ficticia"
    assert corpo["crianca"]["ativo"] is True
    assert corpo["candidato"]["status"] == "admitido"
    assert corpo["candidato"]["criancaId"] == corpo["crianca"]["id"]
    assert corpo["pendenciaExterna"] is False
    assert len(_auditorias(db, "fila_espera", "promover", candidato_id)) == 1
    assert len(_auditorias(db, "crianca", "criar", corpo["crianca"]["id"])) == 1

    # Quem ja foi admitido nao e promovido de novo.
    de_novo = cliente.post(
        f"{API}/fila-espera/{candidato_id}/promover",
        json={"familiaId": familia_id, "dataNascimento": "2017-03-03"},
        headers=ana,
    )
    assert de_novo.status_code == 409


def test_promover_com_pendencia_avisa_e_respeita_duplicidade(
    cliente, ana, familia_id  # noqa: F811
):
    existente = cliente.post(
        f"{API}/criancas",
        json={"familiaId": familia_id, "nome": "Lia Ficticia", "nascimento": "2016-01-01",
              "responsavel": "Responsavel Ficticio"},
        headers=ana,
    ).json()["id"]
    candidato = _candidato(
        cliente, ana, nome="LIA  fictícia", aprovacaoExterna="aguardando"
    ).json()["id"]

    corpo = {"familiaId": familia_id, "dataNascimento": "2016-01-01"}
    duplicada = cliente.post(
        f"{API}/fila-espera/{candidato}/promover", json=corpo, headers=ana
    )
    assert duplicada.status_code == 409
    assert duplicada.json()["erro"]["detalhes"] == [{"criancaId": existente}]

    confirmada = cliente.post(
        f"{API}/fila-espera/{candidato}/promover",
        json={**corpo, "confirmarDuplicidade": True},
        headers=ana,
    )
    assert confirmada.status_code == 200
    assert confirmada.json()["pendenciaExterna"] is True


def test_admitido_so_muda_a_situacao_externa(
    cliente, ana, familia_id, candidato_id  # noqa: F811
):
    cliente.post(
        f"{API}/fila-espera/{candidato_id}/promover",
        json={"familiaId": familia_id, "dataNascimento": "2017-03-03"},
        headers=ana,
    )
    nome = cliente.patch(
        f"{API}/fila-espera/{candidato_id}", json={"nome": "Outro"}, headers=ana
    )
    assert nome.status_code == 409
    dispensa = cliente.patch(
        f"{API}/fila-espera/{candidato_id}",
        json={"aprovacaoExterna": "dispensada", "aprovacaoExternaObs": "Dispensa da coordenacao"},
        headers=ana,
    )
    assert dispensa.status_code == 200


def test_encerrar_exige_data_e_motivo_e_sai_da_fila_ativa(
    cliente, db, ana, candidato_id  # noqa: F811
):
    sem_motivo = cliente.post(
        f"{API}/fila-espera/{candidato_id}/encerrar",
        json={"encerradoEm": "2026-10-20", "motivo": "  "},
        headers=ana,
    )
    assert sem_motivo.status_code == 422
    antes_da_entrada = cliente.post(
        f"{API}/fila-espera/{candidato_id}/encerrar",
        json={"encerradoEm": "2026-08-01", "motivo": "Desistiu"},
        headers=ana,
    )
    assert antes_da_entrada.status_code == 422

    resposta = cliente.post(
        f"{API}/fila-espera/{candidato_id}/encerrar",
        json={"encerradoEm": "2026-10-20", "motivo": "Familia mudou de cidade"},
        headers=ana,
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["status"] == "encerrado"
    # Dias de espera param no encerramento.
    assert resposta.json()["diasDeEspera"] == (date(2026, 10, 20) - date(2026, 9, 1)).days

    ativos = cliente.get(f"{API}/fila-espera", params={"status": "aguardando"}, headers=ana)
    assert candidato_id not in [c["id"] for c in ativos.json()["itens"]]
    assert cliente.get(f"{API}/fila-espera/{candidato_id}", headers=ana).status_code == 200
    assert len(_auditorias(db, "fila_espera", "encerrar", candidato_id)) == 1

    editar = cliente.patch(
        f"{API}/fila-espera/{candidato_id}", json={"nome": "X"}, headers=ana
    )
    assert editar.status_code == 409


def test_banco_recusa_situacao_incoerente(db):
    from sqlalchemy.exc import IntegrityError

    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO public.fila_espera (nome, entrou_em, status) "
                "VALUES ('X', '2026-01-01', 'encerrado')"
            )
        )
    db.rollback()
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO public.fila_espera (nome, entrou_em, status, admitido_em) "
                "VALUES ('X', '2026-01-01', 'admitido', '2026-01-02')"
            )
        )
    db.rollback()
