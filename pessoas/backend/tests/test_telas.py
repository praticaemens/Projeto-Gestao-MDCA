"""Rotas das telas do mdca-telas (spec 016): projetos e equipe, criancas,
calendario, pedidos de acesso, fichas, atendimentos, edicao de pessoa e troca
de senha.

O que a PADROES secao 7 torna obrigatorio: toda regra de RBAC negada, todo
"desativa, nao exclui", e toda escrita gerando auditoria.
"""

import pytest
from sqlalchemy import text

from tests.test_rotas import SENHA, _cabecalhos, cliente, papeis, projeto_id  # noqa: F401

API = "/api/v1"


def _h(cliente, conta):  # noqa: F811
    return _cabecalhos(cliente, conta)


def _auditoria(db, entidade, acao):
    db.rollback()
    return db.execute(
        text("SELECT antes, depois, detalhes_json FROM public.log_auditoria WHERE entidade = :e AND acao = :a ORDER BY id"),
        {"e": entidade, "a": acao},
    ).all()


def _eixo(db):
    return db.execute(text("SELECT id FROM public.eixo_atuacao ORDER BY id LIMIT 1")).scalar_one()


@pytest.fixture
def outro_projeto(db):
    novo = db.execute(
        text(
            "INSERT INTO public.projeto (nome, tipo, eixo_atuacao_id, ativo) "
            "SELECT 'Oficina de musica', 'projeto_da_casa', id, true "
            "FROM public.eixo_atuacao ORDER BY id LIMIT 1 RETURNING id"
        )
    ).scalar_one()
    db.commit()
    return novo


def _membro(cliente, projeto, usuario_id, papel="membro"):  # noqa: F811
    r = cliente.post(
        f"{API}/projetos/{projeto}/membros", json={"usuarioId": usuario_id, "papel": papel}, headers=_h(cliente, "carlos")
    )
    assert r.status_code == 204, r.text


# ------------------------------------------------------------------ permissoes
def test_login_traz_permissoes_e_portais(cliente, papeis):  # noqa: F811
    corpo = cliente.post(f"{API}/auth/login", json={"email": "carlos@seed.mdca.example", "senha": SENHA}).json()
    assert corpo["usuario"]["permissoes"]["portais"] == ["administrativo", "financeiro"]
    psi = cliente.get(f"{API}/auth/eu", headers=_h(cliente, "marina")).json()
    assert psi["permissoes"]["portais"] == ["psicologia"]
    assert psi["permissoes"]["atender"] is True and psi["permissoes"]["gerir"] is False


# ------------------------------------------------------------------ projetos
def test_coordenacao_cria_e_edita_projeto_com_coordenador(cliente, db, papeis):  # noqa: F811
    r = cliente.post(
        f"{API}/projetos",
        json={"nome": "Novo", "eixoAtuacaoId": _eixo(db), "coordenadorId": papeis["coordenacao"].id},
        headers=_h(cliente, "ana"),
    )
    assert r.status_code == 201, r.text
    projeto = r.json()
    assert projeto["tipo"] == "a_definir" and projeto["coordenador"] == "Ana Coord"

    r = cliente.patch(
        f"{API}/projetos/{projeto['id']}",
        json={"nome": "Novo nome", "coordenadorId": papeis["admin"].id},
        headers=_h(cliente, "ana"),
    )
    assert r.status_code == 200, r.text
    assert r.json()["nome"] == "Novo nome" and r.json()["coordenadorId"] == papeis["admin"].id
    (antes, depois, _), = _auditoria(db, "projeto", "atualizar")
    assert antes == {"nome": "Novo"} and depois == {"nome": "Novo nome"}


@pytest.mark.parametrize("conta", ["rafael", "marina"])
def test_educador_e_psicologo_nao_criam_projeto(cliente, db, papeis, conta):  # noqa: F811
    r = cliente.post(f"{API}/projetos", json={"nome": "X", "eixoAtuacaoId": _eixo(db)}, headers=_h(cliente, conta))
    assert r.status_code == 403


def test_equipe_do_projeto_entra_e_sai_e_cada_um_ve_so_os_seus(cliente, db, papeis, projeto_id, outro_projeto):  # noqa: F811
    _membro(cliente, projeto_id, papeis["educador"].id)
    _membro(cliente, outro_projeto, papeis["psicologo"].id)

    vistos = cliente.get(f"{API}/projetos/membros", headers=_h(cliente, "rafael")).json()
    assert {m["projetoId"] for m in vistos} == {projeto_id}
    todos = cliente.get(f"{API}/projetos/membros", headers=_h(cliente, "ana")).json()
    assert {m["projetoId"] for m in todos} == {projeto_id, outro_projeto}

    r = cliente.delete(f"{API}/projetos/{projeto_id}/membros/{papeis['educador'].id}", headers=_h(cliente, "carlos"))
    assert r.status_code == 204
    assert cliente.get(f"{API}/projetos/membros", headers=_h(cliente, "rafael")).json() == []
    assert len(_auditoria(db, "projeto_membro", "remover_membro")) == 1


def test_educador_nao_mexe_na_equipe(cliente, papeis, projeto_id):  # noqa: F811
    r = cliente.post(
        f"{API}/projetos/{projeto_id}/membros", json={"usuarioId": papeis["educador"].id}, headers=_h(cliente, "rafael")
    )
    assert r.status_code == 403


# ------------------------------------------------------------------ criancas
CRIANCA = {"nome": "Ana Clara Ficticia", "nascimento": "2016-05-10", "responsavel": "Maria Ficticia"}


def test_crianca_cria_edita_desativa_e_nunca_e_excluida(cliente, db, papeis, projeto_id):  # noqa: F811
    r = cliente.post(f"{API}/criancas", json={**CRIANCA, "projetoId": projeto_id}, headers=_h(cliente, "ana"))
    assert r.status_code == 201, r.text
    cid = r.json()["id"]

    r = cliente.patch(f"{API}/criancas/{cid}", json={"projetoId": None}, headers=_h(cliente, "ana"))
    assert r.json()["projetoId"] is None

    r = cliente.patch(f"{API}/criancas/{cid}", json={"ativo": False}, headers=_h(cliente, "ana"))
    assert r.status_code == 422  # sem motivo
    r = cliente.patch(f"{API}/criancas/{cid}", json={"ativo": False, "motivo": "mudou de cidade"}, headers=_h(cliente, "ana"))
    assert r.status_code == 200 and r.json()["ativo"] is False
    assert cliente.get(f"{API}/criancas", headers=_h(cliente, "ana")).json() == []
    assert len(cliente.get(f"{API}/criancas?incluirInativas=true", headers=_h(cliente, "ana")).json()) == 1

    assert cliente.delete(f"{API}/criancas/{cid}", headers=_h(cliente, "carlos")).status_code == 405
    assert len(_auditoria(db, "crianca", "desativar")) == 1


def test_nascimento_no_futuro_e_recusado(cliente, papeis):  # noqa: F811
    r = cliente.post(f"{API}/criancas", json={**CRIANCA, "nascimento": "2999-01-01"}, headers=_h(cliente, "ana"))
    assert r.status_code == 422


def test_educador_ve_so_criancas_dos_seus_projetos_e_nao_escreve(cliente, papeis, projeto_id, outro_projeto):  # noqa: F811
    _membro(cliente, projeto_id, papeis["educador"].id)
    cliente.post(f"{API}/criancas", json={**CRIANCA, "projetoId": projeto_id}, headers=_h(cliente, "ana"))
    outra = cliente.post(
        f"{API}/criancas", json={**CRIANCA, "nome": "Outra", "projetoId": outro_projeto}, headers=_h(cliente, "ana")
    ).json()

    vistas = cliente.get(f"{API}/criancas", headers=_h(cliente, "rafael")).json()
    assert [c["nome"] for c in vistas] == [CRIANCA["nome"]]
    assert cliente.post(f"{API}/criancas", json=CRIANCA, headers=_h(cliente, "rafael")).status_code == 403
    r = cliente.patch(f"{API}/criancas/{outra['id']}", json={"nome": "x"}, headers=_h(cliente, "rafael"))
    assert r.status_code == 403


def test_tesouraria_nao_ve_criancas(cliente, db, papeis):  # noqa: F811
    from app.services import usuarios

    u = usuarios.criar_usuario(db, autor_id=None, nome="Teo Tes", email="teo@seed.mdca.example", senha=SENHA)
    usuarios.conceder_papel(db, autor_id=None, usuario_id=u.id, papel_codigo="tesouraria")
    db.commit()
    assert cliente.get(f"{API}/criancas", headers=_h(cliente, "teo")).status_code == 403


# ------------------------------------------------------------------ calendario
def test_evento_cancela_some_e_reativa(cliente, db, papeis, projeto_id):  # noqa: F811
    r = cliente.post(
        f"{API}/eventos", json={"data": "2026-12-01", "titulo": "Reuniao", "projetoId": projeto_id}, headers=_h(cliente, "ana")
    )
    assert r.status_code == 201, r.text
    eid = r.json()["id"]
    assert cliente.post(f"{API}/eventos/{eid}/cancelar", headers=_h(cliente, "ana")).status_code == 200
    assert cliente.get(f"{API}/eventos", headers=_h(cliente, "ana")).json() == []
    assert cliente.post(f"{API}/eventos/{eid}/reativar", headers=_h(cliente, "ana")).status_code == 200
    assert len(cliente.get(f"{API}/eventos", headers=_h(cliente, "ana")).json()) == 1
    assert len(_auditoria(db, "evento", "cancelar")) == 1


def test_membro_cria_evento_no_seu_projeto_e_nao_no_dos_outros(cliente, papeis, projeto_id, outro_projeto):  # noqa: F811
    _membro(cliente, projeto_id, papeis["educador"].id)
    ok = cliente.post(
        f"{API}/eventos", json={"data": "2026-12-01", "titulo": "Oficina", "projetoId": projeto_id}, headers=_h(cliente, "rafael")
    )
    assert ok.status_code == 201
    negado = cliente.post(
        f"{API}/eventos", json={"data": "2026-12-01", "titulo": "X", "projetoId": outro_projeto}, headers=_h(cliente, "rafael")
    )
    assert negado.status_code == 403


# ------------------------------------------------------------------ pedidos de acesso
def test_pedido_de_acesso_aprovado_concede_o_papel_de_menos_privilegio(cliente, db, papeis):  # noqa: F811
    r = cliente.post(f"{API}/solicitacoes", json={"acesso": "financeiro", "justificativa": "conferir"}, headers=_h(cliente, "marina"))
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    repetido = cliente.post(f"{API}/solicitacoes", json={"acesso": "financeiro"}, headers=_h(cliente, "marina"))
    assert repetido.status_code == 409

    assert cliente.post(f"{API}/solicitacoes/{pid}/aprovar", headers=_h(cliente, "ana")).status_code == 403
    r = cliente.post(f"{API}/solicitacoes/{pid}/aprovar", headers=_h(cliente, "carlos"))
    assert r.status_code == 200 and r.json()["papelConcedido"] == "diretoria"
    eu = cliente.get(f"{API}/auth/eu", headers=_h(cliente, "marina")).json()
    assert "diretoria" in eu["papeis"] and "financeiro" in eu["permissoes"]["portais"]

    assert cliente.post(f"{API}/solicitacoes/{pid}/recusar", headers=_h(cliente, "carlos")).status_code == 409
    # Cada um ve os proprios; o admin ve todos.
    assert len(cliente.get(f"{API}/solicitacoes", headers=_h(cliente, "rafael")).json()) == 0
    assert len(cliente.get(f"{API}/solicitacoes", headers=_h(cliente, "carlos")).json()) == 1


def test_aprovar_nao_concede_admin(cliente, papeis):  # noqa: F811
    pid = cliente.post(f"{API}/solicitacoes", json={"acesso": "administrativo"}, headers=_h(cliente, "marina")).json()["id"]
    r = cliente.post(f"{API}/solicitacoes/{pid}/aprovar", json={"papel": "admin"}, headers=_h(cliente, "carlos"))
    assert r.status_code == 422


# ------------------------------------------------------------------ fichas
def test_ficha_de_evolucao_so_a_psicologia_escreve(cliente, db, papeis, projeto_id):  # noqa: F811
    """RN08 na ESCRITA, nao so na leitura.

    Este teste ja afirmou o contrario: `rafael` (educador) criava a ficha de
    evolucao e esperava 201. A leitura sempre respeitou a regra, mas a escrita
    nao conferia nada — a rota pede `preencher_fichas`, que educador e quem
    `gerir` tambem tem. O resultado era um educador gravando conteudo
    psicossocial de crianca e depois nem conseguindo reler o que escreveu.
    """
    _membro(cliente, projeto_id, papeis["educador"].id)
    # A psicologa tambem precisa ser membra: `ve_projeto` so dispensa quem tem
    # `ve_tudo` (admin e coordenacao), e psicologo nao tem.
    _membro(cliente, projeto_id, papeis["psicologo"].id)
    corpo = {"modelo": "evolucao", "projetoId": projeto_id, "valores": {"registro": "texto sensivel"}}

    recusado = cliente.post(f"{API}/fichas", json=corpo, headers=_h(cliente, "rafael"))
    assert recusado.status_code == 403, recusado.text
    assert recusado.json()["erro"]["codigo"] == "sem_permissao"
    # Coordenacao tem `gerir`, logo tem `preencher_fichas` — e tambem nao escreve esta.
    assert cliente.post(f"{API}/fichas", json=corpo, headers=_h(cliente, "ana")).status_code == 403
    # Nada foi gravado pela tentativa recusada.
    assert cliente.get(f"{API}/fichas", headers=_h(cliente, "marina")).json() == []

    r = cliente.post(f"{API}/fichas", json=corpo, headers=_h(cliente, "marina"))
    assert r.status_code == 201, r.text
    assert len(cliente.get(f"{API}/fichas", headers=_h(cliente, "marina")).json()) == 1
    assert cliente.get(f"{API}/fichas", headers=_h(cliente, "carlos")).json() == []  # nem admin (RN08)
    assert cliente.get(f"{API}/fichas", headers=_h(cliente, "rafael")).json() == []

    (antes, depois, detalhes), = _auditoria(db, "ficha_psicossocial", "preencher")
    assert antes is None and depois is None and detalhes is None


def test_ficha_nao_psicossocial_segue_aberta_a_quem_preenche(cliente, papeis, projeto_id):  # noqa: F811
    """A trava e so do conteudo psicossocial. Educador continua preenchendo as
    outras fichas — se isto quebrar, a correcao pegou demais."""
    _membro(cliente, projeto_id, papeis["educador"].id)
    r = cliente.post(
        f"{API}/fichas",
        json={"modelo": "ingresso", "alvos": [papeis["educador"].id], "valores": {"nome": "Rafael"}},
        headers=_h(cliente, "rafael"),
    )
    assert r.status_code == 201, r.text


def test_ficha_de_pessoa_e_imutavel_e_gestao_le(cliente, papeis):  # noqa: F811
    r = cliente.post(
        f"{API}/fichas",
        json={"modelo": "ingresso", "alvos": [papeis["educador"].id], "valores": {"nome": "Rafael"}},
        headers=_h(cliente, "marina"),
    )
    assert r.status_code == 201
    fid = r.json()["id"]
    assert len(cliente.get(f"{API}/fichas", headers=_h(cliente, "ana")).json()) == 1
    assert cliente.patch(f"{API}/fichas/{fid}", json={}, headers=_h(cliente, "marina")).status_code in (404, 405)
    sem_alvo = cliente.post(f"{API}/fichas", json={"modelo": "ingresso", "valores": {}}, headers=_h(cliente, "marina"))
    assert sem_alvo.status_code == 422


# ------------------------------------------------------------------ atendimentos
def test_atendimento_so_psicologo_registra_e_ve_os_proprios(cliente, papeis, projeto_id):  # noqa: F811
    _membro(cliente, projeto_id, papeis["psicologo"].id)
    corpo = {"crianca": "Ana L. S.", "projetoId": projeto_id, "tipo": "Individual", "status": "Agendado"}
    r = cliente.post(f"{API}/atendimentos", json=corpo, headers=_h(cliente, "marina"))
    assert r.status_code == 201, r.text
    assert r.json()["psicologo"] == "Marina Psi"
    aid = r.json()["id"]
    assert cliente.post(f"{API}/atendimentos", json=corpo, headers=_h(cliente, "carlos")).status_code == 403
    assert cliente.get(f"{API}/atendimentos", headers=_h(cliente, "rafael")).status_code == 403
    assert len(cliente.get(f"{API}/atendimentos", headers=_h(cliente, "carlos")).json()) == 1
    r = cliente.patch(f"{API}/atendimentos/{aid}", json={"status": "Concluído"}, headers=_h(cliente, "marina"))
    assert r.status_code == 200 and r.json()["status"] == "Concluído"


def test_psicologo_nao_registra_atendimento_em_projeto_que_nao_e_seu(cliente, papeis, projeto_id):  # noqa: F811
    corpo = {"crianca": "Ana L. S.", "projetoId": projeto_id, "tipo": "Individual", "status": "Agendado"}
    assert cliente.post(f"{API}/atendimentos", json=corpo, headers=_h(cliente, "marina")).status_code == 404


# ------------------------------------------------------------------ pessoas
def test_admin_edita_nome_email_e_nascimento(cliente, db, papeis):  # noqa: F811
    r = cliente.patch(
        f"{API}/usuarios/{papeis['educador'].id}",
        json={"nome": "Rafael Novo", "email": "Rafael.Novo@seed.mdca.example", "nascimento": "1990-03-04"},
        headers=_h(cliente, "carlos"),
    )
    assert r.status_code == 200, r.text
    assert r.json()["email"] == "rafael.novo@seed.mdca.example" and r.json()["nascimento"] == "1990-03-04"
    (antes, depois, _), = _auditoria(db, "usuario", "atualizar")
    assert antes["nome"] == "Rafael Educ" and depois["nome"] == "Rafael Novo"

    repetido = cliente.patch(
        f"{API}/usuarios/{papeis['educador'].id}", json={"email": "ana@seed.mdca.example"}, headers=_h(cliente, "carlos")
    )
    assert repetido.status_code == 409


def test_troca_de_senha_confere_a_atual_e_nao_audita_valor(cliente, db, papeis):  # noqa: F811
    h = _h(cliente, "marina")
    errada = cliente.post(f"{API}/auth/senha", json={"senhaAtual": "nao-e-esta", "senhaNova": "outra-senha-bem-longa"}, headers=h)
    assert errada.status_code == 422 and errada.json()["erro"]["codigo"] == "senha_atual_incorreta"
    curta = cliente.post(f"{API}/auth/senha", json={"senhaAtual": SENHA, "senhaNova": "curta"}, headers=h)
    assert curta.status_code == 422
    ok = cliente.post(f"{API}/auth/senha", json={"senhaAtual": SENHA, "senhaNova": "outra-senha-bem-longa"}, headers=h)
    assert ok.status_code == 204
    login = cliente.post(f"{API}/auth/login", json={"email": "marina@seed.mdca.example", "senha": "outra-senha-bem-longa"})
    assert login.status_code == 200
    (antes, depois, detalhes), = _auditoria(db, "usuario", "trocar_senha")
    assert antes is None and depois is None and detalhes is None
