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
            "INSERT INTO public.familia (nome_referencia) "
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
            "INSERT INTO public.responsavel (familia_id, nome, parentesco, telefone, "
            "email, ativo, desativado_em, motivo_desativacao) "
            "VALUES (:f, :nome, :parentesco, :telefone, :email, :ativo, "
            ":desativado_em, :motivo) RETURNING id"
        ),
        {"f": familia_id, **valores},
    ).scalar_one()


def _crianca(db, familia_id: int, **campos) -> int:
    """A crianca e a das telas (spec 016); a spec 004 so acrescenta a
    `familia_id` (migration 0011)."""
    valores = {"nome": "Crianca Ficticia", "nascimento": "2016-05-10", **campos}
    return db.execute(
        text(
            "INSERT INTO public.crianca (familia_id, nome, nascimento, responsavel) "
            "VALUES (:f, :nome, :nascimento, 'Responsavel Ficticio') RETURNING id"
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
        text("SELECT count(*) FROM public.crianca WHERE familia_id = :f AND ativo"),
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
    """Responsavel inativo sem data ou sem motivo, ou ativo carregando dado
    de saida. (A situacao da crianca segue a regra da tabela das telas.)"""
    familia_id = _familia(db)
    db.commit()
    _recusado(db, lambda: _responsavel(db, familia_id, **situacao))


def test_nome_em_branco_e_recusado(db):
    _recusado(
        db,
        lambda: db.execute(
            text("INSERT INTO public.familia (nome_referencia) VALUES ('   ')")
        ),
    )
    familia_id = _familia(db)
    db.commit()
    _recusado(db, lambda: _responsavel(db, familia_id, nome=""))


def test_familia_inexistente_e_recusada(db):
    _recusado(db, lambda: _crianca(db, 999999), FK_VIOLADA)
    _recusado(db, lambda: _responsavel(db, 999999), FK_VIOLADA)


@pytest.mark.parametrize(
    "tabela", ["familia", "responsavel", "crianca", "fila_espera", "matricula", "sessao", "presenca"]
)
def test_pessoas_app_nao_apaga_cadastro(db, tabela):
    """RN01 / constituicao secao 4: pessoa nao se exclui, nem por engano."""
    _recusado(
        db,
        lambda: db.execute(text(f"DELETE FROM public.{tabela} WHERE false")),
        SEM_PRIVILEGIO,
    )


@pytest.mark.parametrize(
    "tabela",
    ["familia", "responsavel", "crianca", "fila_espera", "matricula", "ciclo_educador", "sessao", "presenca"],
)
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
            {"t": f"public.{tabela}"},
        ).scalar_one()
    assert le is False


def test_atualizado_em_anda_no_update(db, engine_dono):
    familia_id = _familia(db)
    db.commit()
    antes = db.execute(
        text("SELECT atualizado_em FROM public.familia WHERE id = :f"), {"f": familia_id}
    ).scalar_one()
    db.commit()
    # Outra transacao: now() e fixo dentro de uma so.
    engine = create_engine(db.get_bind().url)
    with engine.begin() as conexao:
        conexao.execute(
            text("UPDATE public.familia SET endereco = 'Rua Ficticia, 1' WHERE id = :f"),
            {"f": familia_id},
        )
    engine.dispose()
    depois = db.execute(
        text("SELECT atualizado_em FROM public.familia WHERE id = :f"), {"f": familia_id}
    ).scalar_one()
    assert depois > antes


@pytest.mark.parametrize(
    "tabela",
    ["familia", "responsavel", "fila_espera", "matricula", "ciclo_educador", "sessao", "presenca"],
)
def test_tabelas_novas_tem_rls_e_nada_para_a_data_api(engine_dono, tabela):
    """Schema `public` (desde a 0008_public): sem RLS, a Data API do Supabase
    enxergaria fila, matricula e presenca de crianca."""
    with engine_dono.connect() as conexao:
        rls = conexao.execute(
            text("SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass(:t)"),
            {"t": f"public.{tabela}"},
        ).scalar_one()
        assert rls is True
        for role in ("anon", "authenticated", "service_role"):
            existe = conexao.execute(text("SELECT to_regrole(:r) IS NOT NULL"), {"r": role}).scalar_one()
            if existe:
                le = conexao.execute(
                    text("SELECT has_any_column_privilege(:r, :t, 'SELECT')"),
                    {"r": role, "t": f"public.{tabela}"},
                ).scalar_one()
                assert le is False, role
