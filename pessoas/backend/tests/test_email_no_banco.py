"""O banco recusa sozinho o que o codigo esquecer de normalizar (migration
0004). Cada caso aqui foi aceito como conta diferente por alguma versao
anterior do desenho."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from tests.test_security import INVISIVEIS


def _inserir(db, email: str) -> None:
    with db.begin_nested():
        db.execute(
            text(
                "INSERT INTO pessoas.usuario (nome, email, senha_hash) "
                "VALUES ('Ficticio', :email, 'x')"
            ),
            {"email": email},
        )


CASOS_RECUSADOS = [
    "Ana@mdca.org",  # maiuscula
    " ana@mdca.org",
    "ana@mdca.org\t",
    "ana@mdca.org\n",
    "ana@mdca.org" + chr(0x00A0),
    "ana@josé.org",  # dominio nao-ASCII (o codigo grava punycode)
    "josé@mdca.org",  # parte local nao-ASCII
    "sem-arroba",
    "@mdca.org",
    "ana@mdca",  # dominio sem ponto
    "ana@mdca.org.",  # ponto final
    "ana@-mdca.org",  # rotulo comecando com hifen
]


@pytest.mark.parametrize("email", CASOS_RECUSADOS)
def test_banco_recusa_email_fora_da_forma_normalizada(db, email):
    with pytest.raises(IntegrityError) as erro:
        _inserir(db, email)
    assert erro.value.orig.sqlstate == "23514"


@pytest.mark.parametrize("codigo", INVISIVEIS)
def test_banco_recusa_caractere_invisivel(db, codigo):
    with pytest.raises(IntegrityError) as erro:
        _inserir(db, "ana" + chr(codigo) + "@mdca.org")
    assert erro.value.orig.sqlstate == "23514"


def test_banco_aceita_forma_normalizada_e_recusa_duplicata(db):
    _inserir(db, "jose@mdca.org")
    with pytest.raises(IntegrityError) as erro:
        _inserir(db, "jose@mdca.org")
    assert erro.value.orig.sqlstate == "23505"


ENTRADAS_EQUIVALENTES = [
    "ana@mdca.org",
    "ANA@MDCA.ORG",
    " ana@mdca.org\t",
    "ana@" + "".join(chr(0xFF00 + ord(c) - 0x20) for c in "mdca") + ".org",
]


@pytest.mark.parametrize("entrada", ENTRADAS_EQUIVALENTES)
def test_saida_da_normalizacao_e_sempre_aceita_pelo_banco(db, entrada):
    """Round-trip: o que `normalizar_email` devolve tem que entrar no banco.
    É o teste que pegaria uma divergência de locale no Supabase."""
    from app.core.security import normalizar_email

    with db.begin_nested():
        _inserir(db, normalizar_email(entrada))


def test_entradas_equivalentes_colidem_no_banco(db):
    from app.core.security import normalizar_email

    _inserir(db, normalizar_email(ENTRADAS_EQUIVALENTES[0]))
    for entrada in ENTRADAS_EQUIVALENTES[1:]:
        with pytest.raises(IntegrityError) as erro:
            _inserir(db, normalizar_email(entrada))
        assert erro.value.orig.sqlstate == "23505"


@pytest.mark.parametrize(
    "email",
    [
        ".maria@mdca.org",  # ponto no comeco da parte local
        "maria.@mdca.org",  # ponto antes do arroba
        "maria..silva@mdca.org",  # ponto duplo
        "a" * 250 + "@mdca.org",  # acima de 254 caracteres
        "maria@" + "r" * 64 + ".org",  # rotulo acima de 63
        "maria@exemplo.123",  # TLD numerico? aceito pelo regex, mas...
    ],
)
def test_banco_recusa_formas_que_o_codigo_nunca_gera(db, email):
    with pytest.raises(IntegrityError) as erro:
        _inserir(db, email)
    assert erro.value.orig.sqlstate in ("23514", "22001")
