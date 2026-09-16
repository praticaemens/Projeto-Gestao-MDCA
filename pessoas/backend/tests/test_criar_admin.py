import io
import sys

from sqlalchemy import select

from app.models import LogAuditoria, Usuario
from app.services import usuarios
from scripts import criar_admin


def test_recusa_sem_terminal_interativo(monkeypatch):
    monkeypatch.setattr(sys, "stdin", io.StringIO(""))
    assert criar_admin.main(["--nome", "Admin", "--email", "admin@exemplo.org"]) == 2


class _Terminal(io.StringIO):
    def isatty(self) -> bool:
        return True


def test_cria_admin_pelo_terminal(monkeypatch, db):
    monkeypatch.setattr(sys, "stdin", _Terminal(""))
    monkeypatch.setattr(
        criar_admin.getpass, "getpass", lambda _prompt: "senha-ficticia-forte"
    )
    assert criar_admin.main(["--nome", "Admin", "--email", "Admin@Exemplo.org"]) == 0

    usuario = db.query(Usuario).filter_by(email="admin@exemplo.org").one()
    assert usuario.ativo
    assert usuarios.contar_admins_ativos(db) == 1
    linhas = list(db.execute(select(LogAuditoria).order_by(LogAuditoria.id)).scalars())
    assert [linha.acao for linha in linhas] == ["criar", "conceder_papel"]
    assert all(linha.usuario_id is None for linha in linhas)


def test_nome_longo_nao_vaza_parametros_do_banco(monkeypatch, db, capsys):
    monkeypatch.setattr(sys, "stdin", _Terminal(""))
    monkeypatch.setattr(
        criar_admin.getpass, "getpass", lambda _prompt: "senha-ficticia-forte"
    )
    assert criar_admin.main(["--nome", "N" * 201, "--email", "n@exemplo.org"]) == 1
    saida = capsys.readouterr()
    assert "senha_hash" not in (saida.out + saida.err)
    assert "$2b$" not in (saida.out + saida.err)
    assert db.query(Usuario).count() == 0


def test_senhas_diferentes_nao_criam_nada(monkeypatch, db):
    respostas = iter(["senha-ficticia-forte", "outra-senha-ficticia"])
    monkeypatch.setattr(sys, "stdin", _Terminal(""))
    monkeypatch.setattr(criar_admin.getpass, "getpass", lambda _prompt: next(respostas))
    assert criar_admin.main(["--nome", "Admin", "--email", "admin@exemplo.org"]) == 1
    assert db.query(Usuario).count() == 0
