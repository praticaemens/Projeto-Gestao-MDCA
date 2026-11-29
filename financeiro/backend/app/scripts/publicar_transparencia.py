"""Entrada para o job diário de transparência financeira.

Agendamento de produção: 06:00 America/Sao_Paulo. O processo é idempotente;
se um rótulo público estiver ausente, sai com erro sem alterar snapshots.
"""

import logging

from app.core.db import SessionLocal
from app.services.transparencia import MapeamentoPublicoAusente, publicar_snapshots

logger = logging.getLogger("mdca.financeiro.transparencia")


def main() -> int:
    with SessionLocal() as db:
        try:
            resultado = publicar_snapshots(db)
        except MapeamentoPublicoAusente as erro:
            db.rollback()
            logger.error("publicação interrompida: categorias sem mapeamento: %s", sorted(erro.categorias))
            return 1
    logger.info(
        "transparência publicada: %s meses em %s",
        resultado["meses_processados"],
        resultado["publicado_em"].isoformat(),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
