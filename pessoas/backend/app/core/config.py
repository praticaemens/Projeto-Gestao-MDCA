from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Config unica do backend — nunca ler variavel de ambiente direto em
    outro arquivo (padrao fixado em docs/PADROES_TECNICOS.md secao 1)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "local"
    database_url: str
    # Só o Alembic usa isto (migrations/env.py) — role com privilégio para
    # criar/alterar tabela. `database_url` (acima) é a role de runtime
    # (`pessoas_app`), que nunca tem CREATE no schema (plano.md 001 §5,
    # tarefas.md Fase -1). Sem valor aqui, cai de volta pra `database_url`
    # — útil localmente se algum dia as duas roles forem a mesma, mas em
    # Supabase as duas SEMPRE devem estar preenchidas e diferentes.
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


@lru_cache
def get_settings() -> Settings:
    return Settings()
