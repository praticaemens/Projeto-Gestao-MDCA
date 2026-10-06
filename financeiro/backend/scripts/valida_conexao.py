"""Confere a DATABASE_URL deste modulo SEM imprimir nenhum valor dela.

Uso, de dentro de financeiro/backend:

    python -m scripts.valida_conexao

Le a `.env` pelo `app.core.config` (o mesmo caminho da aplicacao), tenta
conectar e diz OK ou FALHOU — nunca o usuario, a senha, o host ou a
mensagem da excecao. Mensagem de erro do SQLAlchemy carrega os parametros
do comando e pedacos da URL; so o TIPO da excecao sai daqui.

Existe porque, em 2026-10-06, tudo que tocava o banco no servico do Render
dava 500 e nao havia como saber, de fora, se o problema era a credencial,
o privilegio ou a rede. Rodar isto da sua maquina testa a MESMA credencial
por outro caminho: se falhar aqui tambem, o problema e a credencial ou o
pooler, nao o Render.
"""

import sys


def main() -> int:
    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url

    from app.core.config import get_settings

    try:
        settings = get_settings()
    except Exception as erro:  # noqa: BLE001
        print(f"[FALHOU] configuracao invalida — {type(erro).__name__}")
        print("         (veja a mensagem acima; o validador nao a repete por conter valores)")
        return 2

    url = make_url(settings.database_url)
    usuario = url.username or ""
    falhas = 0

    def marca(ok: bool, texto: str) -> None:
        nonlocal falhas
        if not ok:
            falhas += 1
        print(f"[{'OK ' if ok else 'FALHOU'}] {texto}")

    # Forma da URL — tudo booleano, nenhum valor.
    marca(url.drivername == "postgresql+psycopg", "driver e postgresql+psycopg")
    marca(usuario.startswith("financeiro_app"), "usuario e a role deste modulo")
    local = (url.host or "") in {"127.0.0.1", "localhost", "::1"}
    if local:
        print("[OK ] banco local — checagens do pooler nao se aplicam")
    else:
        # Sem a isencao de localhost, rodar contra o banco local que o README
        # documenta sempre acusava uma FALHA e saia com codigo 1 mesmo com
        # tudo certo — o jeito mais rapido de ensinar o time a ignorar o
        # codigo de saida deste script.
        marca(
            "." in usuario,
            "usuario tem o sufixo do projeto (<role>.<project-ref>) — o pooler exige",
        )
    marca(
        "pooler.supabase.com" in (url.host or "") or local,
        "host e o Session pooler (ou o banco local)",
    )
    marca("sslmode" in str(url.query) or local, "sslmode presente")
    senha = url.password or ""
    marca(bool(senha), "senha presente na URL")
    marca(senha == senha.strip(), "senha sem espaco ou quebra de linha nas pontas")
    marca("<" not in senha and ">" not in senha, "senha nao e o placeholder <SENHA>")

    # Conexao de verdade.
    try:
        with create_engine(settings.database_url).connect() as conexao:
            atual = conexao.execute(text("SELECT current_user")).scalar()
            marca(True, "conexao estabelecida")
            marca(atual == "financeiro_app", f"conectou como financeiro_app (veio '{atual}')")
            for tabela in ("projeto", "ciclo", "usuario"):
                try:
                    conexao.execute(text(f"SELECT 1 FROM pessoas.{tabela} LIMIT 1"))
                    marca(True, f"le pessoas.{tabela}")
                except Exception as erro:  # noqa: BLE001
                    marca(False, f"le pessoas.{tabela} — {type(erro.__cause__ or erro).__name__}")
                    # Obrigatorio: no SQLAlchemy 2.x a primeira consulta abre
                    # transacao, e depois de um erro a conexao fica morta —
                    # as sondas seguintes falhariam por isso, nao por falta de
                    # GRANT, e o script passaria a mentir exatamente onde ele
                    # existe para dizer a verdade.
                    conexao.rollback()
    except Exception as erro:  # noqa: BLE001
        tipo = type(erro.__cause__ or erro).__name__
        marca(False, f"conexao — {tipo}")
        print()
        if tipo == "OperationalError":
            print("  OperationalError e credencial ou rede, nao privilegio. Nesta ordem:")
            print("   1. senha diferente da que esta na role (gere outra e rode")
            print("      ALTER ROLE financeiro_app WITH PASSWORD '<NOVA>' no SQL Editor);")
            print("   2. cache do pooler logo apos criar/trocar a role — some sozinho;")
            print("   3. host de Direct connection em vez do Session pooler (so IPv6).")
        elif tipo == "InsufficientPrivilege":
            print("  Falta GRANT. Do lado de pessoas, rode scripts/testa_privilegios.py.")

    print(f"\n{'TUDO OK' if not falhas else f'{falhas} FALHA(S)'}")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
