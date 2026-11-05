"""Configuracao por variavel de ambiente. Um `Settings` so, nunca
`os.environ` espalhado pelo codigo."""

import os
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

ARQUIVO_ENV = Path(__file__).resolve().parents[2] / ".env"
IGNORAR_ARQUIVO_ENV = os.environ.get("MDCA_IGNORAR_ENV_FILE") == "1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=None if IGNORAR_ARQUIVO_ENV else ARQUIVO_ENV, extra="ignore"
    )

    # Sem default: um default "local" seria fail-open em producao (/docs
    # ligado, CORS frouxo).
    environment: Literal["local", "staging", "production"]

    database_url: str
    database_url_migrations: str | None = None

    cors_allowed_origins: str = ""

    # O MESMO valor do servico de pessoas, que emite o token; aqui so se
    # valida. Opcional para o servico subir e `/saude` responder mesmo sem
    # ela — quem tenta autenticar recebe 503 nomeando a variavel.
    jwt_secret: str | None = None

    # O banco Free tem 60 conexoes para os DOIS modulos.
    db_pool_size: int = Field(default=2, ge=1, le=20)
    db_max_overflow: int = Field(default=3, ge=0, le=20)

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_allowed_origins.split(",") if o.strip()]

    @model_validator(mode="after")
    def _conferir(self) -> "Settings":
        # Trava contra copiar o `.env` de pessoas inteiro por causa do
        # JWT_SECRET: as URLs de la conectam como roles com escrita em dado de
        # crianca, ou como a dona de todas as tabelas de `pessoas` — o que a
        # migration 0007 de pessoas existe para este servico nao ter.
        for variavel, url in (
            ("DATABASE_URL", self.database_url),
            ("DATABASE_URL_MIGRATIONS", self.database_url_migrations),
        ):
            if not url:
                continue
            try:
                analisada = make_url(url)
            except Exception as erro:  # noqa: BLE001
                # `ArgumentError` nao e ValueError: sem isto, URL mal digitada
                # matava o processo com traceback cru.
                raise ValueError(f"{variavel} nao e uma URL de conexao valida.") from erro
            usuario = analisada.username or ""
            if usuario.startswith("pessoas_") or usuario == "pessoas":
                raise ValueError(
                    f"{variavel} conecta como '{usuario}', que e role do modulo pessoas. "
                    "Este modulo usa `financeiro_app` — ver ../../CONTRATO-PROJETO-CICLO.md."
                )

        if self.database_url_migrations and self.database_url == self.database_url_migrations:
            raise ValueError(
                "DATABASE_URL e DATABASE_URL_MIGRATIONS nao podem ser iguais: "
                "sao roles diferentes, com privilegios diferentes."
            )
        if self.is_production and not self.cors_origins_list:
            raise ValueError("CORS_ALLOWED_ORIGINS e obrigatorio em producao.")
        return self

    @property
    def migrations_database_url(self) -> str:
        if not self.database_url_migrations:
            raise RuntimeError("DATABASE_URL_MIGRATIONS nao definida.")
        return self.database_url_migrations


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings
