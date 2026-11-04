"""Encerra os ciclos cuja data final ja passou (US-06).

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.encerra_ciclos_vencidos            # encerra e commita
    python -m scripts.encerra_ciclos_vencidos --simular  # so lista, ROLLBACK

- Conecta com DATABASE_URL (pessoas_app): a role de runtime ja pode fazer
  UPDATE em `ciclo.status` e INSERT em `log_auditoria`. A credencial de
  migration nao e necessaria e nao deve ser usada — o script confere
  `SELECT current_user` e sai com 1, sem encerrar nada, se nao for
  `pessoas_app`.
- "Hoje" e a data no fuso da MDCA, pelo relogio do banco
  (`services/projetos.py::hoje_na_operacao`), entao rodar de madrugada em
  UTC nao encerra um ciclo um dia antes.
- Idempotente: rodar duas vezes no mesmo dia nao encerra nada na segunda.
  Roda todo dia pelo workflow `.github/workflows/pessoas-encerra-ciclos.yml`.
"""

import argparse
import sys

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

# Unica role com que este script aceita rodar (revisao do PR #12, D-12-3):
# o workflow roda com ENVIRONMENT=staging contra o banco de producao, entao
# a guarda de `app/core/config.py` contra a role dona nao e avaliada. Se
# alguem colar no segredo a URL do `postgres` "para destravar", o script
# para aqui, antes de qualquer UPDATE.
ROLE_ESPERADA = "pessoas_app"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--simular", action="store_true", help="mostra o que encerraria e desfaz"
    )
    args = parser.parse_args(argv)

    from app.core.db import SessionLocal
    from app.services import projetos

    with SessionLocal() as db:
        try:
            role = db.scalar(text("SELECT current_user"))
            if role != ROLE_ESPERADA:
                db.rollback()
                # So o nome da role: nunca a URL, que carrega a senha.
                print(
                    f"Nada foi encerrado: a conexao e da role '{role}', e este script "
                    f"so roda como '{ROLE_ESPERADA}'.",
                    file=sys.stderr,
                )
                return 1
            hoje = projetos.hoje_na_operacao(db)
            encerrados = projetos.encerrar_ciclos_vencidos(db, hoje=hoje)
            if args.simular:
                db.rollback()
            else:
                db.commit()
        except SQLAlchemyError as erro:
            # So o tipo: o texto do erro pode carregar parametros do comando.
            db.rollback()
            print(
                f"Nada foi encerrado: o banco recusou a operacao ({type(erro).__name__}).",
                file=sys.stderr,
            )
            return 1

    verbo = "encerraria" if args.simular else "encerrou"
    ids = ", ".join(str(i) for i in encerrados) or "nenhum"
    print(f"{hoje.isoformat()}: {verbo} {len(encerrados)} ciclo(s): {ids}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
