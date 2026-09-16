from sqlalchemy import select

from app.models import LogAuditoria
from app.services.auditoria import ENTIDADE_ATENDIMENTO_CONTEUDO, registrar


def _ultima_linha(db) -> LogAuditoria:
    return db.execute(
        select(LogAuditoria).order_by(LogAuditoria.id.desc()).limit(1)
    ).scalar_one()


def test_entidade_confidencial_nunca_grava_detalhes(db):
    registrar(
        db, None, "atualizar", ENTIDADE_ATENDIMENTO_CONTEUDO, 1, {"conteudo": "x"}
    )
    db.commit()
    assert _ultima_linha(db).detalhes_json is None


def test_entidade_confidencial_escrita_com_caixa_e_espacos_diferentes(db):
    registrar(db, None, "atualizar", "  Atendimento_Conteudo ", 1, {"conteudo": "x"})
    db.commit()
    linha = _ultima_linha(db)
    assert linha.detalhes_json is None
    assert linha.entidade == ENTIDADE_ATENDIMENTO_CONTEUDO


def test_senha_hash_nunca_e_gravado(db):
    registrar(db, None, "atualizar", "usuario", 1, {"senha_hash": "abc", "nome": "x"})
    db.commit()
    assert _ultima_linha(db).detalhes_json == {"nome": "x"}


def test_senha_hash_aninhado_tambem_e_removido(db):
    registrar(
        db,
        None,
        "atualizar",
        "usuario",
        1,
        {"antes": {"senha_hash": "a", "nome": "x"}, "depois": [{"Senha_Hash": "b"}]},
    )
    db.commit()
    assert _ultima_linha(db).detalhes_json == {"antes": {"nome": "x"}, "depois": [{}]}


def test_ocorrido_em_vem_do_banco(db):
    registrar(db, None, "criar", "usuario", 7)
    db.commit()
    linha = _ultima_linha(db)
    assert linha.ocorrido_em is not None
    assert linha.detalhes_json is None
