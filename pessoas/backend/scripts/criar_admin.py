"""Cria o PRIMEIRO admin do sistema (bootstrap — tarefas.md 001, Fase 6).

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m scripts.criar_admin --nome "Nome Completo" --email pessoa@exemplo.org

- Conecta com DATABASE_URL (pessoas_app). A role de runtime ja pode inserir
  em usuario, usuario_papel e log_auditoria; a credencial de migration nao e
  necessaria e nao deve ser usada.
- A senha e pedida no terminal, duas vezes, sem eco. Nunca por argumento
  (fica no historico do shell) nem por pipe.
- Recusa se ja existir admin ativo. Tambem e o caminho de recuperacao se,
  por fora do sistema, todos os admins ficarem inativos.
- Registra em log_auditoria com usuario_id NULL e origem "bootstrap_cli".
"""

import argparse
import getpass
import sys

from sqlalchemy.exc import SQLAlchemyError


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--nome", required=True)
    parser.add_argument("--email", required=True)
    args = parser.parse_args(argv)

    if not sys.stdin.isatty():
        print(
            "Recusado: rode num terminal interativo — a senha nunca vem de pipe ou arquivo.",
            file=sys.stderr,
        )
        return 2

    senha = getpass.getpass("Senha do admin: ")
    if senha != getpass.getpass("Repita a senha: "):
        print("As senhas nao conferem. Nada foi criado.", file=sys.stderr)
        return 1

    from app.core.db import SessionLocal
    from app.core.security import EmailInvalido, SenhaInvalida
    from app.services import usuarios

    with SessionLocal() as db:
        try:
            usuario = usuarios.criar_primeiro_admin(
                db, nome=args.nome, email=args.email, senha=senha
            )
            usuario_id = usuario.id
            db.commit()
        except (
            usuarios.ErroUsuario,
            usuarios.OperacaoConcorrente,
            EmailInvalido,
            SenhaInvalida,
        ) as erro:
            db.rollback()
            print(f"Nada foi criado: {erro}", file=sys.stderr)
            return 1
        except SQLAlchemyError as erro:
            # Mensagem neutra de proposito: o texto de um erro do SQLAlchemy
            # pode carregar os parametros do comando (senha_hash, nome,
            # e-mail). So o tipo do erro vai para a tela.
            db.rollback()
            print(
                f"Nada foi criado: o banco recusou a operacao ({type(erro).__name__}).",
                file=sys.stderr,
            )
            return 1

    print(f"Admin criado (id={usuario_id}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
