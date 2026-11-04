"""Testes do seed de dados ficticios (seeds/dados_ficticios.py).

Os quatro primeiros nao tocam no banco: conferem o catalogo em `seeds/dados.py`.
Sao os que impedem o acidente que realmente importa aqui — alguem colar um
e-mail ou um nome real no catalogo "so para ficar mais parecido".
"""

from datetime import date

import pytest
from sqlalchemy import func, select

from seeds import dados, dados_ficticios


# --------------------------------------------------- catalogo (sem banco)
def test_todo_email_do_catalogo_e_do_dominio_reservado():
    """`.example` nao pode ser registrado por ninguem (RFC 2606). Um e-mail
    fora dele no catalogo significa que entrou endereco de gente de verdade."""
    assert dados.DOMINIO.endswith(".example")
    for _, conta, _, _ in dados.USUARIOS:
        assert "@" not in conta, f"{conta!r} deve ser so a parte local do e-mail"


def test_catalogo_nao_tem_conta_duplicada():
    contas = [conta for _, conta, _, _ in dados.USUARIOS]
    assert len(contas) == len(set(contas))
    nomes = [nome for nome, *_ in dados.PROJETOS]
    assert len(nomes) == len(set(nomes))


def test_ciclos_e_dias_apontam_para_algo_que_existe():
    projetos = {nome for nome, *_ in dados.PROJETOS}
    ciclos = set()
    for projeto, ano, inicio, fim, vagas, status, renova_de in dados.CICLOS:
        assert projeto in projetos, f"ciclo de projeto inexistente: {projeto}"
        assert date.fromisoformat(fim) >= date.fromisoformat(inicio)
        assert vagas > 0
        assert status in ("planejado", "em_execucao", "encerrado")
        assert 2000 <= ano <= 2100
        if renova_de is not None:
            # A ordem importa: o seed so consegue ligar a renovacao se o ciclo
            # anterior ja tiver sido inserido (RN04).
            assert (projeto, renova_de) in ciclos, (
                f"{projeto}/{ano} renova um ciclo que ainda nao foi inserido"
            )
        ciclos.add((projeto, ano))

    for projeto, ano, dia_semana, inicio, fim in dados.DIAS_DE_ATIVIDADE:
        assert (projeto, ano) in ciclos, f"dia de ciclo inexistente: {projeto}/{ano}"
        assert 1 <= dia_semana <= 7
        assert fim > inicio


def test_catalogo_cobre_os_tres_papeis_e_um_usuario_inativo():
    """Sem isso o seed nao serve para o que foi feito: as telas precisam de
    cada papel e do estado "sem acesso" (RN01)."""
    papeis = {papel for _, _, papeis, _ in dados.USUARIOS for papel in papeis}
    assert {"admin", "coordenacao", "educador", "psicologo"} <= papeis
    assert any(not ativo for *_, ativo in dados.USUARIOS)
    assert any(not ativo for _, _, _, ativo, _ in dados.PROJETOS)


def test_e_local_reconhece_host_remoto():
    assert dados_ficticios._e_local("postgresql+psycopg://u:s@127.0.0.1:5432/mdca")
    assert not dados_ficticios._e_local(
        "postgresql+psycopg://u:s@aws-1-us-east-1.pooler.supabase.com:5432/postgres"
    )


def test_hosp_nao_vaza_credencial():
    texto = dados_ficticios._hosp("postgresql+psycopg://alguem:segredo@servidor:5432/mdca")
    assert "segredo" not in texto and "alguem" not in texto
    assert "servidor:5432/mdca" == texto


# ------------------------------------------------------------ com banco
SENHA = "seed-de-teste-nao-usada-em-lugar-nenhum"


@pytest.fixture
def semeado(db):
    dados_ficticios._carregar_modelos()
    return _semear(db)


def _semear(db) -> dict[str, int]:
    relato: dict[str, int] = {
        chave: 0
        for chave in (
            "usuarios_criados", "usuarios_existentes", "papeis_concedidos",
            "usuarios_desativados", "usuarios_reativados", "eixos_vinculados",
            "projetos_criados", "projetos_existentes", "projetos_desativados",
            "projetos_reativados", "ciclos_criados", "ciclos_existentes",
            "dias_criados", "dias_existentes", "admin_mantido",
            "familias_criadas", "responsaveis_criados", "responsaveis_desativados",
            "responsaveis_reativados", "criancas_criadas", "criancas_desativadas",
            "criancas_reativadas", "candidatos_criados", "candidatos_movidos",
            "matriculas_criadas", "transferencias", "ciclos_com_educador",
            "sessoes_criadas", "chamadas_lancadas",
        )
    }
    admin_id = dados_ficticios._semear_usuarios(db, SENHA, relato)
    dados_ficticios._semear_organizacao_eixos(db, relato)
    projetos = dados_ficticios._semear_projetos(db, admin_id, relato)
    ciclos = dados_ficticios._semear_ciclos(db, projetos, admin_id, relato)
    dados_ficticios._semear_dias(db, ciclos, admin_id, relato)
    dados_ficticios._semear_criancas(db, admin_id, relato)
    dados_ficticios._semear_fila(db, admin_id, relato)
    dados_ficticios._semear_matriculas(db, admin_id, relato)
    dados_ficticios._semear_frequencia(db, admin_id, relato)
    db.flush()
    return relato


def _contar(db, modelo) -> int:
    return db.scalar(select(func.count()).select_from(modelo))


def test_insere_o_catalogo_inteiro(db, semeado):
    from app.models.ciclo import Ciclo
    from app.models.dia_atividade import DiaAtividade
    from app.models.projeto import Projeto
    from app.models.usuario import Usuario

    assert _contar(db, Usuario) == len(dados.USUARIOS)
    assert _contar(db, Projeto) == len(dados.PROJETOS)
    assert _contar(db, Ciclo) == len(dados.CICLOS)
    assert _contar(db, DiaAtividade) == len(dados.DIAS_DE_ATIVIDADE)


def test_a_renovacao_encadeia_os_ciclos_do_mesmo_projeto(db, semeado):
    from app.models.ciclo import Ciclo
    from app.models.projeto import Projeto

    for projeto_nome, ano, *_, renova_de in dados.CICLOS:
        if renova_de is None:
            continue
        projeto_id = db.scalar(select(Projeto.id).where(Projeto.nome == projeto_nome))
        ciclo = db.scalar(
            select(Ciclo).where(Ciclo.projeto_id == projeto_id, Ciclo.ano == ano)
        )
        anterior = db.get(Ciclo, ciclo.renovacao_de_ciclo_id)
        assert anterior is not None, f"{projeto_nome}/{ano} ficou sem renovacao"
        assert anterior.ano == renova_de
        assert anterior.projeto_id == projeto_id


def test_e_idempotente(db, semeado):
    from app.models.ciclo import Ciclo
    from app.models.dia_atividade import DiaAtividade
    from app.models.log_auditoria import LogAuditoria
    from app.models.projeto import Projeto
    from app.models.usuario import Usuario

    antes = [_contar(db, m) for m in (Usuario, Projeto, Ciclo, DiaAtividade, LogAuditoria)]
    relato = _semear(db)
    depois = [_contar(db, m) for m in (Usuario, Projeto, Ciclo, DiaAtividade, LogAuditoria)]

    assert antes == depois
    for chave, valor in relato.items():
        if chave.endswith((
            "_criados", "_criadas", "_reativados", "_reativadas",
            "_desativados", "_desativadas", "_vinculados", "_movidos",
            "_lancadas", "transferencias", "ciclos_com_educador",
        )):
            assert valor == 0, f"segunda execucao mexeu em {chave}"


def test_tudo_que_e_inserido_gera_auditoria(db, semeado):
    from app.models.log_auditoria import LogAuditoria

    for entidade, quantos in (
        ("usuario", len(dados.USUARIOS)),
        ("projeto", len(dados.PROJETOS)),
        ("ciclo", len(dados.CICLOS)),
        ("dia_atividade", len(dados.DIAS_DE_ATIVIDADE)),
    ):
        registros = db.scalar(
            select(func.count())
            .select_from(LogAuditoria)
            .where(LogAuditoria.entidade == entidade, LogAuditoria.acao == "criar")
        )
        assert registros == quantos, f"faltou auditoria de {entidade}"


def test_auditoria_do_seed_nunca_carrega_senha(db, semeado):
    from app.models.log_auditoria import LogAuditoria

    textos = db.scalars(
        select(func.cast(LogAuditoria.detalhes_json, __import__("sqlalchemy").Text))
    ).all()
    juntos = " ".join(t or "" for t in textos).lower()
    assert "senha" not in juntos
    assert SENHA.lower() not in juntos
    assert "$2b$" not in juntos  # prefixo do hash bcrypt


def test_desativar_e_reversivel_rodando_o_seed_de_novo(db, semeado):
    from app.models.projeto import Projeto
    from app.models.usuario import Usuario

    ativos = lambda modelo: db.scalar(  # noqa: E731
        select(func.count()).select_from(modelo).where(modelo.ativo.is_(True))
    )
    antes_usuarios, antes_projetos = ativos(Usuario), ativos(Projeto)

    relato = {k: 0 for k in ("usuarios_desativados", "projetos_desativados",
                             "projetos_reativados", "admin_mantido")}
    dados_ficticios._desativar(db, relato)
    db.flush()
    assert ativos(Projeto) == 0
    # O ultimo admin ativo fica de pe de proposito: desliga-lo trancaria
    # todo mundo do lado de fora.
    assert ativos(Usuario) == 1
    assert relato["admin_mantido"] == 1

    _semear(db)
    assert (ativos(Usuario), ativos(Projeto)) == (antes_usuarios, antes_projetos)


def test_desativar_projeto_tambem_gera_auditoria(db, semeado):
    """Na primeira versao deste seed, `--desativar` mexeu em 22 projetos sem
    deixar rastro nenhum. RN09 vale para o seed tambem."""
    from app.models.log_auditoria import LogAuditoria

    relato = {k: 0 for k in ("usuarios_desativados", "projetos_desativados",
                             "projetos_reativados", "admin_mantido")}
    dados_ficticios._desativar(db, relato)
    db.flush()

    desativacoes = db.scalar(
        select(func.count())
        .select_from(LogAuditoria)
        .where(LogAuditoria.entidade == "projeto", LogAuditoria.acao == "desativar")
    )
    assert desativacoes == relato["projetos_desativados"] > 0


def test_conferir_nao_exige_confirmacao_de_banco_remoto(monkeypatch, capsys):
    """`--conferir` so conta linhas. Se ele exigir o mesmo flag da escrita, a
    pessoa aprende a digitar `--confirmar-remoto` por habito — justamente o
    contrario do que a trava existe para fazer."""
    import types

    falso = types.SimpleNamespace(
        environment="production",
        database_url="postgresql+psycopg://u:s@aws-1-us-east-1.pooler.supabase.com:5432/postgres",
    )
    monkeypatch.setattr(
        "app.core.config.get_settings", lambda: falso, raising=True
    )
    chamou = {}

    def _conferir_falso(db):
        chamou["sim"] = True

    monkeypatch.setattr(dados_ficticios, "_conferir", _conferir_falso)
    monkeypatch.setattr(dados_ficticios, "_carregar_modelos", lambda: None)

    assert dados_ficticios.main(["--conferir"]) == 0
    assert chamou.get("sim"), "--conferir nem chegou a contar"

    # E a escrita continua barrada no mesmo cenario.
    assert dados_ficticios.main([]) == 2
    assert "production" in capsys.readouterr().err


# ---------------------------------------------------------------- spec 004
# A promocao da fila (spec 003) cria criancas alem das do catalogo da 004.
ADMITIDOS_DA_FILA = sum(1 for *_, situacao in dados.FILA if situacao.startswith("admitido"))


def test_catalogo_de_criancas_cobre_o_que_a_spec_pede():
    """Sem banco: irmaos, responsavel e crianca desativados (com data e
    motivo), um par de possiveis duplicados, e todo responsavel com contato."""
    from collections import Counter

    from app.services.criancas import normalizar_nome

    familias = {nome for nome, _ in dados.FAMILIAS}
    assert len(familias) == len(dados.FAMILIAS)
    for familia, *_ in (*dados.RESPONSAVEIS, *dados.CRIANCAS):
        assert familia in familias, familia

    for _, _, _, telefone, conta, ativo, data, motivo in dados.RESPONSAVEIS:
        assert telefone or conta
        assert ativo or (data and motivo)
    for *_, ativo, data, motivo in dados.CRIANCAS:
        assert ativo or (data and motivo)

    por_familia = Counter(familia for familia, *_ in dados.CRIANCAS)
    assert max(por_familia.values()) >= 2  # irmaos
    assert any(not ativo for *_, ativo, _, _ in dados.CRIANCAS)
    assert any(not r[5] for r in dados.RESPONSAVEIS)
    chaves = Counter((normalizar_nome(nome), nasc) for _, nome, nasc, *_ in dados.CRIANCAS)
    assert any(n > 1 for n in chaves.values())  # possivel duplicidade


def test_insere_familias_responsaveis_e_criancas(db, semeado):
    from app.models.crianca import Crianca
    from app.models.familia import Familia
    from app.models.responsavel import Responsavel

    assert _contar(db, Familia) == len(dados.FAMILIAS)
    assert _contar(db, Responsavel) == len(dados.RESPONSAVEIS)
    assert _contar(db, Crianca) == len(dados.CRIANCAS) + ADMITIDOS_DA_FILA
    inativas = db.scalar(
        select(func.count()).select_from(Crianca).where(Crianca.ativo.is_(False))
    )
    assert inativas == sum(1 for *_, ativo, _, _ in dados.CRIANCAS if not ativo)


def test_seed_de_criancas_e_idempotente_e_auditado(db, semeado):
    from app.models.crianca import Crianca
    from app.models.familia import Familia
    from app.models.log_auditoria import LogAuditoria
    from app.models.responsavel import Responsavel

    modelos = (Familia, Responsavel, Crianca, LogAuditoria)
    antes = [_contar(db, m) for m in modelos]
    _semear(db)
    assert [_contar(db, m) for m in modelos] == antes

    for entidade, quantos in (
        ("familia", len(dados.FAMILIAS)),
        ("responsavel", len(dados.RESPONSAVEIS)),
        ("crianca", len(dados.CRIANCAS) + ADMITIDOS_DA_FILA),
    ):
        criados = db.scalar(
            select(func.count())
            .select_from(LogAuditoria)
            .where(LogAuditoria.entidade == entidade, LogAuditoria.acao == "criar")
        )
        assert criados == quantos, entidade
    desativacoes = db.scalar(
        select(func.count())
        .select_from(LogAuditoria)
        .where(LogAuditoria.entidade == "crianca", LogAuditoria.acao == "desativar")
    )
    assert desativacoes == sum(1 for *_, ativo, _, _ in dados.CRIANCAS if not ativo)


# ------------------------------------------------------ specs 003, 005, 006
def test_seed_de_fila_matriculas_e_frequencia(db, semeado):
    from app.models.fila_espera import FilaEspera
    from app.models.frequencia import Presenca
    from app.models.matricula import Matricula
    from app.services import fila

    assert _contar(db, FilaEspera) == len(dados.FILA)
    # Uma matricula por linha do catalogo, mais o destino da transferencia.
    assert _contar(db, Matricula) == len(dados.MATRICULAS) + len(dados.TRANSFERENCIAS)
    assert _contar(db, Presenca) > 0
    assert semeado["chamadas_lancadas"] > 0

    # RN11 visivel no seed: o admitido com CRAS pendente nao tem matricula.
    admitido = db.scalar(select(FilaEspera).where(FilaEspera.status == "admitido"))
    assert fila.pendencia_externa(db, admitido.crianca_id)


def test_seed_de_frequencia_e_idempotente(db, semeado):
    from app.models.frequencia import Presenca, Sessao
    from app.models.log_auditoria import LogAuditoria

    antes = [_contar(db, m) for m in (Sessao, Presenca, LogAuditoria)]
    relato = _semear(db)
    assert [_contar(db, m) for m in (Sessao, Presenca, LogAuditoria)] == antes
    assert relato["chamadas_lancadas"] == relato["sessoes_criadas"] == 0
