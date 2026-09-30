import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from sqlalchemy.engine import make_url
from pydantic_settings import BaseSettings, SettingsConfigDict

# Caminho absoluto: `env_file=".env"` seria resolvido contra o cwd do
# processo, entao `pytest` ou `uvicorn` rodados da raiz do repositorio (em vez
# de backend/) nao achariam o arquivo e o erro seria um ValidationError
# confuso, nao "faltou configurar". No Cloud Run o arquivo nao existe e o
# pydantic-settings cai nas variaveis de ambiente normalmente.
ARQUIVO_ENV = Path(__file__).resolve().parents[2] / ".env"

# A suite de testes liga isto (tests/conftest.py) para que nenhuma variavel
# nao exportada caia no .env de desenvolvimento — que aponta para o Supabase
# e um dia tera segredos de R2.
IGNORAR_ARQUIVO_ENV = os.environ.get("MDCA_IGNORAR_ENV_FILE") == "1"


class Settings(BaseSettings):
    """Config unica do backend — nunca ler variavel de ambiente direto em
    outro arquivo (padrao fixado em docs/PADROES_TECNICOS.md secao 1)."""

    model_config = SettingsConfigDict(
        env_file=None if IGNORAR_ARQUIVO_ENV else ARQUIVO_ENV, extra="ignore"
    )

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

    # Pool pequeno de proposito: o plano Free do Supabase tem 60 conexoes no
    # total (~13 ja usadas pelo proprio Supabase), divididas com o modulo
    # financeiro. O padrao do SQLAlchemy (5 + 10 de overflow) por instancia
    # do Cloud Run esgota isso com 3 instancias. PADROES_TECNICOS.md secao 6.
    db_pool_size: int = Field(default=2, ge=1, le=20)
    db_max_overflow: int = Field(default=3, ge=0, le=20)

    jwt_secret: str
    jwt_expires_minutes: int = 600
    cors_allowed_origins: str = ""

    # Rate limit de login (plano.md 001 secao 2.8/4). Sao configuracao, e nao
    # constante de codigo, para ajustar sob ataque sem migration nem deploy de
    # codigo. Os numeros vieram da 3a rodada de revisao adversarial: 6 por
    # e-mail (folga para erro de digitacao, teto baixo para forca bruta) e 30
    # por IP (alto o bastante para nao travar uma equipe inteira na mesma
    # rede, baixo o bastante para barrar password spraying agora que o IP e
    # validado de verdade — ver o middleware de um salto em app/main.py).
    login_limite_por_email: int = Field(default=6, ge=1)
    login_limite_por_ip: int = Field(default=30, ge=1)
    login_janela_segundos: int = Field(default=600, ge=60)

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
        # Comparacao por componentes, nao por string: `.../mdca?user=dono` e
        # texto diferente de `.../mdca`, mas conecta como a role DONA das
        # tabelas — exatamente a "correcao plausivel sob pressao" que este
        # validador existe para barrar (achado em revisao adversarial).
        if self.database_url_migrations is not None and _mesma_conexao(
            self.database_url, self.database_url_migrations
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


def _mesma_conexao(uma: str, outra: str) -> bool:
    a, b = make_url(uma), make_url(outra)

    def identidade(url):
        return (
            url.host,
            url.port,
            url.query.get("dbname", url.database),
            url.query.get("user", url.username),
        )

    return identidade(a) == identidade(b)


@lru_cache
def get_settings() -> Settings:
    return Settings()
