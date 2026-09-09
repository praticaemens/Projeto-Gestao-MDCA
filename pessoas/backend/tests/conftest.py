"""Guarda-corpo de teste: nunca rodar a suite contra um banco remoto.

Motivo concreto (achado em revisao adversarial, antes de existir qualquer
teste): o `.env` de desenvolvimento aponta para o Supabase compartilhado, e
`app/core/db.py` cria o engine no import. Sem esta checagem, o primeiro
`pytest` da Fase 3 rodaria contra o banco real.

O dano nao seria reversivel pela propria suite: os testes obrigatorios de
auditoria (PADROES_TECNICOS.md secao 7) escrevem em `log_auditoria`, e
`pessoas_app` nao tem DELETE nessa tabela — de proposito, e por RN14. Lixo de
teste entraria de forma permanente na tabela que a constituicao manda reter
por 20 anos, sem teardown possivel.

Para rodar a suite: aponte DATABASE_URL para um Postgres local (o
docker-compose da raiz) antes de chamar pytest.
"""

import os

import pytest

HOSTS_LOCAIS = ("localhost", "127.0.0.1", "::1", "postgres", "db")


def _e_local(url: str) -> bool:
    return any(f"@{host}" in url or f"@{host}:" in url for host in HOSTS_LOCAIS)


def pytest_configure(config: pytest.Config) -> None:
    url = os.environ.get("DATABASE_URL")

    if url is None:
        # Sem env var explicita, o Settings leria o .env de desenvolvimento —
        # que aponta para o Supabase. Exigir a variavel torna a escolha
        # consciente, em vez de herdada por acidente.
        pytest.exit(
            "DATABASE_URL nao definida. A suite exige um banco de teste local "
            "explicito (ex.: o Postgres do docker-compose da raiz) — ela nunca "
            "deve herdar o .env de desenvolvimento, que aponta para o Supabase "
            "compartilhado. Ver tests/conftest.py.",
            returncode=2,
        )

    if not _e_local(url):
        pytest.exit(
            "DATABASE_URL aponta para um host remoto. A suite so roda contra "
            "banco local: os testes de auditoria escrevem em log_auditoria, e "
            "pessoas_app nao tem DELETE nessa tabela (RN14) — nao ha teardown "
            "possivel. Ver tests/conftest.py.",
            returncode=2,
        )
