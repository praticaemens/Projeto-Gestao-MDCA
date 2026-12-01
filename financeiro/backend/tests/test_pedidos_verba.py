"""Pedido de verba (docs/PEDIDOS_DE_VERBA.md): quem trabalha no projeto pede,
o perfil financeiro aprova (vira lancamento `A pagar`) ou rejeita."""

from datetime import date, timedelta

import pytest
from sqlalchemy import text

from app.auth import permissoes
from tests.conftest import cabecalhos

URL = "/api/v1/pedidos-verba"


@pytest.fixture
def membro(engine_dono):
    """Poe a pessoa na equipe do projeto (`projeto_membro`, de pessoas)."""

    def vincular(usuario_id: int, projeto_id: int, papel: str = "educador") -> None:
        with engine_dono.begin() as c:
            c.execute(
                text("INSERT INTO public.projeto_membro (projeto_id, usuario_id, papel) VALUES (:p, :u, :papel)"),
                {"p": projeto_id, "u": usuario_id, "papel": papel},
            )

    return vincular


@pytest.fixture
def equipe(cenario, usuario_de_teste, membro):
    """Educadora do projeto do cenario, um educador de fora e a diretoria."""
    educadora = usuario_de_teste(nome="Juliana Educadora", papeis=("educador",))
    membro(educadora, cenario["projeto_id"])
    de_fora = usuario_de_teste(nome="Rafael de Fora", papeis=("educador",))
    diretoria = usuario_de_teste(nome="Beatriz Diretoria", papel_financeiro="diretoria")
    return {
        **cenario,
        "educadora_id": educadora,
        "educadora": cabecalhos(educadora),
        "de_fora": cabecalhos(de_fora),
        "diretoria": cabecalhos(diretoria),
    }


def _categoria_saida(cliente, h) -> int:
    categorias = cliente.get("/api/v1/categorias", headers=h).json()
    return next(c["id"] for c in categorias if c["tipo"] == "saida" and c["ativa"])


def _pedir(cliente, equipe, **campos):
    corpo = {
        "projetoId": equipe["projeto_id"],
        "categoriaId": _categoria_saida(cliente, equipe["h"]),
        "descricao": "Lanche da oficina de sabado",
        "justificativa": "20 criancas, 2 educadores",
        "valor": 180.5,
        "necessarioAte": (date.today() + timedelta(days=10)).isoformat(),
        "fornecedor": "Padaria do Bairro",
    }
    corpo.update(campos)
    return cliente.post(URL, json=corpo, headers=equipe["educadora"])


def _aprovar(cliente, equipe, pedido_id, h=None, **campos):
    corpo = {"contaFinanceiraId": equipe["conta_id"], "formaPagamento": "PIX"}
    corpo.update(campos)
    return cliente.post(f"{URL}/{pedido_id}/aprovar", json=corpo, headers=h or equipe["h"])


# ----------------------------------------------------------------- permissoes
@pytest.mark.parametrize(
    ("papeis", "pedir", "aprovar"),
    [
        ([], False, False),
        (["educador"], True, False),
        (["psicologo"], True, False),
        (["coordenacao"], True, False),
        (["tesouraria"], False, True),
        (["diretoria"], False, True),
        (["admin"], True, True),
    ],
)
def test_quem_pede_e_quem_aprova(papeis, pedir, aprovar):
    p = permissoes.calcular(papeis)
    assert (p["pedir_verba"], p["aprovar_verba"]) == (pedir, aprovar)


def test_auth_eu_traz_permissoes_e_projetos_do_membro(cliente, equipe):
    eu = cliente.get("/api/v1/auth/eu", headers=equipe["educadora"]).json()
    assert eu["permissoes"]["pedirVerba"] is True and eu["permissoes"]["aprovarVerba"] is False
    assert eu["projetosMembroIds"] == [equipe["projeto_id"]]
    # Pedir nao abre o portal financeiro.
    assert eu["permissoes"]["ver"] is False


# ------------------------------------------------------------------- pedir
def test_educadora_pede_para_o_proprio_projeto(cliente, equipe):
    r = _pedir(cliente, equipe)
    assert r.status_code == 201, r.text
    pedido = r.json()
    assert pedido["status"] == "pendente"
    assert pedido["valor"] == 180.5
    assert pedido["solicitante"] == "Juliana Educadora"
    assert pedido["projeto"] == "Reforco escolar"
    assert pedido["lancamentoId"] is None and pedido["situacaoPagamento"] is None


def test_nao_pede_para_projeto_de_que_nao_e_membro(cliente, equipe):
    r = cliente.post(
        URL,
        json={"projetoId": equipe["projeto_id"], "categoriaId": _categoria_saida(cliente, equipe["h"]),
              "descricao": "x", "valor": 10},
        headers=equipe["de_fora"],
    )
    assert r.status_code == 403
    assert r.json()["erro"]["codigo"] == "projeto_sem_acesso"


def test_tesouraria_nao_pede(cliente, equipe):
    r = cliente.post(URL, json={"projetoId": equipe["projeto_id"], "categoriaId": 1, "descricao": "x", "valor": 1},
                     headers=equipe["h"])
    assert r.status_code == 403


@pytest.mark.parametrize(
    ("campos", "campo_com_erro"),
    [
        ({"necessarioAte": "2000-01-01"}, "necessarioAte"),
        ({"categoriaId": 999999}, "categoriaId"),
        ({"cicloId": 999999}, "cicloId"),
    ],
)
def test_pedido_invalido_e_422(cliente, equipe, campos, campo_com_erro):
    r = _pedir(cliente, equipe, **campos)
    assert r.status_code == 422, r.text
    assert campo_com_erro in {d["campo"] for d in r.json()["erro"]["detalhes"]}


@pytest.mark.parametrize("valor", [0, -5])
def test_valor_tem_de_ser_positivo(cliente, equipe, valor):
    assert _pedir(cliente, equipe, valor=valor).status_code == 422


def test_campo_desconhecido_e_422(cliente, equipe):
    assert _pedir(cliente, equipe, status="aprovado").status_code == 422


def test_categoria_de_entrada_nao_serve(cliente, equipe):
    categorias = cliente.get("/api/v1/categorias", headers=equipe["h"]).json()
    entrada = next(c["id"] for c in categorias if c["tipo"] == "entrada")
    assert _pedir(cliente, equipe, categoriaId=entrada).status_code == 422


# ------------------------------------------------------------------- ver
def test_quem_pede_ve_so_os_dos_seus_projetos(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    assert cliente.get(URL, headers=equipe["educadora"]).json()["total"] == 1
    assert cliente.get(URL, headers=equipe["de_fora"]).json()["total"] == 0
    # Fora do recorte e 404, nao 403.
    assert cliente.get(f"{URL}/{pedido['id']}", headers=equipe["de_fora"]).status_code == 404


def test_financeiro_ve_todos_com_contagem_por_status(cliente, equipe):
    _pedir(cliente, equipe)
    segundo = _pedir(cliente, equipe, descricao="Transporte").json()
    cliente.post(f"{URL}/{segundo['id']}/rejeitar", json={"motivo": "Sem verba"}, headers=equipe["diretoria"])
    corpo = cliente.get(URL, headers=equipe["diretoria"]).json()
    assert corpo["total"] == 2
    assert corpo["porStatus"] == {"pendente": 1, "aprovado": 0, "rejeitado": 1, "cancelado": 0}
    # Pendente primeiro: e a fila de trabalho de quem aprova.
    assert corpo["itens"][0]["status"] == "pendente"
    so_pendentes = cliente.get(URL, params={"status": "pendente"}, headers=equipe["diretoria"]).json()
    assert so_pendentes["total"] == 1
    assert so_pendentes["porStatus"]["rejeitado"] == 1


def test_sem_papel_nenhum_e_403(cliente, usuario_de_teste):
    h = cabecalhos(usuario_de_teste())
    assert cliente.get(URL, headers=h).status_code == 403


def test_sair_da_equipe_tira_o_acesso_na_hora(cliente, equipe, engine_dono):
    _pedir(cliente, equipe)
    with engine_dono.begin() as c:
        c.execute(text("DELETE FROM public.projeto_membro WHERE usuario_id = :u"), {"u": equipe["educadora_id"]})
    assert cliente.get(URL, headers=equipe["educadora"]).json()["total"] == 0


# ------------------------------------------------------------------ aprovar
def test_aprovar_cria_lancamento_a_pagar(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    r = _aprovar(cliente, equipe, pedido["id"])
    assert r.status_code == 200, r.text
    aprovado = r.json()
    assert aprovado["status"] == "aprovado"
    assert aprovado["decididoPor"] == "Marisa Tesouraria"
    assert aprovado["situacaoPagamento"] == "A pagar"
    assert aprovado["valorAprovado"] == 180.5

    lanc = cliente.get(f"/api/v1/lancamentos/{aprovado['lancamentoId']}", headers=equipe["h"]).json()
    assert lanc["tipo"] == "saida" and lanc["valor"] == -180.5
    assert lanc["status"] == "A pagar"
    assert lanc["vencimentoISO"] == pedido["necessarioAte"]
    assert lanc["descricao"] == "Lanche da oficina de sabado"
    assert lanc["contato"] == "Padaria do Bairro"
    assert lanc["observacoes"].startswith(f"Pedido de verba #{pedido['id']}")

    # Pagou no portal financeiro: quem pediu acompanha pelo pedido.
    pago = cliente.patch(f"/api/v1/lancamentos/{lanc['id']}", json={"status": "Pago"}, headers=equipe["h"])
    assert pago.status_code == 200, pago.text
    visto = cliente.get(f"{URL}/{pedido['id']}", headers=equipe["educadora"]).json()
    assert visto["situacaoPagamento"] == "Pago"


def test_aprovar_com_valor_diferente(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    aprovado = _aprovar(cliente, equipe, pedido["id"], valor=150).json()
    assert aprovado["valor"] == 180.5 and aprovado["valorAprovado"] == 150


def test_diretoria_nao_aprova_porque_aprovar_grava_no_livro(cliente, equipe):
    """Este teste ja afirmou o contrario (`test_diretoria_tambem_aprova`,
    esperando 200). Aprovar cria uma saida no livro, e a diretoria tem
    `lancar=False` e escrita negada em `acesso_projeto._escopo_global` — o
    contrato e o `docs/API.md` dizem que ela le e nao grava. Como o servico
    de aprovacao chama `lancamentos.criar` direto, sem passar pela rota, ela
    nao herdava nenhuma dessas duas travas: era um caminho lateral para
    lancar saida em qualquer projeto, com valor e conta livres.

    Pergunta em aberto do proprio PR ("diretoria aprova?"). Se a resposta do
    time do financeiro for sim, o lugar de mudar e `permissoes.py` e
    `acesso_projeto.py`, dando a ela escrita de verdade — nao deixar a
    verificacao de fora aqui.
    """
    pedido = _pedir(cliente, equipe).json()
    resposta = _aprovar(cliente, equipe, pedido["id"], h=equipe["diretoria"])
    assert resposta.status_code == 403, resposta.text
    assert resposta.json()["erro"]["codigo"] == "projeto_sem_acesso"


def test_diretoria_continua_rejeitando(cliente, equipe):
    """Recusar nao escreve no livro, entao a diretoria segue decidindo o que
    nao vira gasto. A trava nova e so do caminho que grava."""
    pedido = _pedir(cliente, equipe).json()
    resposta = cliente.post(
        f"{URL}/{pedido['id']}/rejeitar",
        json={"motivo": "Fora do orcamento deste ciclo."},
        headers=equipe["diretoria"],
    )
    assert resposta.status_code == 200, resposta.text


def test_quem_pede_nao_aprova(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    assert _aprovar(cliente, equipe, pedido["id"], h=equipe["educadora"]).status_code == 403


def test_ninguem_aprova_o_proprio_pedido(cliente, equipe, usuario_de_teste, membro):
    admin = usuario_de_teste(nome="Camila Admin", papeis=("admin",))
    h_admin = cabecalhos(admin)
    criado = cliente.post(
        URL,
        json={"projetoId": equipe["projeto_id"], "categoriaId": _categoria_saida(cliente, equipe["h"]),
              "descricao": "Pedido da propria admin", "valor": 50},
        headers=h_admin,
    )
    assert criado.status_code == 201, criado.text
    r = _aprovar(cliente, equipe, criado.json()["id"], h=h_admin)
    assert r.status_code == 409 and r.json()["erro"]["codigo"] == "autoaprovacao"


def test_nao_decide_duas_vezes(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    assert _aprovar(cliente, equipe, pedido["id"]).status_code == 200
    r = _aprovar(cliente, equipe, pedido["id"])
    assert r.status_code == 409 and r.json()["erro"]["codigo"] == "pedido_ja_decidido"
    rej = cliente.post(f"{URL}/{pedido['id']}/rejeitar", json={"motivo": "x"}, headers=equipe["h"])
    assert rej.status_code == 409
    lancs = cliente.get("/api/v1/lancamentos", headers=equipe["h"]).json()
    assert lancs["total"] == 1


def test_conta_de_outro_projeto_recusa_e_pedido_fica_pendente(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    r = _aprovar(cliente, equipe, pedido["id"], contaFinanceiraId=equipe["conta_geral_id"])
    assert r.status_code == 422, r.text
    assert cliente.get(f"{URL}/{pedido['id']}", headers=equipe["h"]).json()["status"] == "pendente"
    assert cliente.get("/api/v1/lancamentos", headers=equipe["h"]).json()["total"] == 0


def test_acima_do_orcamento_exige_confirmacao(cliente, equipe):
    categoria_id = _categoria_saida(cliente, equipe["h"])
    orc = cliente.post(
        "/api/v1/orcamentos",
        json={"projetoId": equipe["projeto_id"], "exercicio": date.today().year,
              "categoriaId": categoria_id, "valorPrevisto": 100},
        headers=equipe["h"],
    )
    assert orc.status_code == 201, orc.text
    pedido = _pedir(cliente, equipe, categoriaId=categoria_id).json()
    sem = _aprovar(cliente, equipe, pedido["id"])
    assert sem.status_code == 409, sem.text
    assert cliente.get(f"{URL}/{pedido['id']}", headers=equipe["h"]).json()["status"] == "pendente"
    com = _aprovar(cliente, equipe, pedido["id"], confirmarExcesso=True)
    assert com.status_code == 200, com.text


# --------------------------------------------------- rejeitar e cancelar
def test_rejeitar_exige_motivo(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    r = cliente.post(f"{URL}/{pedido['id']}/rejeitar", json={"motivo": "  "}, headers=equipe["h"])
    assert r.status_code == 422
    ok = cliente.post(f"{URL}/{pedido['id']}/rejeitar", json={"motivo": "Fora do orcamento"}, headers=equipe["h"])
    assert ok.status_code == 200
    assert ok.json()["status"] == "rejeitado" and ok.json()["motivoDecisao"] == "Fora do orcamento"


def test_quem_pediu_cancela_enquanto_pendente(cliente, equipe):
    pedido = _pedir(cliente, equipe).json()
    r = cliente.post(f"{URL}/{pedido['id']}/cancelar", json={}, headers=equipe["educadora"])
    assert r.status_code == 200 and r.json()["status"] == "cancelado"
    assert _aprovar(cliente, equipe, pedido["id"]).status_code == 409


def test_outra_pessoa_nao_cancela(cliente, equipe, usuario_de_teste, membro):
    colega = usuario_de_teste(nome="Colega", papeis=("educador",))
    membro(colega, equipe["projeto_id"])
    pedido = _pedir(cliente, equipe).json()
    r = cliente.post(f"{URL}/{pedido['id']}/cancelar", json={}, headers=cabecalhos(colega))
    assert r.status_code == 403


# ----------------------------------------------------------- trilha e banco
def test_cada_passo_vai_para_a_trilha(cliente, equipe, engine_dono):
    pedido = _pedir(cliente, equipe).json()
    _aprovar(cliente, equipe, pedido["id"])
    with engine_dono.connect() as c:
        acoes = c.execute(
            text(
                "SELECT acao FROM public.log_auditoria WHERE modulo = 'financeiro' "
                "AND entidade = 'pedido_verba' AND entidade_id = :i ORDER BY id"
            ),
            {"i": pedido["id"]},
        ).scalars().all()
        aprovado_por = c.execute(
            text("SELECT aprovado_por FROM public.lancamento WHERE id = (SELECT lancamento_id FROM public.pedido_verba WHERE id = :i)"),
            {"i": pedido["id"]},
        ).scalar()
    assert acoes == ["criar", "aprovar"]
    assert aprovado_por is not None


def test_banco_recusa_aprovado_sem_lancamento(cliente, equipe, engine_dono):
    pedido = _pedir(cliente, equipe).json()
    with pytest.raises(Exception, match="ck_pedido_verba_situacao"), engine_dono.begin() as c:
        c.execute(
            text("UPDATE public.pedido_verba SET status = 'aprovado', decidido_em = now(), "
                 "decidido_por = solicitante_id WHERE id = :i"),
            {"i": pedido["id"]},
        )


def test_role_do_app_nao_apaga_pedido_e_data_api_nao_ve(engine_dono):
    with engine_dono.connect() as c:
        pode = c.execute(
            text("SELECT has_table_privilege('financeiro_app', 'public.pedido_verba', 'DELETE')")
        ).scalar()
        rls = c.execute(text("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.pedido_verba'::regclass")).scalar()
        anon = c.execute(
            text("SELECT to_regrole('anon') IS NOT NULL AND has_table_privilege('anon', 'public.pedido_verba', 'SELECT')")
        ).scalar()
    assert pode is False and rls is True and not anon


def test_quem_pede_lista_as_categorias_de_saida(cliente, equipe):
    r = cliente.get(f"{URL}/categorias", headers=equipe["educadora"])
    assert r.status_code == 200
    nomes = [c["nome"] for c in r.json()]
    assert "Material didático" in nomes and "Doação PJ" not in nomes
    # A rota geral continua so do portal.
    assert cliente.get("/api/v1/categorias", headers=equipe["educadora"]).status_code == 403


def test_projeto_desativado_depois_do_pedido_nao_aprova_mas_rejeita(cliente, equipe, engine_dono):
    pedido = _pedir(cliente, equipe).json()
    with engine_dono.begin() as c:
        c.execute(text("UPDATE public.projeto SET ativo = false WHERE id = :p"), {"p": equipe["projeto_id"]})
    r = _aprovar(cliente, equipe, pedido["id"])
    assert r.status_code == 409 and r.json()["erro"]["codigo"] == "projeto_inativo"
    rej = cliente.post(f"{URL}/{pedido['id']}/rejeitar", json={"motivo": "Projeto encerrado"}, headers=equipe["h"])
    assert rej.status_code == 200


def test_projeto_inativo_nao_recebe_pedido(cliente, equipe, engine_dono):
    with engine_dono.begin() as c:
        c.execute(text("UPDATE public.projeto SET ativo = false WHERE id = :p"), {"p": equipe["projeto_id"]})
    r = _pedir(cliente, equipe)
    assert r.status_code == 422
    assert "projetoId" in {d["campo"] for d in r.json()["erro"]["detalhes"]}
