"""Lancamentos: as validacoes da tela, agora no servidor; edicao auditada;
exclusao com desfazer; filtros; CSV; comprovante."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from tests.conftest import novo_lancamento

URL = "/api/v1/lancamentos"


def criar(cliente, cenario, **campos):
    resposta = cliente.post(URL, json=novo_lancamento(cenario, **campos), headers=cenario["h"])
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def campos_com_erro(resposta) -> set[str]:
    assert resposta.status_code == 422, resposta.text
    return {d["campo"] for d in resposta.json()["erro"]["detalhes"]}


# ------------------------------------------------------------------ criacao
def test_cria_saida_no_formato_da_tela(cliente, cenario):
    corpo = criar(cliente, cenario)
    assert corpo["tipo"] == "saida"
    assert corpo["valor"] == -150.5
    assert corpo["data"] == "03/07"
    assert corpo["dataISO"] == "2026-07-03"
    assert corpo["vencimentoISO"] is None
    assert corpo["rubrica"] == "Material didático"
    assert corpo["projetoId"] == cenario["projeto_id"]
    assert corpo["conta"].startswith("Conta corrente")
    assert corpo["comprovante"] is None


def test_tipo_explicito_aceita_valor_positivo(cliente, cenario):
    corpo = criar(cliente, cenario, tipo="entrada", valor=200, rubrica="Doação PF", status="Recebido")
    assert corpo["tipo"] == "entrada"
    assert corpo["valor"] == 200


def test_descricao_vazia_vira_padrao_da_tela(cliente, cenario):
    assert criar(cliente, cenario, descricao="  ")["descricao"] == "Despesa — Material didático"


def test_lancamento_sem_projeto_e_recusado(cliente, cenario):
    resposta = cliente.post(
        URL,
        json=novo_lancamento(cenario, projetoId=None, contaFinanceiraId=cenario["conta_geral_id"]),
        headers=cenario["h"],
    )
    assert "projetoId" in campos_com_erro(resposta)


@pytest.mark.parametrize(
    ("campos", "campo_com_erro"),
    [
        ({"valor": 0}, "valor"),
        ({"rubrica": "Doação PF"}, "rubrica"),  # categoria de entrada numa saida
        ({"rubrica": "Nao existe"}, "rubrica"),
        ({"status": "Recebido"}, "status"),  # status de entrada numa saida
        ({"status": "A pagar"}, "vencimentoISO"),
        ({"projetoId": 999_999_999}, "projetoId"),
        ({"contaFinanceiraId": 999_999_999}, "contaFinanceiraId"),
    ],
)
def test_regras_da_tela_valem_no_servidor(cliente, cenario, campos, campo_com_erro):
    resposta = cliente.post(URL, json=novo_lancamento(cenario, **campos), headers=cenario["h"])
    assert campo_com_erro in campos_com_erro(resposta)


def test_conta_precisa_ser_do_mesmo_projeto(cliente, cenario):
    resposta = cliente.post(
        URL, json=novo_lancamento(cenario, contaFinanceiraId=cenario["conta_geral_id"]), headers=cenario["h"]
    )
    assert "contaFinanceiraId" in campos_com_erro(resposta)


def test_vocabulario_fechado_e_422(cliente, cenario):
    resposta = cliente.post(URL, json=novo_lancamento(cenario, formaPagamento="Bitcoin"), headers=cenario["h"])
    assert resposta.status_code == 422


def test_pendente_com_vencimento(cliente, cenario):
    corpo = criar(cliente, cenario, status="A pagar", vencimentoISO="2026-08-10")
    assert corpo["vencimentoISO"] == "2026-08-10"


# ------------------------------------------------------------------ edicao
def test_edicao_parcial_preserva_o_resto_e_audita(cliente, cenario, administracao):
    criado = criar(cliente, cenario)
    resposta = cliente.patch(
        f"{URL}/{criado['id']}", json={"valor": -99.9, "status": "Aguardando NF"}, headers=cenario["h"]
    )
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["valor"] == -99.9
    assert corpo["status"] == "Aguardando NF"
    assert corpo["descricao"] == "Kit escolar"

    trilha = cliente.get(
        "/api/v1/auditoria", params={"entidade": "lancamento", "entidade_id": criado["id"]}, headers=administracao
    ).json()["itens"]
    edicao = next(r for r in trilha if r["acao"] == "editar")
    assert edicao["antes"] == {"valor": "150.50", "status": "Pago"}
    assert edicao["depois"] == {"valor": "99.90", "status": "Aguardando NF"}
    assert edicao["usuarioNome"] == "Marisa Tesouraria"


def test_nf_pendente_reflete_ausencia_de_comprovante(cliente, cenario):
    criado = criar(cliente, cenario)
    assert criado["nfPendente"] is True
    resposta = cliente.put(
        f"{URL}/{criado['id']}/comprovante",
        files={"arquivo": ("comprovante.pdf", b"%PDF-1.4\n", "application/pdf")},
        headers=cenario["h"],
    )
    assert resposta.status_code == 200 and resposta.json()["nfPendente"] is False


def test_auditoria_registra_antes_depois_na_exclusao_e_restauracao(cliente, cenario, administracao):
    criado = criar(cliente, cenario)
    assert cliente.patch(f"{URL}/{criado['id']}", json={"valor": -180}, headers=cenario["h"]).status_code == 200
    assert cliente.delete(f"{URL}/{criado['id']}", headers=cenario["h"]).status_code == 204
    assert cliente.post(f"{URL}/{criado['id']}/restaurar", headers=cenario["h"]).status_code == 200
    trilha = cliente.get(
        "/api/v1/auditoria", params={"entidade": "lancamento", "entidade_id": criado["id"]}, headers=administracao
    ).json()["itens"]
    assert {r["acao"] for r in trilha} == {"criar", "editar", "excluir", "restaurar"}
    assert all(
        r["entidade"] == "lancamento"
        and r["entidadeId"] == criado["id"]
        and r["usuarioNome"] == "Marisa Tesouraria"
        and r["ocorridoEm"]
        for r in trilha
    )
    excluir = next(r for r in trilha if r["acao"] == "excluir")
    restaurar = next(r for r in trilha if r["acao"] == "restaurar")
    assert excluir["antes"]["excluido_em"] is None
    assert excluir["depois"]["excluido_em"] is not None
    assert restaurar["antes"]["excluido_em"] is not None
    assert restaurar["depois"]["excluido_em"] is None


@pytest.mark.parametrize("operacao", ["criar", "editar", "excluir", "restaurar"])
def test_falha_ao_gravar_auditoria_reverte_mutacao(cliente, cenario, monkeypatch, engine_dono, operacao):
    from app.services import auditoria
    from sqlalchemy import text

    def falhar(*args, **kwargs):
        raise RuntimeError("falha de auditoria simulada")

    criado = criar(cliente, cenario) if operacao != "criar" else None
    if operacao == "restaurar":
        assert cliente.delete(f"{URL}/{criado['id']}", headers=cenario["h"]).status_code == 204
    monkeypatch.setattr(auditoria, "registrar", falhar)
    with pytest.raises(RuntimeError, match="falha de auditoria"):
        if operacao == "criar":
            cliente.post(URL, json=novo_lancamento(cenario, descricao="Rollback da criação"), headers=cenario["h"])
        elif operacao == "editar":
            cliente.patch(f"{URL}/{criado['id']}", json={"valor": -99}, headers=cenario["h"])
        elif operacao == "excluir":
            cliente.delete(f"{URL}/{criado['id']}", headers=cenario["h"])
        else:
            cliente.post(f"{URL}/{criado['id']}/restaurar", headers=cenario["h"])
    monkeypatch.undo()
    with engine_dono.connect() as conn:
        if operacao == "criar":
            existe = conn.execute(
                text("SELECT EXISTS(SELECT 1 FROM public.lancamento WHERE descricao='Rollback da criação')")
            ).scalar_one()
            assert not existe
        else:
            excluido = conn.execute(
                text("SELECT excluido_em FROM public.lancamento WHERE id=:id"), {"id": criado["id"]}
            ).scalar_one()
            valor = conn.execute(
                text("SELECT valor FROM public.lancamento WHERE id=:id"), {"id": criado["id"]}
            ).scalar_one()
            if operacao == "editar":
                assert valor == 150.5 and excluido is None
            elif operacao == "excluir":
                assert excluido is None
            else:
                assert excluido is not None


def test_trocar_projeto_sem_trocar_conta_e_recusado(cliente, cenario):
    criado = criar(cliente, cenario)
    resposta = cliente.patch(f"{URL}/{criado['id']}", json={"projetoId": None}, headers=cenario["h"])
    assert "projetoId" in campos_com_erro(resposta)


def test_campo_obrigatorio_nao_aceita_null_na_edicao(cliente, cenario):
    criado = criar(cliente, cenario)
    resposta = cliente.patch(f"{URL}/{criado['id']}", json={"rubrica": None}, headers=cenario["h"])
    assert "rubrica" in campos_com_erro(resposta)


# ------------------------------------------------------------------ exclusao
def test_excluir_e_desfazer(cliente, cenario):
    criado = criar(cliente, cenario)
    assert cliente.delete(f"{URL}/{criado['id']}", headers=cenario["h"]).status_code == 204
    assert cliente.get(f"{URL}/{criado['id']}", headers=cenario["h"]).status_code == 404
    assert cliente.get(URL, headers=cenario["h"]).json()["total"] == 0

    restaurado = cliente.post(f"{URL}/{criado['id']}/restaurar", headers=cenario["h"])
    assert restaurado.status_code == 200
    assert cliente.get(URL, headers=cenario["h"]).json()["total"] == 1


# ------------------------------------------------------------------ lista
def test_filtros_e_totalizador(cliente, cenario):
    criar(cliente, cenario, valor=-100, dataISO="2026-07-01")
    contas_projeto = cliente.get(
        "/api/v1/contas-financeiras",
        params={"projeto": cenario["projeto_id"]},
        headers=cenario["h"],
    ).json()
    conta_secundaria = contas_projeto[1]["id"]
    criar(
        cliente, cenario, valor=300, rubrica="Doação PJ", status="Recebido",
        dataISO="2026-07-15", descricao="Doação Aurora", contaFinanceiraId=conta_secundaria,
    )
    criar(cliente, cenario, valor=-50, rubrica="Logística", dataISO="2026-08-02")
    tudo = cliente.get(URL, headers=cenario["h"]).json()
    assert tudo["total"] == 3
    assert [i["dataISO"] for i in tudo["itens"]] == sorted((i["dataISO"] for i in tudo["itens"]), reverse=True)
    assert tudo["totais"] == {"entradas": 300.0, "saidas": 150.0, "saldo": 150.0}

    def total(**params):
        return cliente.get(URL, params=params, headers=cenario["h"]).json()["total"]

    assert total(projeto=str(cenario["projeto_id"])) == 3
    assert total(projeto="geral") == 0
    assert total(tipo="entrada") == 1
    assert total(tipo="todos", status="todos", categoria="todas") == 3
    assert total(categoria="logística") == 1
    assert total(inicio="2026-07-01", fim="2026-07-31") == 2
    assert total(busca="aurora") == 1
    assert total(busca="Reforco") == 3  # nome do projeto, que mora em pessoas
    assert total(busca="%") == 0  # curinga escapado
    assert total(conta=conta_secundaria) == 1

    pagina = cliente.get(URL, params={"tamanho": 2, "pagina": 2}, headers=cenario["h"]).json()
    assert len(pagina["itens"]) == 1 and pagina["total"] == 3


def test_periodo_invertido_e_422(cliente, cenario):
    resposta = cliente.get(URL, params={"inicio": "2026-08-01", "fim": "2026-07-01"}, headers=cenario["h"])
    assert resposta.status_code == 422


def test_exportar_csv_neutraliza_formula(cliente, cenario):
    criar(cliente, cenario, descricao="=HYPERLINK(\"x\")")
    resposta = cliente.get(f"{URL}/exportar", headers=cenario["h"])
    assert resposta.status_code == 200
    assert resposta.headers["content-type"].startswith("text/csv")
    linhas = resposta.text.lstrip("﻿").splitlines()
    assert linhas[0].startswith("Data;Descrição;Projeto")
    assert "'=HYPERLINK" in linhas[1]
    assert linhas[1].endswith("-150,50")


# ------------------------------------------------------------------ comprovante
PDF = b"%PDF-1.4\n%fake\n"


def test_comprovante_envia_baixa_e_remove(cliente, cenario):
    criado = criar(cliente, cenario)
    url = f"{URL}/{criado['id']}/comprovante"
    resposta = cliente.put(url, files={"arquivo": ("../../nota fiscal.pdf", PDF, "image/png")}, headers=cenario["h"])
    assert resposta.status_code == 200, resposta.text
    comprovante = resposta.json()["comprovante"]
    # Tipo pelo conteudo, nao pelo que o cliente declarou; nome sem caminho.
    assert comprovante["tipo"] == "application/pdf"
    assert comprovante["nome"] == "nota fiscal.pdf"

    baixado = cliente.get(url, headers=cenario["h"])
    assert baixado.content == PDF
    assert baixado.headers["x-content-type-options"] == "nosniff"
    assert baixado.headers["content-disposition"].startswith("attachment")

    lista = cliente.get(URL, headers=cenario["h"]).json()["itens"]
    assert lista[0]["comprovante"]["nome"] == "nota fiscal.pdf"

    assert cliente.delete(url, headers=cenario["h"]).json()["comprovante"] is None
    assert cliente.get(url, headers=cenario["h"]).status_code == 404


@pytest.mark.parametrize("conteudo", [b"<html><script>alert(1)</script>", b""])
def test_comprovante_recusa_o_que_nao_e_pdf_jpg_png(cliente, cenario, conteudo):
    criado = criar(cliente, cenario)
    resposta = cliente.put(
        f"{URL}/{criado['id']}/comprovante", files={"arquivo": ("nota.pdf", conteudo, "application/pdf")},
        headers=cenario["h"],
    )
    assert resposta.status_code == 422


# ------------------------------------------------------------------ privilegio no banco
def test_role_da_aplicacao_nao_apaga_lancamento_nem_trilha(cenario, cliente):
    import os

    from sqlalchemy import create_engine
    from sqlalchemy.exc import DBAPIError
    from sqlalchemy.pool import NullPool

    criar(cliente, cenario)
    engine = create_engine(os.environ["DATABASE_URL"], poolclass=NullPool)
    for comando in (
        "DELETE FROM public.lancamento",
        "UPDATE public.log_auditoria SET acao = 'x'",
        "DELETE FROM public.log_auditoria",
        "UPDATE public.projeto SET nome = 'x'",
        "INSERT INTO public.usuario_papel (usuario_id, papel_id) SELECT u.id, p.id FROM public.usuario u, "
        "public.papel p WHERE p.codigo = 'admin' LIMIT 1",
        "SELECT senha_hash FROM public.usuario",
    ):
        with engine.connect() as c, pytest.raises(DBAPIError):
            c.execute(text(comando))
    engine.dispose()


def test_trilha_e_imutavel_ate_para_a_role_dona(engine_dono, cliente, cenario):
    from sqlalchemy.exc import DBAPIError

    criar(cliente, cenario)
    with engine_dono.connect() as c, pytest.raises(DBAPIError):
        c.execute(text("UPDATE public.log_auditoria SET acao = 'x'"))


def test_financeiro_app_nao_le_a_trilha_de_pessoas(engine_dono, cliente, cenario):
    import os

    from sqlalchemy import create_engine
    from sqlalchemy.pool import NullPool

    criar(cliente, cenario)
    with engine_dono.begin() as c:
        c.execute(text(
            "INSERT INTO public.log_auditoria (acao, entidade, entidade_id, modulo) "
            "VALUES ('teste', 'crianca', 1, 'pessoas')"
        ))
    engine = create_engine(os.environ["DATABASE_URL"], poolclass=NullPool)
    with engine.connect() as c:
        modulos = set(c.execute(text("SELECT DISTINCT modulo FROM public.log_auditoria")).scalars())
        with pytest.raises(DBAPIError):
            c.execute(text(
                "INSERT INTO public.log_auditoria (acao, entidade, entidade_id, modulo) "
                "VALUES ('x', 'x', 1, 'pessoas')"
            ))
    engine.dispose()
    assert modulos == {"financeiro"}
    from tests.conftest import apagar_trilha
    with engine_dono.begin() as c:
        apagar_trilha(c, "modulo = 'pessoas' AND entidade = 'crianca'", {})


def test_ciclo_tem_de_ser_do_projeto(cliente, cenario, engine_dono, projeto_de_teste):
    outro = projeto_de_teste("Outro projeto")
    with engine_dono.begin() as c:
        do_projeto, de_outro = (
            c.execute(text(
                "INSERT INTO public.ciclo (projeto_id, ano, data_inicio, data_fim, vagas) "
                "VALUES (:p, 2026, '2026-01-01', '2026-12-31', 10) RETURNING id"
            ), {"p": p}).scalar_one()
            for p in (cenario["projeto_id"], outro)
        )
    assert criar(cliente, cenario, cicloId=do_projeto)["cicloId"] == do_projeto
    resposta = cliente.post(URL, json=novo_lancamento(cenario, cicloId=de_outro), headers=cenario["h"])
    assert "cicloId" in campos_com_erro(resposta)


def test_doador_anonimo_nao_sai_na_lista_nem_no_csv(cliente, cenario):
    """O anonimato vale em todo caminho de leitura, nao so em `/doacoes`.

    Este teste ja existiu afirmando `contato == "Fulano"` na lista: o CSV
    mascarava e a lista nao, entao `GET /lancamentos?fonte=Doações` devolvia
    o nome que `/doacoes` esconde. Quem doou no anonimato recebeu uma
    promessa; ela nao pode cair por um caminho alternativo.
    """
    criar(cliente, cenario, valor=50, rubrica="Doação PF", status="Recebido",
          contato="Fulano", contatoDocumento="12345678900", doadorAnonimo=True)
    corpo = cliente.get(URL, headers=cenario["h"]).json()["itens"][0]
    assert corpo["doadorAnonimo"] is True
    assert corpo["contato"] == ""
    assert corpo["contatoDocumento"] is None
    assert "Fulano" not in cliente.get(f"{URL}/exportar", headers=cenario["h"]).text


def test_tipo_doador_anonimo_sozinho_ja_mascara(cliente, cenario):
    """Registro antigo pode ter `tipoDoador == "anonimo"` sem a flag legada.
    Qualquer uma das duas marcacoes basta para esconder."""
    criado = criar(cliente, cenario, valor=50, rubrica="Doação PF", status="Recebido",
                   contato="Beltrano", tipoDoador="anonimo")
    corpo = next(i for i in cliente.get(URL, headers=cenario["h"]).json()["itens"] if i["id"] == criado["id"])
    assert corpo["contato"] == ""
    assert "Beltrano" not in cliente.get(f"{URL}/exportar", headers=cenario["h"]).text


def test_editar_anonimo_sem_tocar_no_contato_preserva_o_nome(cliente, cenario, engine_dono):
    """Mascarar a lista nao pode virar perda de dado.

    A tela manda so o diff (`mdca-telas/src/api/financeiro.js::salvarLancamento`),
    entao o `contato` mascarado sai igual ao que entrou e nem viaja no PATCH.
    Guardamos o nome: a prestacao de contas e a auditoria precisam dele.
    """
    criado = criar(cliente, cenario, valor=50, rubrica="Doação PF", status="Recebido",
                   contato="Fulano", doadorAnonimo=True)
    resposta = cliente.patch(f"{URL}/{criado['id']}", json={"observacoes": "revisado"}, headers=cenario["h"])
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["contato"] == ""
    with engine_dono.begin() as c:
        guardado = c.execute(
            text("SELECT contato_nome FROM public.lancamento WHERE id = :i"), {"i": criado["id"]}
        ).scalar_one()
    assert guardado == "Fulano"
