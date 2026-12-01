"""Guardas da suite e fixtures.

A suite INSERE em `public.usuario`/`public.projeto` (com a role dona, nao
com a `financeiro_app`) para ter contra quem autenticar, e APAGA todo o dado
do schema `financeiro` entre um teste e outro. Por isso se recusa a rodar em
banco que nao seja local e marcado como descartavel — estar em localhost nao
prova que o banco e de teste.

Pre-requisito: `alembic upgrade head` dos DOIS modulos no banco local.
"""

import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

from app.core.config import get_settings
from app.models.dominio import CATEGORIAS_INICIAIS

MARCA_DESCARTAVEL = "descartavel"
HOSTS_LOCAIS = frozenset({"127.0.0.1", "::1", "localhost"})
SEGREDO = "segredo-de-teste-identico-nos-dois-servicos"
NOMES_INICIAIS = [n for nomes in CATEGORIAS_INICIAIS.values() for n in nomes]


def pytest_configure(config: pytest.Config) -> None:
    faltando = [v for v in ("DATABASE_URL", "DATABASE_URL_MIGRATIONS") if not os.environ.get(v)]
    if faltando:
        pytest.exit(
            f"Defina {' e '.join(faltando)} apontando para o Postgres local descartavel. "
            "Ver financeiro/README.md.",
            returncode=2,
        )
    for variavel in ("DATABASE_URL", "DATABASE_URL_MIGRATIONS"):
        url = make_url(os.environ[variavel])
        if (url.host or "") not in HOSTS_LOCAIS:
            pytest.exit(f"{variavel} aponta para '{url.host}', que nao e local.", returncode=2)


@pytest.fixture(scope="session")
def engine_dono() -> Iterator[Engine]:
    engine = create_engine(os.environ["DATABASE_URL_MIGRATIONS"], poolclass=NullPool)
    with engine.connect() as conexao:
        marca = conexao.execute(
            text(
                "SELECT shobj_description(oid,'pg_database') FROM pg_database "
                "WHERE datname = current_database()"
            )
        ).scalar()
    # Prefixo, nao substring: "NAO e descartavel" contem a palavra.
    if not (marca or "").startswith(MARCA_DESCARTAVEL + ":"):
        pytest.exit("Banco sem a marca 'descartavel:'. Rode infra/postgres-init/01-schemas.sql.", returncode=2)
    yield engine
    engine.dispose()


def apagar_trilha(c, condicao: str, parametros: dict) -> None:
    """A trilha e imutavel por gatilho ate para a dona (RN14). So no banco
    descartavel, e so nesta transacao, o gatilho sai para limpar o que a suite
    gravou — inclusive para poder apagar o usuario de teste (FK da trilha)."""
    c.execute(text("ALTER TABLE public.log_auditoria DISABLE TRIGGER log_auditoria_imutavel"))
    c.execute(text(f"DELETE FROM public.log_auditoria WHERE {condicao}"), parametros)
    c.execute(text("ALTER TABLE public.log_auditoria ENABLE TRIGGER log_auditoria_imutavel"))


@pytest.fixture(autouse=True)
def banco_financeiro_limpo(engine_dono: Engine) -> Iterator[None]:
    def limpar() -> None:
        with engine_dono.begin() as c:
            limpar_financeiro(c)

    limpar()
    yield
    limpar()


def limpar_financeiro(c) -> None:
    """Esvazia as tabelas do financeiro e volta as categorias ao estado da
    migration. Roda tambem antes de apagar usuario ou projeto de teste: com
    FK real, lancamento e conta prendem os dois."""
    for tabela in (
        "snapshot_transparencia", "mapeamento_categoria_publica", "comprovante", "item",
        "orcamento", "pedido_verba", "lancamento", "conta_financeira",
    ):
        c.execute(text(f"DELETE FROM public.{tabela}"))
    apagar_trilha(c, "modulo = 'financeiro'", {})
    # As categorias da migration sao as primeiras, na ordem de
    # `CATEGORIAS_INICIAIS`; um teste pode ter renomeado ou inativado.
    iniciais = c.execute(
        text("SELECT id FROM public.categoria ORDER BY id LIMIT :n"), {"n": len(NOMES_INICIAIS)}
    ).scalars().all()
    c.execute(text("DELETE FROM public.categoria WHERE NOT (id = ANY(:i))"), {"i": iniciais})
    for categoria_id, nome in zip(iniciais, NOMES_INICIAIS, strict=True):
        c.execute(
            text("UPDATE public.categoria SET nome = :n, ativa = true WHERE id = :i"),
            {"n": nome, "i": categoria_id},
        )


@pytest.fixture(autouse=True)
def segredo(monkeypatch):
    monkeypatch.setattr(get_settings(), "jwt_secret", SEGREDO)


@pytest.fixture
def cliente() -> TestClient:
    from app import main

    return TestClient(main.app)


def token_de(usuario_id: int, *, segredo: str = SEGREDO, expirado: bool = False, algoritmo="HS256") -> str:
    agora = datetime.now(UTC)
    corpo = {
        "sub": str(usuario_id),
        "iat": agora,
        "exp": agora - timedelta(hours=1) if expirado else agora + timedelta(hours=8),
    }
    return jwt.encode(corpo, segredo, algorithm=algoritmo)


def cabecalhos(usuario_id: int) -> dict[str, str]:
    return {"Authorization": f"Bearer {token_de(usuario_id)}"}


@pytest.fixture
def usuario_de_teste(engine_dono: Engine):
    """Cria um usuario em `usuario` e devolve o id.

    `papeis` vao para a `usuario_papel` unica — os de pessoas (`admin`,
    `coordenacao`...) e os do financeiro (`tesouraria`, `diretoria`).
    `papel_financeiro` e atalho para um papel so. O `senha_hash` e literal
    porque este modulo nunca verifica senha."""
    criados: list[int] = []
    contador = iter(range(1, 10_000))

    def criar(*, nome: str = "Pessoa de Teste", ativo: bool = True, papeis=(), papel_financeiro=None, email=None):
        email = email or f"teste.fin.{os.getpid()}.{next(contador)}@teste.mdca.example"
        with engine_dono.begin() as c:
            usuario_id = c.execute(
                text(
                    "INSERT INTO public.usuario (nome, email, senha_hash, ativo) "
                    "VALUES (:n, :e, 'nao-e-hash-de-verdade', :a) RETURNING id"
                ),
                {"n": nome, "e": email, "a": ativo},
            ).scalar_one()
            for codigo in (*papeis, *([papel_financeiro] if papel_financeiro else [])):
                c.execute(
                    text(
                        "INSERT INTO public.usuario_papel (usuario_id, papel_id) "
                        "SELECT :u, id FROM public.papel WHERE codigo = :c"
                    ),
                    {"u": usuario_id, "c": codigo},
                )
        criados.append(usuario_id)
        return usuario_id

    yield criar

    with engine_dono.begin() as c:
        limpar_financeiro(c)
        if criados:
            c.execute(text("DELETE FROM public.projeto_membro WHERE usuario_id = ANY(:u)"), {"u": criados})
        if criados:
            apagar_trilha(c, "usuario_id = ANY(:u)", {"u": criados})
        for usuario_id in criados:
            c.execute(text("DELETE FROM public.usuario_papel WHERE usuario_id = :u"), {"u": usuario_id})
            c.execute(text("DELETE FROM public.usuario WHERE id = :u"), {"u": usuario_id})


@pytest.fixture
def projeto_de_teste(engine_dono: Engine):
    criados: list[int] = []

    def criar(nome: str = "Projeto de teste do financeiro") -> int:
        with engine_dono.begin() as c:
            projeto_id = c.execute(
                text(
                    "INSERT INTO public.projeto (nome, tipo, eixo_atuacao_id, ativo) "
                    "SELECT :n, 'projeto_da_casa', id, true "
                    "FROM public.eixo_atuacao WHERE codigo = 'educacao' RETURNING id"
                ),
                {"n": nome},
            ).scalar_one()
        criados.append(projeto_id)
        return projeto_id

    yield criar

    with engine_dono.begin() as c:
        limpar_financeiro(c)
        for projeto_id in criados:
            c.execute(text("DELETE FROM public.projeto_membro WHERE projeto_id = :p"), {"p": projeto_id})
            c.execute(text("DELETE FROM public.ciclo WHERE projeto_id = :p"), {"p": projeto_id})
            c.execute(text("DELETE FROM public.projeto WHERE id = :p"), {"p": projeto_id})


@pytest.fixture
def tesouraria(usuario_de_teste) -> dict[str, str]:
    return cabecalhos(usuario_de_teste(nome="Marisa Tesouraria", papel_financeiro="tesouraria"))


@pytest.fixture
def administracao(usuario_de_teste) -> dict[str, str]:
    # Administrar o financeiro e do `admin` geral desde a migration 0002.
    return cabecalhos(usuario_de_teste(nome="Camila Admin", papeis=("admin",)))


@pytest.fixture
def cenario(cliente, tesouraria, projeto_de_teste):
    """Um projeto com as tres contas padrao, e uma conta do financeiro geral."""
    projeto_id = projeto_de_teste("Reforco escolar")
    contas = cliente.post("/api/v1/contas-financeiras/padrao", json={"projetoId": projeto_id}, headers=tesouraria)
    assert contas.status_code == 200, contas.text
    geral = cliente.post("/api/v1/contas-financeiras", json={"nome": "Caixa geral"}, headers=tesouraria)
    assert geral.status_code == 201, geral.text
    return {
        "projeto_id": projeto_id,
        "conta_id": contas.json()[0]["id"],
        "conta_geral_id": geral.json()["id"],
        "h": tesouraria,
    }


def novo_lancamento(cenario, **campos) -> dict:
    """Corpo como o `NovoLancamentoModal` manda."""
    corpo = {
        "valor": -150.5,
        "dataISO": "2026-07-03",
        "descricao": "Kit escolar",
        "rubrica": "Material didático",
        "status": "Pago",
        "projetoId": cenario["projeto_id"],
        "contaFinanceiraId": cenario["conta_id"],
        "formaPagamento": "PIX",
        "contato": "Papelaria Central",
        "observacoes": "",
    }
    corpo.update(campos)
    entrada = corpo.get("tipo") == "entrada" or (
        corpo.get("tipo") is None and float(corpo["valor"]) > 0
    )
    if entrada:
        corpo.setdefault("fonteRecurso", "Doações")
    else:
        corpo.pop("fonteRecurso", None)
    return corpo
