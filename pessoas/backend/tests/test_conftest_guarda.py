"""O guarda-corpo do conftest e o que impede a suite de apagar a auditoria do
banco real. Cada URL aqui foi aceita pela versao anterior, que comparava
substrings."""

import pytest

from tests.conftest import _motivo_para_recusar

URLS_REMOTAS = [
    "postgresql+psycopg://u:p@db.abcdefgh.supabase.co:5432/postgres",
    "postgresql+psycopg://u:p@localhost.exemplo.invalid:5432/mdca",
    "postgresql+psycopg://u:p@postgres-prod.exemplo.invalid:5432/mdca",
    "postgresql+psycopg://u:p@remoto.invalid/mdca?application_name=x@localhost",
    "postgresql+psycopg://u:p@127.0.0.1:5432/mdca?hostaddr=192.0.2.2",
    "postgresql+psycopg://u:p@localhost:5432/mdca?host=remoto.invalid",
    "postgresql+psycopg://u:p@localhost:5432/mdca?service=producao",
    "postgresql+psycopg://u:p@aws-1-us-east-1.pooler.supabase.com:5432/postgres",
]


@pytest.mark.parametrize("url", URLS_REMOTAS)
def test_recusa_url_que_nao_e_local(url):
    assert _motivo_para_recusar("DATABASE_URL", url) is not None


@pytest.mark.parametrize(
    "url",
    [
        "postgresql+psycopg://u:p@127.0.0.1:54329/mdca_test",
        "postgresql+psycopg://u:p@localhost:5432/mdca",
    ],
)
def test_aceita_banco_local(url):
    assert _motivo_para_recusar("DATABASE_URL", url) is None


@pytest.mark.parametrize(
    "aplicacao, migracao",
    [
        (
            "postgresql+psycopg://pessoas_app:x@127.0.0.1:54329/mdca",
            "postgresql+psycopg://dono:x@127.0.0.1:54329/outro_banco",
        ),
        (
            "postgresql+psycopg://pessoas_app:x@127.0.0.1:54329/mdca",
            "postgresql+psycopg://dono:x@127.0.0.1:5432/mdca",
        ),
        (
            "postgresql+psycopg://pessoas_app:x@127.0.0.1:54329/mdca",
            "postgresql+psycopg://dono:x@localhost:54329/mdca",
        ),
    ],
)
def test_recusa_urls_de_bancos_diferentes(aplicacao, migracao):
    from tests.conftest import _mesmo_banco

    assert not _mesmo_banco(aplicacao, migracao)


def test_aceita_mesmo_banco_com_roles_diferentes():
    from tests.conftest import _mesmo_banco

    assert _mesmo_banco(
        "postgresql+psycopg://pessoas_app:x@127.0.0.1:54329/mdca",
        "postgresql+psycopg://dono:y@127.0.0.1:54329/mdca",
    )
