"""O que o banco recusa sozinho nas tabelas da spec 002. Cada caso aqui e um
criterio de aceite da spec — nao depende de servico nem de rota existirem."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

CHECK_VIOLADO = "23514"


def _eixo(db) -> int:
    return db.execute(
        text("SELECT id FROM pessoas.eixo_atuacao ORDER BY id LIMIT 1")
    ).scalar_one()


def _projeto(db, tipo: str = "projeto_da_casa") -> int:
    return db.execute(
        text(
            "INSERT INTO pessoas.projeto (nome, tipo, eixo_atuacao_id) "
            "VALUES ('Projeto Ficticio', :tipo, :eixo) RETURNING id"
        ),
        {"tipo": tipo, "eixo": _eixo(db)},
    ).scalar_one()


def _ciclo(db, projeto_id: int, **campos) -> int:
    valores = {
        "inicio": "2026-02-01",
        "fim": "2026-12-15",
        "vagas": 30,
        "ano": 2026,
        **campos,
    }
    return db.execute(
        text(
            "INSERT INTO pessoas.ciclo (projeto_id, ano, data_inicio, data_fim, vagas) "
            "VALUES (:projeto, :ano, :inicio, :fim, :vagas) RETURNING id"
        ),
        {"projeto": projeto_id, **valores},
    ).scalar_one()


def test_projeto_e_ciclo_do_caminho_feliz(db):
    projeto_id = _projeto(db)
    ciclo_id = _ciclo(db, projeto_id)
    seguinte = db.execute(
        text(
            "INSERT INTO pessoas.ciclo "
            "(projeto_id, ano, data_inicio, data_fim, vagas, renovacao_de_ciclo_id) "
            "VALUES (:p, 2027, '2027-02-01', '2027-12-15', 30, :anterior) RETURNING id"
        ),
        {"p": projeto_id, "anterior": ciclo_id},
    ).scalar_one()
    db.commit()

    # RN04: a renovacao e um ciclo novo no MESMO projeto, apontando para o anterior.
    projeto_do_seguinte, renovacao, status = db.execute(
        text(
            "SELECT projeto_id, renovacao_de_ciclo_id, status FROM pessoas.ciclo "
            "WHERE id = :id"
        ),
        {"id": seguinte},
    ).one()
    assert (projeto_do_seguinte, renovacao, status) == (
        projeto_id,
        ciclo_id,
        "planejado",
    )


def test_desativar_projeto_nao_some_com_ele(db):
    projeto_id = _projeto(db)
    db.commit()
    db.execute(
        text("UPDATE pessoas.projeto SET ativo = false WHERE id = :id"),
        {"id": projeto_id},
    )
    db.commit()
    # E o que o financeiro enxerga: a linha continua la, referenciavel.
    assert (
        db.execute(
            text("SELECT count(*) FROM pessoas.projeto WHERE id = :id"),
            {"id": projeto_id},
        ).scalar_one()
        == 1
    )


@pytest.mark.parametrize(
    "campos",
    [
        {"inicio": "2026-12-01", "fim": "2026-02-01"},  # vigencia invertida
        {"vagas": 0},
        {"vagas": -5},
        {"ano": 20266},
    ],
)
def test_banco_recusa_ciclo_incoerente(db, campos):
    projeto_id = _projeto(db)
    with pytest.raises(IntegrityError) as erro:
        with db.begin_nested():
            _ciclo(db, projeto_id, **campos)
    assert erro.value.orig.sqlstate == CHECK_VIOLADO


def test_banco_recusa_tipo_de_projeto_fora_da_lista(db):
    with pytest.raises(IntegrityError) as erro:
        with db.begin_nested():
            _projeto(db, tipo="convenio_municipal")
    assert erro.value.orig.sqlstate == CHECK_VIOLADO


def test_banco_recusa_ciclo_que_renova_a_si_mesmo(db):
    projeto_id = _projeto(db)
    ciclo_id = _ciclo(db, projeto_id)
    db.commit()
    with pytest.raises(IntegrityError) as erro:
        db.execute(
            text("UPDATE pessoas.ciclo SET renovacao_de_ciclo_id = id WHERE id = :id"),
            {"id": ciclo_id},
        )
    assert erro.value.orig.sqlstate == CHECK_VIOLADO


def test_banco_nao_impoe_renovacao_unica(db):
    # US-07: "cada ciclo e renovado no maximo uma vez" e provisorio (P-6 da
    # spec 002) e fica SO no servico (`criar_ciclo`), facil de desfazer. Se
    # este teste falhar, alguem pos a regra de volta no banco sem resposta da
    # MDCA — revisao do PR #12, D-12-1.
    projeto_id = _projeto(db)
    anterior = _ciclo(db, projeto_id)
    primeiro = _ciclo(db, projeto_id, ano=2027)
    segundo = _ciclo(db, projeto_id, ano=2027)
    for renovador in (primeiro, segundo):
        db.execute(
            text("UPDATE pessoas.ciclo SET renovacao_de_ciclo_id = :a WHERE id = :i"),
            {"a": anterior, "i": renovador},
        )
    assert db.execute(
        text("SELECT count(*) FROM pessoas.ciclo WHERE renovacao_de_ciclo_id = :a"),
        {"a": anterior},
    ).scalar_one() == 2


@pytest.mark.parametrize(
    "dia, inicio, fim, estado",
    [
        (0, "14:00", "17:00", CHECK_VIOLADO),  # ISO: segunda e 1, nao 0
        (8, "14:00", "17:00", CHECK_VIOLADO),
        (2, "17:00", "14:00", CHECK_VIOLADO),  # horario invertido
        (2, "14:00", "14:00", CHECK_VIOLADO),  # duracao zero
    ],
)
def test_banco_recusa_dia_de_atividade_incoerente(db, dia, inicio, fim, estado):
    ciclo_id = _ciclo(db, _projeto(db))
    with pytest.raises(IntegrityError) as erro:
        with db.begin_nested():
            db.execute(
                text(
                    "INSERT INTO pessoas.dia_atividade "
                    "(ciclo_id, dia_semana, hora_inicio, hora_fim) "
                    "VALUES (:c, :d, :i, :f)"
                ),
                {"c": ciclo_id, "d": dia, "i": inicio, "f": fim},
            )
    assert erro.value.orig.sqlstate == estado


def test_banco_recusa_grade_duplicada(db):
    ciclo_id = _ciclo(db, _projeto(db))
    def inserir():
        return db.execute(
            text(
                "INSERT INTO pessoas.dia_atividade (ciclo_id, dia_semana, hora_inicio, hora_fim) "
                "VALUES (:c, 2, '14:00', '17:00')"
            ),
            {"c": ciclo_id},
        )
    inserir()
    with pytest.raises(IntegrityError) as erro:
        with db.begin_nested():
            inserir()
    assert erro.value.orig.sqlstate == "23505"


def test_aplicacao_nao_pode_excluir_projeto_nem_ciclo(db):
    """RN01-analogo, no banco e nao so na API: projeto e ciclo nunca somem."""
    for tabela in ("projeto", "ciclo"):
        with pytest.raises(Exception) as erro:  # noqa: B017 — o que importa e o sqlstate
            with db.begin_nested():
                db.execute(text(f"DELETE FROM pessoas.{tabela} WHERE false"))
        assert getattr(erro.value.orig, "sqlstate", None) == "42501"
