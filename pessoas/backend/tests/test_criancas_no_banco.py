"""O que o banco recusa sozinho nas tabelas da spec 004. Cada caso aqui e um
criterio de aceite da spec — nao depende de servico nem de rota existirem."""

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError, IntegrityError

CHECK_VIOLADO = "23514"
FK_VIOLADA = "23503"
SEM_PRIVILEGIO = "42501"


def _familia(db) -> int:
    return db.execute(
        text(
            "INSERT INTO pessoas.familia (nome_referencia) "
            "VALUES ('Familia Ficticia') RETURNING id"
        )
    ).scalar_one()


def _responsavel(db, familia_id: int, **campos) -> int:
    valores = {
        "nome": "Responsavel Ficticio",
        "parentesco": "mae",
        "telefone": "(51) 90000-0000",
        "email": None,
        "ativo": True,
        "desativado_em": None,
        "motivo": None,
        **campos,
    }
    return db.execute(
        text(
            "INSERT INTO pessoas.responsavel (familia_id, nome, parentesco, telefone, "
            "email, ativo, desativado_em, motivo_desativacao) "
            "VALUES (:f, :nome, :parentesco, :telefone, :email, :ativo, "
            ":desativado_em, :motivo) RETURNING id"
        ),
        {"f": familia_id, **valores},
    ).scalar_one()


def _crianca(db, familia_id: int, **campos) -> int:
    valores = {
        "nome": "Crianca Ficticia",
        "nascimento": "2016-05-10",
        "ativo": True,
        "desativado_em": None,
        "motivo": None,
        **campos,
    }
    return db.execute(
        text(
            "INSERT INTO pessoas.crianca (familia_id, nome, data_nascimento, ativo, "
            "desativado_em, motivo_desativacao) "
            "VALUES (:f, :nome, :nascimento, :ativo, :desativado_em, :motivo) RETURNING id"
        ),
        {"f": familia_id, **valores},
    ).scalar_one()


def _recusado(db, funcao, codigo=CHECK_VIOLADO) -> None:
    with pytest.raises((IntegrityError, DBAPIError)) as erro:
        funcao()
        db.flush()
    assert erro.value.orig.sqlstate == codigo
    db.rollback()


def test_caminho_feliz_irmaos_na_mesma_familia(db):
    familia_id = _familia(db)
    _responsavel(db, familia_id)
    _crianca(db, familia_id, nome="Irmao Um")
    _crianca(db, familia_id, nome="Irmao Dois", nascimento="2018-01-20")
    db.commit()

    ativos = db.execute(
        text("SELECT count(*) FROM pessoas.crianca WHERE familia_id = :f AND ativo"),
        {"f": familia_id},
    ).scalar_one()
    assert ativos == 2


def test_responsavel_sem_nenhum_contato_e_recusado(db):
    familia_id = _familia(db)
    _recusado(db, lambda: _responsavel(db, familia_id, telefone=None, email=None))


@pytest.mark.parametrize(
    "situacao",
    [
        {"ativo": False, "desativado_em": None, "motivo": "mudou de cidade"},
        {"ativo": False, "desativado_em": "2026-10-01", "motivo": None},
        {"ativo": False, "desativado_em": "2026-10-01", "motivo": "   "},
        {"ativo": True, "desativado_em": "2026-10-01", "motivo": None},
        {"ativo": True, "desativado_em": None, "motivo": "sobrou motivo"},
    ],
)
def test_situacao_incoerente_e_recusada(db, situacao):
    """Inativo sem data ou sem motivo, ou ativo carregando dado de saida."""
    familia_id = _familia(db)
    db.commit()
    _recusado(db, lambda: _crianca(db, familia_id, **situacao))
    _recusado(db, lambda: _responsavel(db, familia_id, **situacao))


def test_nome_em_branco_e_recusado(db):
    _recusado(
        db,
        lambda: db.execute(
            text("INSERT INTO pessoas.familia (nome_referencia) VALUES ('   ')")
        ),
    )
    familia_id = _familia(db)
    db.commit()
    _recusado(db, lambda: _crianca(db, familia_id, nome=" "))
    _recusado(db, lambda: _responsavel(db, familia_id, nome=""))


def test_familia_inexistente_e_recusada(db):
    _recusado(db, lambda: _crianca(db, 999999), FK_VIOLADA)
    _recusado(db, lambda: _responsavel(db, 999999), FK_VIOLADA)


@pytest.mark.parametrize("tabela", ["familia", "responsavel", "crianca"])
def test_pessoas_app_nao_apaga_cadastro(db, tabela):
    """RN01 / constituicao secao 4: pessoa nao se exclui, nem por engano."""
    _recusado(
        db,
        lambda: db.execute(text(f"DELETE FROM pessoas.{tabela} WHERE false")),
        SEM_PRIVILEGIO,
    )


@pytest.mark.parametrize("tabela", ["familia", "responsavel", "crianca"])
def test_financeiro_nao_le_cadastro_de_crianca(engine_dono, tabela):
    """O contrato so expoe projeto e ciclo. Conferido pelo catalogo, com a
    role dona: `financeiro_app` nao tem senha no ambiente local."""
    with engine_dono.connect() as conexao:
        existe = conexao.execute(
            text("SELECT to_regrole('financeiro_app') IS NOT NULL")
        ).scalar_one()
        if not existe:
            pytest.skip("role financeiro_app nao existe neste banco")
        le = conexao.execute(
            text("SELECT has_any_column_privilege('financeiro_app', :t, 'SELECT')"),
            {"t": f"pessoas.{tabela}"},
        ).scalar_one()
    assert le is False


def test_atualizado_em_anda_no_update(db, engine_dono):
    familia_id = _familia(db)
    db.commit()
    antes = db.execute(
        text("SELECT atualizado_em FROM pessoas.familia WHERE id = :f"), {"f": familia_id}
    ).scalar_one()
    db.commit()
    # Outra transacao: now() e fixo dentro de uma so.
    engine = create_engine(db.get_bind().url)
    with engine.begin() as conexao:
        conexao.execute(
            text("UPDATE pessoas.familia SET endereco = 'Rua Ficticia, 1' WHERE id = :f"),
            {"f": familia_id},
        )
    engine.dispose()
    depois = db.execute(
        text("SELECT atualizado_em FROM pessoas.familia WHERE id = :f"), {"f": familia_id}
    ).scalar_one()
    assert depois > antes
