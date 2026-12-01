"""Contratos públicos de transparência e mapeamentos administráveis."""

from datetime import UTC, datetime

from app.core.db import SessionLocal
from app.services.transparencia import publicar_snapshots
from tests.conftest import novo_lancamento

BASE = "/api/v1/transparencia"


def _categoria(cliente, administracao, tipo, nome):
    resposta = cliente.post(
        "/api/v1/categorias", json={"tipo": tipo, "nome": nome}, headers=administracao
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def _lancar(cliente, cenario, categoria, *, tipo, status, valor, nome="Doadora Confidencial"):
    positivo = tipo == "entrada"
    corpo = novo_lancamento(
        cenario,
        tipo=tipo,
        valor=valor if positivo else -valor,
        rubrica=categoria["nome"],
        status=status,
        contato=nome,
        contatoDocumento="12345678901",
        observacoes="OBSERVACAO_PRIVADA",
        descricao="ID_INTERNO_LANCAMENTO_987654_ANEXO_PRIVADO.pdf",
        vencimentoISO="2026-11-30" if status == "A pagar" else None,
    )
    return cliente.post("/api/v1/lancamentos", json=corpo, headers=cenario["h"])


def test_mapeamento_categoria_so_administracao(cliente, administracao, tesouraria):
    categoria = _categoria(cliente, administracao, "entrada", "Entrada sem rótulo público")
    caminho = f"{BASE}/categorias/{categoria['id']}"
    dados = {"rotuloPublico": "Doações e contribuições"}
    permitido = cliente.put(caminho, json=dados, headers=administracao)
    assert permitido.status_code == 200, permitido.text
    assert permitido.json()["rotuloPublico"] == dados["rotuloPublico"]
    assert cliente.get(f"{BASE}/categorias", headers=administracao).json()[0]["categoriaId"] == categoria["id"]
    assert cliente.put(caminho, json={"rotuloPublico": "Outro"}, headers=tesouraria).status_code == 403
    assert cliente.delete(caminho, headers=tesouraria).status_code == 403
    assert cliente.get(f"{BASE}/categorias", headers=tesouraria).status_code == 403


def test_publicacao_agregada_idempotente_e_sem_campos_pessoais(
    cliente, cenario, administracao
):
    entrada = _categoria(cliente, administracao, "entrada", "Entrada pública")
    saida = _categoria(cliente, administracao, "saida", "Saída interna sigilosa")
    for categoria, rotulo in ((entrada, "Doações recebidas"), (saida, "Despesas operacionais")):
        assert cliente.put(
            f"{BASE}/categorias/{categoria['id']}",
            json={"rotuloPublico": rotulo},
            headers=administracao,
        ).status_code == 200

    recebido = _lancar(cliente, cenario, entrada, tipo="entrada", status="Recebido", valor=1000)
    pago = _lancar(cliente, cenario, saida, tipo="saida", status="Pago", valor=400)
    pendente = _lancar(cliente, cenario, saida, tipo="saida", status="A pagar", valor=900)
    assert recebido.status_code == pago.status_code == pendente.status_code == 201

    publicar = cliente.post(f"{BASE}/publicar", headers=administracao)
    assert publicar.status_code == 200, publicar.text
    primeira = cliente.get(f"{BASE}/publica")
    assert primeira.status_code == 200
    mes = next(m for m in primeira.json()["meses"] if m["mes"] == "2026-07-01")
    assert mes["entradas"] == 1000
    assert mes["saidas"] == 400
    assert mes["saldo"] == 600
    assert {linha["rotuloPublico"] for linha in mes["categorias"]} == {
        "Doações recebidas", "Despesas operacionais"
    }

    # Reprocessar o mesmo período substitui o snapshot; não soma novamente.
    assert cliente.post(f"{BASE}/publicar", headers=administracao).status_code == 200
    segunda = cliente.get(f"{BASE}/publica").json()
    mes_segundo = next(m for m in segunda["meses"] if m["mes"] == "2026-07-01")
    assert mes_segundo["categorias"] == mes["categorias"]
    assert mes_segundo["entradas"] == mes["entradas"] == 1000
    texto_publico = primeira.text
    for sensivel in ("Doadora Confidencial", "12345678901", "OBSERVACAO_PRIVADA", "ID_INTERNO_LANCAMENTO_987654", "ANEXO_PRIVADO.pdf", "Entrada pública", "Saída interna sigilosa"):
        assert sensivel not in texto_publico
    assert "categoriaId" not in texto_publico and "projetoId" not in texto_publico
    chaves_publicas = {chave.casefold() for mes_publico in primeira.json()["meses"] for chave in mes_publico}
    chaves_publicas |= {chave.casefold() for categoria_publica in mes["categorias"] for chave in categoria_publica}
    assert not chaves_publicas & {"id", "categoriaid", "projetoid", "lancamentoid", "itemid", "contaid"}


def test_publicacao_reflete_edicao_do_movimento(cliente, cenario, administracao):
    entrada = _categoria(cliente, administracao, "entrada", "Entrada alterável")
    cliente.put(f"{BASE}/categorias/{entrada['id']}", json={"rotuloPublico": "Receitas"}, headers=administracao)
    lancamento = _lancar(cliente, cenario, entrada, tipo="entrada", status="Recebido", valor=120)
    assert lancamento.status_code == 201, lancamento.text
    assert cliente.post(f"{BASE}/publicar", headers=administracao).status_code == 200
    id_lancamento = lancamento.json()["id"]
    editado = cliente.patch(
        f"/api/v1/lancamentos/{id_lancamento}", json={"valor": 250}, headers=cenario["h"]
    )
    assert editado.status_code == 200, editado.text
    assert cliente.post(f"{BASE}/publicar", headers=administracao).status_code == 200
    meses = cliente.get(f"{BASE}/publica").json()["meses"]
    assert next(m for m in meses if m["mes"] == "2026-07-01")["entradas"] == 250


def test_falha_fechada_preserva_snapshot_anterior(cliente, cenario, administracao):
    mapeada = _categoria(cliente, administracao, "entrada", "Entrada mapeada")
    sem_mapa = _categoria(cliente, administracao, "saida", "Categoria sem rótulo")
    cliente.put(f"{BASE}/categorias/{mapeada['id']}", json={"rotuloPublico": "Receitas"}, headers=administracao)
    _lancar(cliente, cenario, mapeada, tipo="entrada", status="Recebido", valor=75)
    assert cliente.post(f"{BASE}/publicar", headers=administracao).status_code == 200
    snapshot_antes = cliente.get(f"{BASE}/publica").json()

    _lancar(cliente, cenario, sem_mapa, tipo="saida", status="Pago", valor=15)
    falhou = cliente.post(f"{BASE}/publicar", headers=administracao)
    assert falhou.status_code == 409
    assert cliente.get(f"{BASE}/publica").json() == snapshot_antes


def test_publicacao_usa_data_local_de_sao_paulo():
    # 09:00 UTC corresponde a 06:00 America/Sao_Paulo na mesma data.
    agora = datetime(2026, 11, 29, 9, 0, tzinfo=UTC)
    with SessionLocal() as db:
        resultado = publicar_snapshots(db, agora=agora)
    assert resultado["publicado_em"].isoformat().endswith("-03:00")
    assert resultado["publicado_em"].hour == 6

