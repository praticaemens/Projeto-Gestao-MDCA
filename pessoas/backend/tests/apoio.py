"""Apoio dos testes de corrida: roda uma operacao numa segunda sessao, em
outra thread, para que a primeira possa segurar a transacao aberta."""

import threading
from collections.abc import Callable
from typing import Any

from app.services import usuarios


def rodar_em_thread(operacao: Callable[[Any], Any]) -> tuple[threading.Thread, dict]:
    resultado: dict[str, Any] = {}

    def alvo() -> None:
        from app.core.db import SessionLocal

        with SessionLocal() as sessao:
            try:
                resultado["valor"] = operacao(sessao)
                sessao.commit()
                resultado["estado"] = "ok"
            except usuarios.UltimoAdminAtivo:
                sessao.rollback()
                resultado["estado"] = "barrada"
            except usuarios.JaExisteAdminAtivo:
                sessao.rollback()
                resultado["estado"] = "ja_existe"
            except Exception as erro:  # noqa: BLE001 — o teste inspeciona
                sessao.rollback()
                resultado["estado"] = "erro"
                resultado["erro"] = erro

    thread = threading.Thread(target=alvo)
    thread.start()
    return thread, resultado
