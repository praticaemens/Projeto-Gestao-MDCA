from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Caminho absoluto: `env_file=".env"` seria resolvido contra o cwd do
# processo, entao `pytest` ou `uvicorn` rodados da raiz do repositorio (em vez
# de backend/) nao achariam o arquivo e o erro seria um ValidationError
# confuso, nao "faltou configurar". No Cloud Run o arquivo nao existe e o
# pydantic-settings cai nas variaveis de ambiente normalmente.
ARQUIVO_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Config unica do backend — nunca ler variavel de ambiente direto em
    outro arquivo (padrao fixado em docs/PADROES_TECNICOS.md secao 1)."""

    model_config = SettingsConfigDict(env_file=ARQUIVO_ENV, extra="ignore")

    # Sem default de proposito. Um default "local" seria fail-open: esquecer
    # ENVIRONMENT no Cloud Run deixaria is_production falso e, com isso,
    # /docs e /redoc publicos em producao — expondo o formato dos dados de
    # crianca (constituicao secao 7, PADROES_TECNICOS.md secao 2).
    environment: Literal["local", "staging", "production"]

    database_url: str
    # So o Alembic usa isto (migrations/env.py) — role com privilegio para
    # criar/alterar tabela. `database_url` (acima) e a role de runtime
    # (`pessoas_app`), que nunca tem CREATE no schema (plano.md 001 secao 5,
    # tarefas.md Fase -1).
    database_url_migrations: str | None = None

    jwt_secret: str
    jwt_expires_minutes: int = 600
    cors_allowed_origins: str = ""

    @property
    def migrations_database_url(self) -> str:
        return self.database_url_migrations or self.database_url

    @property
    def cors_origins_list(self) -> list[str]:
        return [
            origem.strip()
            for origem in self.cors_allowed_origins.split(",")
            if origem.strip()
        ]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @model_validator(mode="after")
    def _validar_postura_de_seguranca(self) -> "Settings":
        # As duas credenciais colapsarem numa so anula todo o modelo de
        # privilegio: rodar a aplicacao com a role dona das tabelas faz os
        # REVOKE de RN01/RN14 deixarem de valer, sem nenhum sinal. E uma
        # "correcao" plausivel sob pressao (ver plano.md 001 secao 5), entao
        # e barrada aqui em vez de so proibida em prosa.
        if (
            self.database_url_migrations is not None
            and self.database_url_migrations == self.database_url
        ):
            raise ValueError(
                "DATABASE_URL e DATABASE_URL_MIGRATIONS nao podem ser iguais: "
                "a aplicacao rodaria com a role dona das tabelas e os REVOKE "
                "de RN01/RN14 deixariam de ter efeito."
            )

        if self.is_production:
            if not self.cors_origins_list:
                raise ValueError(
                    "CORS_ALLOWED_ORIGINS e obrigatorio em producao. Sem ele o "
                    "frontend falha de um jeito que parece backend fora do ar, "
                    "e a 'correcao' obvia sob pressao e liberar tudo."
                )
            if self.database_url_migrations is None:
                raise ValueError(
                    "DATABASE_URL_MIGRATIONS e obrigatorio em producao — sem ele "
                    "o Alembic cairia de volta na role de runtime."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
