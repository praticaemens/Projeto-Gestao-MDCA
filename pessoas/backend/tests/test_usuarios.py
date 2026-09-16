import threading

import pytest
from sqlalchemy import func, select, text, update

from app.models import LogAuditoria, Papel, Usuario, usuario_papel
from app.services import usuarios

SENHA = "senha-ficticia-forte"


def _primeiro_admin(db, email="admin@exemplo.org") -> int:
    usuario = usuarios.criar_primeiro_admin(
        db, nome="Admin Ficticio", email=email, senha=SENHA
    )
    usuario_id = usuario.id
    db.commit()
    return usuario_id


def _segundo_admin(db, autor_id: int, email="admin2@exemplo.org") -> int:
    usuario = usuarios.criar_usuario(
        db, autor_id=autor_id, nome="Outro Admin", email=email, senha=SENHA
    )
    usuarios.conceder_papel(
        db, autor_id=autor_id, usuario_id=usuario.id, papel_codigo="admin"
    )
    usuario_id = usuario.id
    db.commit()
    return usuario_id


def _auditoria(db) -> list[LogAuditoria]:
    return list(db.execute(select(LogAuditoria).order_by(LogAuditoria.id)).scalars())


def test_bootstrap_cria_admin_normalizado_e_audita_sem_autor(db):
    admin_id = _primeiro_admin(db, email="  Admin@Exemplo.ORG ")

    assert db.get(Usuario, admin_id).email == "admin@exemplo.org"
    assert usuarios.contar_admins_ativos(db) == 1

    linhas = _auditoria(db)
    assert [linha.acao for linha in linhas] == ["criar", "conceder_papel"]
    assert all(linha.usuario_id is None for linha in linhas)
    assert linhas[0].detalhes_json["origem"] == "bootstrap_cli"
    assert "senha_hash" not in linhas[0].detalhes_json


def test_bootstrap_recusa_quando_ja_existe_admin_ativo(db):
    _primeiro_admin(db)
    with pytest.raises(usuarios.JaExisteAdminAtivo):
        usuarios.criar_primeiro_admin(
            db, nome="Outro", email="outro@exemplo.org", senha=SENHA
        )


def test_email_duplicado_por_variacao_e_recusado(db):
    admin_id = _primeiro_admin(db)
    with pytest.raises(usuarios.EmailJaCadastrado):
        usuarios.criar_usuario(
            db,
            autor_id=admin_id,
            nome="Copia",
            email="ADMIN@exemplo.org\t",
            senha=SENHA,
        )


def test_conceder_papel_e_idempotente_e_audita_uma_vez(db):
    admin_id = _primeiro_admin(db)
    antes = len(_auditoria(db))
    assert (
        usuarios.conceder_papel(
            db, autor_id=admin_id, usuario_id=admin_id, papel_codigo="admin"
        )
        is False
    )
    db.commit()
    assert len(_auditoria(db)) == antes


def test_papel_inexistente(db):
    admin_id = _primeiro_admin(db)
    with pytest.raises(usuarios.PapelInexistente):
        usuarios.conceder_papel(
            db, autor_id=admin_id, usuario_id=admin_id, papel_codigo="voluntario"
        )


def test_revogar_papel_do_ultimo_admin_e_recusado(db):
    admin_id = _primeiro_admin(db)
    with pytest.raises(usuarios.UltimoAdminAtivo):
        usuarios.revogar_papel(
            db, autor_id=admin_id, usuario_id=admin_id, papel_codigo="admin"
        )


def test_desativar_ultimo_admin_e_recusado(db):
    admin_id = _primeiro_admin(db)
    with pytest.raises(usuarios.UltimoAdminAtivo):
        usuarios.definir_ativo(db, autor_id=admin_id, usuario_id=admin_id, ativo=False)


def test_com_dois_admins_um_pode_sair_e_fica_auditado(db):
    admin_id = _primeiro_admin(db)
    outro_id = _segundo_admin(db, admin_id)

    assert usuarios.definir_ativo(
        db, autor_id=admin_id, usuario_id=outro_id, ativo=False
    )
    db.commit()

    assert usuarios.contar_admins_ativos(db) == 1
    ultima = _auditoria(db)[-1]
    assert (ultima.acao, ultima.usuario_id, ultima.entidade_id) == (
        "revogar_acesso",
        admin_id,
        outro_id,
    )


def test_revogacoes_simultaneas_nao_deixam_o_sistema_sem_admin(banco_limpo):
    """Dois admins revogando um ao outro ao mesmo tempo. Sem a trava, cada um
    ve "ainda sobra outro" e os dois saem."""
    from app.core.db import SessionLocal

    with SessionLocal() as preparo:
        admin_a = _primeiro_admin(preparo, email="a@exemplo.org")
        admin_b = _segundo_admin(preparo, admin_a, email="b@exemplo.org")

    primeira, segunda = SessionLocal(), SessionLocal()
    resultado: dict[str, str] = {}

    def revogacao_da_segunda_sessao():
        try:
            usuarios.revogar_papel(
                segunda, autor_id=admin_a, usuario_id=admin_b, papel_codigo="admin"
            )
            segunda.commit()
            resultado["segunda"] = "revogou"
        except usuarios.UltimoAdminAtivo:
            segunda.rollback()
            resultado["segunda"] = "barrada"

    try:
        # A primeira revoga e segura a transacao aberta (com a trava).
        assert usuarios.revogar_papel(
            primeira, autor_id=admin_b, usuario_id=admin_a, papel_codigo="admin"
        )
        thread = threading.Thread(target=revogacao_da_segunda_sessao)
        thread.start()
        thread.join(timeout=1.5)
        assert thread.is_alive(), "a segunda revogacao deveria estar esperando a trava"

        primeira.commit()
        thread.join(timeout=15)
        assert not thread.is_alive()
        assert resultado["segunda"] == "barrada"
    finally:
        primeira.close()
        segunda.close()

    with SessionLocal() as conferencia:
        assert usuarios.contar_admins_ativos(conferencia) == 1


def test_atualizado_em_so_muda_quando_algo_muda(db):
    admin_id = _primeiro_admin(db)

    def carimbo():
        valor = db.scalar(select(Usuario.atualizado_em).where(Usuario.id == admin_id))
        db.commit()
        return valor

    inicial = carimbo()
    db.execute(
        update(Usuario).where(Usuario.id == admin_id).values(nome="Admin Ficticio")
    )
    db.commit()
    assert carimbo() == inicial

    db.execute(update(Usuario).where(Usuario.id == admin_id).values(nome="Nome Novo"))
    db.commit()
    assert carimbo() > inicial


def test_nome_longo_demais_e_recusado_antes_do_banco(db):
    """Sem isto o banco recusa com DataError, cuja mensagem carrega o
    senha_hash e o e-mail para o log."""
    admin_id = _primeiro_admin(db)
    with pytest.raises(usuarios.ErroUsuario):
        usuarios.criar_usuario(
            db, autor_id=admin_id, nome="N" * 201, email="n@exemplo.org", senha=SENHA
        )


def test_email_duplicado_por_dominio_equivalente_e_recusado(db):
    admin_id = _primeiro_admin(db, email="admin@exemplo.org")
    with pytest.raises(usuarios.EmailJaCadastrado):
        usuarios.criar_usuario(
            db,
            autor_id=admin_id,
            nome="Copia",
            email="ADMIN@exemplo" + chr(0x3002) + "org",  # ponto ideografico
            senha=SENHA,
        )


def test_trava_recusa_transacao_em_repeatable_read(banco_limpo):
    from app.core.db import SessionLocal

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
    with SessionLocal() as sessao:
        sessao.connection(execution_options={"isolation_level": "REPEATABLE READ"})
        with pytest.raises(RuntimeError, match="READ COMMITTED"):
            usuarios.definir_ativo(
                sessao, autor_id=admin_id, usuario_id=admin_id, ativo=False
            )


def test_trava_recusa_conexao_em_autocommit(banco_limpo):
    from app.core.db import SessionLocal

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
    with SessionLocal() as sessao:
        sessao.connection(execution_options={"isolation_level": "AUTOCOMMIT"})
        with pytest.raises(RuntimeError, match="AUTOCOMMIT"):
            usuarios.definir_ativo(
                sessao, autor_id=admin_id, usuario_id=admin_id, ativo=False
            )


def _dois_admins():
    from app.core.db import SessionLocal

    with SessionLocal() as preparo:
        primeiro = _primeiro_admin(preparo, email="a@exemplo.org")
        segundo = _segundo_admin(preparo, primeiro, email="b@exemplo.org")
    return primeiro, segundo


@pytest.mark.parametrize(
    "operacao_1, operacao_2",
    [
        ("desativar", "desativar"),
        ("revogar", "desativar"),
        ("desativar", "revogar"),
    ],
)
def test_corridas_entre_desativar_e_revogar_nao_zeram_os_admins(
    banco_limpo, operacao_1, operacao_2
):
    """Sem a trava em AMBAS as operacoes, cada uma ve "ainda sobra outro" e o
    sistema fica sem admin."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    admin_a, admin_b = _dois_admins()

    def executar(sessao, operacao, alvo, autor):
        if operacao == "desativar":
            return usuarios.definir_ativo(
                sessao, autor_id=autor, usuario_id=alvo, ativo=False
            )
        return usuarios.revogar_papel(
            sessao, autor_id=autor, usuario_id=alvo, papel_codigo="admin"
        )

    primeira = SessionLocal()
    try:
        assert executar(primeira, operacao_1, admin_a, admin_b)
        thread, resultado = rodar_em_thread(
            lambda sessao: executar(sessao, operacao_2, admin_b, admin_a)
        )
        thread.join(timeout=1.5)
        assert thread.is_alive(), "a segunda operacao deveria esperar a trava"
        primeira.commit()
        thread.join(timeout=15)
        assert not thread.is_alive()
        assert resultado["estado"] == "barrada", resultado
    finally:
        primeira.close()

    with SessionLocal() as conferencia:
        assert usuarios.contar_admins_ativos(conferencia) == 1


def test_revogacao_de_acesso_nao_se_perde_contra_reativacao(banco_limpo):
    """A revogacao precisa esperar a reativacao terminar e entao revogar de
    verdade — antes ela respondia "sem mudanca" e a pessoa ficava ativa."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
        pessoa = usuarios.criar_usuario(
            preparo,
            autor_id=admin_id,
            nome="Educadora Ficticia",
            email="educadora@exemplo.org",
            senha=SENHA,
        )
        pessoa_id = pessoa.id
        preparo.commit()
        usuarios.definir_ativo(
            preparo, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
        )
        preparo.commit()

    primeira = SessionLocal()
    try:
        assert usuarios.definir_ativo(
            primeira, autor_id=admin_id, usuario_id=pessoa_id, ativo=True
        )
        thread, resultado = rodar_em_thread(
            lambda sessao: usuarios.definir_ativo(
                sessao, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
            )
        )
        thread.join(timeout=1.5)
        assert thread.is_alive(), "a revogacao deveria esperar o lock da linha"
        primeira.commit()
        thread.join(timeout=15)
        assert resultado["estado"] == "ok" and resultado["valor"] is True, resultado
    finally:
        primeira.close()

    with SessionLocal() as conferencia:
        assert conferencia.get(Usuario, pessoa_id).ativo is False
        acoes = [linha.acao for linha in _auditoria(conferencia)]
        assert acoes.count("revogar_acesso") == 2


def test_bootstraps_simultaneos_criam_um_admin_so(banco_limpo):
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    primeira = SessionLocal()
    try:
        usuarios.criar_primeiro_admin(
            primeira, nome="Admin Um", email="um@exemplo.org", senha=SENHA
        )
        thread, resultado = rodar_em_thread(
            lambda sessao: usuarios.criar_primeiro_admin(
                sessao, nome="Admin Dois", email="dois@exemplo.org", senha=SENHA
            )
        )
        thread.join(timeout=2.0)
        assert thread.is_alive(), "o segundo bootstrap deveria esperar a trava"
        primeira.commit()
        thread.join(timeout=20)
        assert resultado["estado"] == "ja_existe", resultado
    finally:
        primeira.close()

    with SessionLocal() as conferencia:
        assert usuarios.contar_admins_ativos(conferencia) == 1


def test_revogacao_nao_se_perde_com_usuario_ja_carregado_na_sessao(banco_limpo):
    """Cobre o `populate_existing`: numa rota, a sessao carrega o usuario para
    autorizar ANTES de chamar o servico. Sem reler depois da trava, a
    revogacao some quando outra sessao mexeu no meio."""
    from app.core.db import SessionLocal

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
        pessoa = usuarios.criar_usuario(
            preparo,
            autor_id=admin_id,
            nome="Educadora Ficticia",
            email="educadora@exemplo.org",
            senha=SENHA,
        )
        pessoa_id = pessoa.id
        preparo.commit()
        usuarios.definir_ativo(
            preparo, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
        )
        preparo.commit()

    with SessionLocal() as sessao:
        # A sessao ve a pessoa inativa e guarda isso na memoria.
        assert sessao.get(Usuario, pessoa_id).ativo is False
        with SessionLocal() as outra:
            usuarios.definir_ativo(
                outra, autor_id=admin_id, usuario_id=pessoa_id, ativo=True
            )
            outra.commit()
        # Agora a pessoa esta ativa no banco. Revogar tem que revogar.
        assert usuarios.definir_ativo(
            sessao, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
        )
        sessao.commit()

    with SessionLocal() as conferencia:
        assert conferencia.get(Usuario, pessoa_id).ativo is False


def test_alteracao_pendente_no_mesmo_usuario_nao_e_descartada(db):
    """Cobre o `db.flush()` antes da releitura: uma rota que mude nome e
    `ativo` na mesma requisicao perderia o nome."""
    admin_id = _primeiro_admin(db)
    pessoa = usuarios.criar_usuario(
        db, autor_id=admin_id, nome="Nome Antigo", email="p@exemplo.org", senha=SENHA
    )
    pessoa_id = pessoa.id
    db.commit()

    pessoa.nome = "Nome Novo"
    assert usuarios.definir_ativo(
        db, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
    )
    db.commit()

    assert db.get(Usuario, pessoa_id).nome == "Nome Novo"


def test_email_duplicado_em_corrida_nao_quebra_a_sessao(db):
    """Cobre o INSERT ... ON CONFLICT: a checagem previa nao protege de duas
    criacoes simultaneas. Depois do erro, a sessao tem que continuar viva —
    se nao, um rollback soltaria a trava dentro do bootstrap."""
    from app.core.db import SessionLocal

    admin_id = _primeiro_admin(db)
    with SessionLocal() as outra:
        usuarios.criar_usuario(
            outra,
            autor_id=admin_id,
            nome="Chegou Primeiro",
            email="disputado@exemplo.org",
            senha=SENHA,
        )
        outra.commit()

    with pytest.raises(usuarios.EmailJaCadastrado):
        usuarios.criar_usuario(
            db,
            autor_id=admin_id,
            nome="Chegou Depois",
            email="disputado@exemplo.org",
            senha=SENHA,
        )

    # Sessao utilizavel depois do erro:
    usuarios.criar_usuario(
        db,
        autor_id=admin_id,
        nome="Outra Pessoa",
        email="outra@exemplo.org",
        senha=SENHA,
    )
    db.commit()


def test_espera_pela_trava_tem_teto(banco_limpo, monkeypatch):
    """Cobre o `lock_timeout`: qualquer sessao do banco — inclusive a role de
    backup — consegue segurar a trava. Sem teto, a revogacao fica pendurada."""
    from app.core.db import SessionLocal

    monkeypatch.setattr(usuarios, "LOCK_TIMEOUT", "200ms")
    with SessionLocal() as preparo:
        admin_a = _primeiro_admin(preparo, email="a@exemplo.org")
        admin_b = _segundo_admin(preparo, admin_a, email="b@exemplo.org")

    segurando = SessionLocal()
    try:
        usuarios.definir_ativo(
            segurando, autor_id=admin_a, usuario_id=admin_b, ativo=False
        )  # segura a trava, sem commitar
        with SessionLocal() as tentando, pytest.raises(usuarios.OperacaoConcorrente):
            usuarios.definir_ativo(
                tentando, autor_id=admin_b, usuario_id=admin_a, ativo=False
            )
    finally:
        segurando.rollback()
        segurando.close()


def test_bootstrap_nao_cria_admin_sem_autor_correndo_com_reativacao(banco_limpo):
    """Cobre a ordem de aquisicao: a reativacao tambem pega a trava. Sem isso,
    o bootstrap contava os admins antes de a reativacao commitar e criava um
    admin 'sem autor' com o sistema ja tendo admin."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
    # Inativa por fora (o servico proibe desativar o ultimo admin).
    with SessionLocal() as preparo:
        preparo.execute(
            update(Usuario).where(Usuario.id == admin_id).values(ativo=False)
        )
        preparo.commit()

    reativando = SessionLocal()
    try:
        assert usuarios.definir_ativo(
            reativando, autor_id=admin_id, usuario_id=admin_id, ativo=True
        )
        thread, resultado = rodar_em_thread(
            lambda sessao: usuarios.criar_primeiro_admin(
                sessao, nome="Admin Novo", email="novo@exemplo.org", senha=SENHA
            )
        )
        thread.join(timeout=1.5)
        assert thread.is_alive(), "o bootstrap deveria esperar a trava"
        reativando.commit()
        thread.join(timeout=20)
        assert resultado["estado"] == "ja_existe", resultado
    finally:
        reativando.close()

    with SessionLocal() as conferencia:
        assert usuarios.contar_admins_ativos(conferencia) == 1


def test_erro_de_banco_nao_carrega_senha_hash(db):
    """Cobre o `hide_parameters`: a mensagem do SQLAlchemy trazia os
    parametros do comando para o log."""
    from sqlalchemy.exc import IntegrityError

    admin_id = _primeiro_admin(db)
    db.commit()
    with pytest.raises(IntegrityError) as erro:
        db.execute(
            text(
                "INSERT INTO pessoas.usuario (nome, email, senha_hash) "
                "VALUES ('Ficticio', :email, :senha_hash)"
            ),
            {"email": "admin@exemplo.org", "senha_hash": "$2b$12$hash-ficticio"},
        )
    texto = str(erro.value)
    assert "$2b$" not in texto
    assert "hash-ficticio" not in texto
    assert admin_id


def test_revogacao_de_papel_nao_se_perde_contra_concessao(banco_limpo):
    """Mesma classe de defeito que `definir_ativo` ja tinha: sem a trava em
    `conceder_papel`, o INSERT dele ficava invisivel para o DELETE da
    revogacao, que respondia "nada mudou", nao auditava, e o papel ficava."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
        pessoa = usuarios.criar_usuario(
            preparo,
            autor_id=admin_id,
            nome="Pessoa Ficticia",
            email="pessoa@exemplo.org",
            senha=SENHA,
        )
        pessoa_id = pessoa.id
        preparo.commit()

    concedendo = SessionLocal()
    try:
        assert usuarios.conceder_papel(
            concedendo, autor_id=admin_id, usuario_id=pessoa_id, papel_codigo="educador"
        )
        thread, resultado = rodar_em_thread(
            lambda sessao: usuarios.revogar_papel(
                sessao, autor_id=admin_id, usuario_id=pessoa_id, papel_codigo="educador"
            )
        )
        thread.join(timeout=1.5)
        assert thread.is_alive(), "a revogacao deveria esperar a trava"
        concedendo.commit()
        thread.join(timeout=15)
        assert resultado["estado"] == "ok" and resultado["valor"] is True, resultado
    finally:
        concedendo.close()

    with SessionLocal() as conferencia:
        papeis = conferencia.execute(
            select(Papel.codigo)
            .join(usuario_papel, usuario_papel.c.papel_id == Papel.id)
            .where(usuario_papel.c.usuario_id == pessoa_id)
        ).scalars()
        assert list(papeis) == []
        acoes = [linha.acao for linha in _auditoria(conferencia)]
        assert acoes.count("revogar_papel") == 1


def test_operacao_composta_nao_da_deadlock(banco_limpo):
    """Duas chamadas de servico na mesma transacao (o padrao que o modulo
    prescreve: um commit so) formavam ordens de aquisicao inversas."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
        pessoa = usuarios.criar_usuario(
            preparo,
            autor_id=admin_id,
            nome="Pessoa Ficticia",
            email="composta@exemplo.org",
            senha=SENHA,
        )
        pessoa_id = pessoa.id
        preparo.commit()

    def composta(sessao):
        usuarios.conceder_papel(
            sessao, autor_id=admin_id, usuario_id=pessoa_id, papel_codigo="educador"
        )
        return usuarios.definir_ativo(
            sessao, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
        )

    threads = [rodar_em_thread(composta) for _ in range(4)]
    for thread, _ in threads:
        thread.join(timeout=30)
        assert not thread.is_alive()
    estados = [resultado["estado"] for _, resultado in threads]
    assert all(estado in ("ok", "barrada") for estado in estados), [
        (r.get("estado"), repr(r.get("erro"))) for _, r in threads
    ]


def test_teto_de_espera_vale_tambem_para_o_lock_de_linha(banco_limpo, monkeypatch):
    """O `SET LOCAL lock_timeout` nao volta para o padrao depois da trava: a
    espera mais longa e justamente o `FOR UPDATE`, e ela espera segurando a
    trava global."""
    from app.core.db import SessionLocal

    monkeypatch.setattr(usuarios, "LOCK_TIMEOUT", "300ms")
    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)
        pessoa = usuarios.criar_usuario(
            preparo,
            autor_id=admin_id,
            nome="Pessoa Ficticia",
            email="linha@exemplo.org",
            senha=SENHA,
        )
        pessoa_id = pessoa.id
        preparo.commit()

    segurando = SessionLocal()
    try:
        # Segura o lock de linha de `usuario` pela FK, sem commitar.
        segurando.execute(
            text("SELECT 1 FROM pessoas.usuario WHERE id = :id FOR NO KEY UPDATE"),
            {"id": pessoa_id},
        )
        with SessionLocal() as tentando, pytest.raises(usuarios.OperacaoConcorrente):
            usuarios.definir_ativo(
                tentando, autor_id=admin_id, usuario_id=pessoa_id, ativo=False
            )
    finally:
        segurando.rollback()
        segurando.close()


def test_trava_vem_antes_de_qualquer_escrita(db, monkeypatch):
    """Ordem de aquisicao: quando a trava e pedida, a transacao ainda nao pode
    ter escrito nada (o `flush` tranca linha e inverteria a ordem)."""
    admin_id = _primeiro_admin(db)
    pessoa = usuarios.criar_usuario(
        db, autor_id=admin_id, nome="Antes", email="ordem@exemplo.org", senha=SENHA
    )
    pessoa_id = pessoa.id
    db.commit()

    original = usuarios._travar_admins
    observado: dict[str, object] = {}

    def espiao(sessao):
        observado["ja_escreveu"] = sessao.execute(
            text("SELECT pg_current_xact_id_if_assigned() IS NOT NULL")
        ).scalar()
        return original(sessao)

    monkeypatch.setattr(usuarios, "_travar_admins", espiao)
    pessoa.nome = "Depois"  # alteracao pendente, ainda sem flush
    usuarios.definir_ativo(db, autor_id=admin_id, usuario_id=pessoa_id, ativo=False)
    db.commit()

    assert observado["ja_escreveu"] is False
    assert db.get(Usuario, pessoa_id).nome == "Depois"


def test_email_duplicado_em_corrida_de_verdade(banco_limpo):
    """Corrida real: as duas sessoes com o INSERT em aberto. Uma checagem
    previa por SELECT passaria nas duas e a segunda estouraria UniqueViolation,
    deixando a sessao inutilizavel."""
    from app.core.db import SessionLocal

    from tests.apoio import rodar_em_thread

    with SessionLocal() as preparo:
        admin_id = _primeiro_admin(preparo)

    primeira = SessionLocal()
    try:
        usuarios.criar_usuario(
            primeira,
            autor_id=admin_id,
            nome="Chegou Primeiro",
            email="disputado@exemplo.org",
            senha=SENHA,
        )  # sem commit: a linha ainda nao existe para a outra sessao

        def segunda_criacao(sessao):
            usuarios.criar_usuario(
                sessao,
                autor_id=admin_id,
                nome="Chegou Depois",
                email="disputado@exemplo.org",
                senha=SENHA,
            )

        thread, resultado = rodar_em_thread(segunda_criacao)
        thread.join(timeout=2.0)
        assert thread.is_alive(), "a segunda criacao deveria esperar o INSERT da outra"
        primeira.commit()
        thread.join(timeout=15)
        assert resultado["estado"] == "erro"
        assert isinstance(resultado["erro"], usuarios.EmailJaCadastrado), resultado
    finally:
        primeira.close()

    with SessionLocal() as conferencia:
        assert (
            conferencia.scalar(
                select(func.count())
                .select_from(Usuario)
                .where(Usuario.email == "disputado@exemplo.org")
            )
            == 1
        )
