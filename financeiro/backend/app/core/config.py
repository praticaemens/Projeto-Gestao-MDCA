"""Configuracao por variavel de ambiente. Nunca `os.environ` espalhado pelo
codigo — um `Settings` so, igual ao modulo pessoas."""

import os
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from sqlalchemy.engine import make_url
from pydantic_settings import BaseSettings, SettingsConfigDict

ARQUIVO_ENV = Path(__file__).resolve().parents[2] / ".env"
IGNORAR_ARQUIVO_ENV = os.environ.get("MDCA_IGNORAR_ENV_FILE") == "1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=None if IGNORAR_ARQUIVO_ENV else ARQUIVO_ENV, extra="ignore"
    )

    # Sem default de proposito: um default "local" seria fail-open — esquecer
    # de definir em producao ligaria o /docs e afrouxaria o CORS.
    environment: Literal["local", "staging", "production"]

    database_url: str
    database_url_migrations: str | None = None

    cors_allowed_origins: str = ""

    # O MESMO valor do serviço de pessoas: é ele que emite o token, e este
    # módulo só valida (CONTRATO-PROJETO-CICLO.md, ampliação de 2026-10-06).
    #
    # Opcional, ao contrário do módulo pessoas, e de propósito: se fosse
    # obrigatório, o serviço no Render nem subiria enquanto a variável não
    # existisse — e aí `/saude` cairia, o health check falharia e o deploy
    # seria revertido, com erro que não menciona JWT. Assim o serviço sobe,
    # `/saude` responde, e quem tenta autenticar recebe um 503 que nomeia
    # exatamente a variável que falta. Falha fechada, e diagnosticável.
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
        # Trava contra o erro mais facil de cometer aqui: copiar o `.env` do
        # modulo pessoas inteiro, porque o JWT_SECRET esta nele. O
        # `DATABASE_URL` de la conecta como `pessoas_app`, que tem ESCRITA em
        # crianca, familia e atendimento; e o `DATABASE_URL_MIGRATIONS` e a
        # role DONA de todas as tabelas de `pessoas` — com ela, uma falha
        # neste servico le `senha_hash` e altera `log_auditoria`, que a RN14
        # diz que ninguem pode.
        #
        # A migration 0007 do modulo pessoas existe exatamente para este
        # servico NAO ter esse poder (GRANT por coluna, somente leitura,
        # `senha_hash` de fora). Copiar o `.env` entregaria o que ela nega.
        #
        # O JWT_SECRET e o UNICO valor compartilhado entre os dois modulos.
        for variavel, url in (
            ("DATABASE_URL", self.database_url),
            ("DATABASE_URL_MIGRATIONS", self.database_url_migrations),
        ):
            if not url:
                continue
            try:
                analisada = make_url(url)
            except Exception as erro:  # noqa: BLE001
                # `ArgumentError` do SQLAlchemy NAO e subclasse de ValueError,
                # entao o pydantic nao o converte em ValidationError: um erro
                # de digitacao na URL matava o processo com traceback cru na
                # importacao, em vez da mensagem guiada que este validador
                # existe para dar.
                raise ValueError(f"{variavel} nao e uma URL de conexao valida.") from erro
            usuario = analisada.username or ""
            if usuario.startswith("pessoas_") or usuario == "pessoas":
                raise ValueError(
                    f"{variavel} conecta como '{usuario}', que e role do modulo pessoas. "
                    "Este modulo usa `financeiro_app`. Copiar o .env de pessoas para ca "
                    "anula a separacao de privilegio da migration 0007 — ver "
                    "../../CONTRATO-PROJETO-CICLO.md."
                )

        if self.database_url_migrations and self.database_url == self.database_url_migrations:
            # Rodar a aplicacao com a role dona das tabelas anula a separacao
            # de privilegio: uma falha na aplicacao passa a poder apagar
            # tabela, nao so ler dado.
            raise ValueError(
                "DATABASE_URL e DATABASE_URL_MIGRATIONS nao podem ser iguais: "
                "sao roles diferentes, com privilegios diferentes."
            )
        if self.is_production and not self.cors_origins_list:
            raise ValueError(
                "CORS_ALLOWED_ORIGINS e obrigatorio em producao. Sem ele o frontend "
                "falha de um jeito que parece backend fora do ar, e a 'correcao' "
                "obvia sob pressao e liberar tudo."
            )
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
