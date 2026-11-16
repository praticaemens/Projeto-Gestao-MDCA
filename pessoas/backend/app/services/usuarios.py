"""Servicos de usuario e papel (plano.md 001 secoes 2.5, 2.6 e 4).

Unico ponto de escrita em usuario_papel, e onde vive a trava do ultimo admin
ativo. Nenhuma funcao daqui chama commit() — quem chama faz um commit so,
cobrindo a escrita de negocio e a auditoria (plano.md secao 5).

Duas regras que valem para quem escrever servico novo aqui:

1. **A trava (`_travar_admins`) vem antes de qualquer lock de linha**, mesmo
   em operacao que nao mexe na contagem de admins. E uma ordem global de
   aquisicao; quebrar isso traz de volta o deadlock 40P01.
2. **A transacao inteira herda um teto de espera por lock** (`SET LOCAL
   lock_timeout`), porque tudo entre a trava e o commit roda segurando a
   trava global. Uma espera legitima posterior na mesma transacao tambem
   estoura nesse teto.
"""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import delete, func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.core.security import (
    hash_senha,
    normalizar_email,
    validar_senha_nova,
    verificar_senha,
)
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.services.auditoria import foto, registrar, registrar_mudanca

PAPEL_ADMIN = "admin"

# Chave do advisory lock que serializa toda operacao que pode reduzir o
# numero de admins ativos (ou que decide com base nele). Sem isso, dois
# admins revogando um ao outro ao mesmo tempo veem "ainda sobra outro" e o
# sistema fica sem admin. Advisory lock em vez de SELECT ... FOR UPDATE na
# linha de `papel`: FOR UPDATE exige privilegio de UPDATE, que pessoas_app
# nao tem em `papel` (migration 0002). Numero arbitrario — nao reutilizar.
LOCK_ADMINS_ATIVOS = 1_001_000_001
# Espera maxima pela trava. Qualquer sessao do banco — inclusive a role de
# backup — consegue segurar um advisory lock; sem teto, uma revogacao de
# acesso ficaria pendurada ocupando conexao do pool (que e pequeno).
LOCK_TIMEOUT = "10s"
TAMANHO_MAXIMO_NOME = 200


class ErroUsuario(Exception):
    """Erro de regra; a mensagem e segura para mostrar."""


class EmailJaCadastrado(ErroUsuario):
    pass


class UsuarioNaoEncontrado(ErroUsuario):
    pass


class PapelInexistente(ErroUsuario):
    pass


class UltimoAdminAtivo(ErroUsuario):
    pass


class JaExisteAdminAtivo(ErroUsuario):
    pass


class OperacaoConcorrente(Exception):
    """Nao conseguiu a trava a tempo. **Diferente de `ErroUsuario`: aqui a
    transacao ja esta abortada** — quem chama precisa dar `rollback()` antes
    de usar a sessao para qualquer outra coisa."""


@contextmanager
def _mapeando_lock() -> Iterator[None]:
    """Traduz o estouro de `lock_timeout` (55P03) numa mensagem de gente.
    Usado na trava e no `FOR UPDATE`."""
    try:
        yield
    except DBAPIError as erro:
        # 55P03 = lock_not_available (estourou o teto); 40P01 = deadlock
        # detectado. Para quem chama, os dois sao "outra alteracao estava em
        # andamento, tente de novo" — e sem o 40P01 aqui ele subia cru e
        # viraria 500 numa rota.
        if getattr(erro.orig, "sqlstate", None) in ("55P03", "40P01"):
            raise OperacaoConcorrente(
                "Outra alteracao de usuario esta em andamento. Tente de novo."
            ) from erro
        raise


def _travar_admins(db: Session) -> None:
    # A contagem feita depois do lock so ve o que outra transacao commitou
    # enquanto esperava se cada comando tirar snapshot novo — READ COMMITTED.
    # Em REPEATABLE READ o snapshot pode ser anterior ao lock.
    if db.connection().connection.driver_connection.autocommit:
        # Em AUTOCOMMIT o `SHOW transaction_isolation` responde "read
        # committed" e a checagem passaria, mas o lock de transacao e solto
        # no fim do proprio comando: nao serializa nada, e a escrita de
        # negocio ja estaria commitada sem a auditoria (RN09).
        raise RuntimeError(
            "Trava de admins exige transacao; a conexao esta em AUTOCOMMIT."
        )
    nivel = db.execute(text("SHOW transaction_isolation")).scalar()
    if nivel != "read committed":
        raise RuntimeError(
            f"Trava de admins exige READ COMMITTED; a transacao esta em {nivel}."
        )
    # SET LOCAL sem voltar para DEFAULT depois: o teto precisa valer tambem
    # para o `SELECT ... FOR UPDATE` que vem adiante. Voltando ao padrao, a
    # espera mais longa ficava sem teto — e ela espera SEGURANDO a trava
    # global, o que paralisa toda operacao de admin do sistema.
    db.execute(text(f"SET LOCAL lock_timeout = '{LOCK_TIMEOUT}'"))
    with _mapeando_lock():
        db.execute(
            text("SELECT pg_advisory_xact_lock(:chave)"), {"chave": LOCK_ADMINS_ATIVOS}
        )


def _papel_id(db: Session, codigo: str) -> int:
    papel_id = db.scalar(select(Papel.id).where(Papel.codigo == codigo))
    if papel_id is None:
        raise PapelInexistente(f"Papel inexistente: {codigo}")
    return papel_id


def _consulta_admins_ativos():
    return (
        select(func.count())
        .select_from(Usuario)
        .join(usuario_papel, usuario_papel.c.usuario_id == Usuario.id)
        .join(Papel, Papel.id == usuario_papel.c.papel_id)
        .where(Papel.codigo == PAPEL_ADMIN, Usuario.ativo.is_(True))
    )


def contar_admins_ativos(db: Session, excluindo_usuario_id: int | None = None) -> int:
    consulta = _consulta_admins_ativos()
    if excluindo_usuario_id is not None:
        consulta = consulta.where(Usuario.id != excluindo_usuario_id)
    return db.scalar(consulta)


def _e_admin_ativo(db: Session, usuario_id: int) -> bool:
    return db.scalar(_consulta_admins_ativos().where(Usuario.id == usuario_id)) > 0


def criar_usuario(
    db: Session,
    *,
    autor_id: int | None,
    nome: str,
    email: str,
    senha: str,
    origem: str | None = None,
) -> Usuario:
    nome = nome.strip()
    if not nome:
        raise ErroUsuario("Nome e obrigatorio.")
    if "\x00" in nome:
        raise ErroUsuario("Nome tem caractere invalido.")
    if len(nome) > TAMANHO_MAXIMO_NOME:
        # Sem isto o banco recusa com DataError, cuja mensagem carrega os
        # parametros do INSERT (inclusive senha_hash) para o log.
        raise ErroUsuario(f"Nome pode ter no maximo {TAMANHO_MAXIMO_NOME} caracteres.")
    email_normalizado = normalizar_email(email)
    validar_senha_nova(senha)

    # INSERT ... ON CONFLICT DO NOTHING, e nao "consultar e depois inserir":
    # duas criacoes simultaneas do mesmo e-mail passariam as duas pela
    # consulta. Tambem nao e SAVEPOINT — testado na revisao adversarial:
    # depois da violacao de UNIQUE dentro do savepoint, o objeto ja virou
    # transiente (o `expunge` estoura) e a sessao fica inutilizavel com
    # PendingRollbackError. Aqui nada estoura: linha ausente no RETURNING
    # significa e-mail repetido, e a transacao segue viva — o que importa
    # dentro de `criar_primeiro_admin`, onde um rollback soltaria a trava.
    novo_id = db.execute(
        insert(Usuario)
        .values(nome=nome, email=email_normalizado, senha_hash=hash_senha(senha))
        .on_conflict_do_nothing(index_elements=["email"])
        .returning(Usuario.id)
    ).scalar_one_or_none()
    if novo_id is None:
        raise EmailJaCadastrado("Ja existe usuario com este e-mail.")
    usuario = db.get(Usuario, novo_id)

    detalhes = {"nome": usuario.nome, "email": usuario.email}
    if origem:
        detalhes["origem"] = origem
    registrar(db, autor_id, "criar", "usuario", usuario.id, detalhes)
    return usuario


def conceder_papel(
    db: Session, *, autor_id: int | None, usuario_id: int, papel_codigo: str
) -> bool:
    """Idempotente: conceder um papel que o usuario ja tem nao e erro e nao
    gera auditoria. Devolve se houve mudanca."""
    # Trava primeiro, mesmo sem mexer na contagem de admins: o INSERT em
    # usuario_papel faz o Postgres pegar FOR KEY SHARE na linha de `usuario`
    # (checagem de FK). Sem passar pela trava, esta funcao formava a ordem
    # inversa de `definir_ativo` e dava deadlock de verdade (40P01,
    # reproduzido em revisao adversarial com duas chamadas compostas na mesma
    # transacao) — e uma revogacao de papel concorrente se perdia em silencio,
    # sem auditoria. A regra e uma so: nesta camada, a trava vem antes de
    # qualquer lock de linha.
    _travar_admins(db)
    papel_id = _papel_id(db, papel_codigo)
    if db.get(Usuario, usuario_id) is None:
        raise UsuarioNaoEncontrado(f"Usuario {usuario_id} nao existe.")

    inserido = db.execute(
        insert(usuario_papel)
        .values(usuario_id=usuario_id, papel_id=papel_id)
        .on_conflict_do_nothing(index_elements=["usuario_id", "papel_id"])
        .returning(usuario_papel.c.usuario_id)
    ).first()
    if inserido is None:
        return False

    registrar(
        db,
        autor_id,
        "conceder_papel",
        "usuario_papel",
        usuario_id,
        {"papel_codigo": papel_codigo, "operacao": "conceder"},
    )
    return True


def revogar_papel(
    db: Session, *, autor_id: int | None, usuario_id: int, papel_codigo: str
) -> bool:
    # Trava sempre, nao so para admin: ver o comentario em `conceder_papel`.
    _travar_admins(db)
    papel_id = _papel_id(db, papel_codigo)
    if papel_codigo == PAPEL_ADMIN:
        if (
            _e_admin_ativo(db, usuario_id)
            and contar_admins_ativos(db, excluindo_usuario_id=usuario_id) == 0
        ):
            raise UltimoAdminAtivo(
                "Nao e possivel revogar o papel admin do ultimo admin ativo."
            )

    removido = db.execute(
        delete(usuario_papel)
        .where(
            usuario_papel.c.usuario_id == usuario_id,
            usuario_papel.c.papel_id == papel_id,
        )
        .returning(usuario_papel.c.usuario_id)
    ).first()
    if removido is None:
        return False

    registrar(
        db,
        autor_id,
        "revogar_papel",
        "usuario_papel",
        usuario_id,
        {"papel_codigo": papel_codigo, "operacao": "revogar"},
    )
    return True


def definir_ativo(
    db: Session, *, autor_id: int | None, usuario_id: int, ativo: bool
) -> bool:
    """Revogar acesso (US-04) e `ativo=False`; nunca DELETE (RN13). Devolve
    se houve mudanca."""
    # ORDEM DE AQUISICAO — nao mexer sem reler isto: a trava de admins vem
    # ANTES de qualquer lock de linha de `usuario`, inclusive antes do
    # `flush()`, que ja tranca linha. Quando so a desativacao travava, uma
    # reativacao (que pega FOR UPDATE sem trava) e uma desativacao chegavam
    # na ordem inversa e davam deadlock de verdade (40P01, reproduzido na
    # revisao adversarial); e o bootstrap, que segura a trava, podia correr
    # com uma reativacao e terminar com dois admins ativos.
    _travar_admins(db)
    # flush depois da trava: sem ele, uma alteracao pendente do mesmo usuario
    # (ex.: nome, numa rota que mude os dois campos) seria descartada pela
    # releitura abaixo.
    db.flush()

    # FOR UPDATE antes de decidir: e o unico jeito de enxergar o valor mais
    # recente. Um UPDATE condicional nao resolve — se, no snapshot dele, a
    # linha ja parecer inativa, ele nao casa a condicao, nao espera lock
    # nenhum e responde "sem mudanca". Era assim que uma revogacao de acesso
    # se perdia ao correr com uma reativacao: a revogacao dizia "nada a
    # fazer" e a pessoa continuava com acesso.
    with _mapeando_lock():
        usuario = db.execute(
            select(Usuario)
            .where(Usuario.id == usuario_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()
    if usuario is None:
        raise UsuarioNaoEncontrado(f"Usuario {usuario_id} nao existe.")
    if usuario.ativo == ativo:
        return False

    if (
        not ativo
        and _e_admin_ativo(db, usuario_id)
        and contar_admins_ativos(db, excluindo_usuario_id=usuario_id) == 0
    ):
        raise UltimoAdminAtivo("Nao e possivel desativar o ultimo admin ativo.")

    usuario.ativo = ativo
    db.flush()
    registrar(
        db,
        autor_id,
        "reativar_acesso" if ativo else "revogar_acesso",
        "usuario",
        usuario_id,
        {"ativo": {"antes": not ativo, "depois": ativo}},
    )
    return True


class SenhaAtualIncorreta(ErroUsuario):
    pass


def atualizar_dados(
    db: Session, *, autor_id: int, usuario_id: int, campos: dict
) -> bool:
    """Nome, e-mail e nascimento (spec 016, tela "Editar pessoa"). So muda o
    que veio; auditoria com valores antigos e novos. Devolve se mudou."""
    with _mapeando_lock():
        usuario = db.execute(
            select(Usuario).where(Usuario.id == usuario_id).with_for_update()
        ).scalar_one_or_none()
    if usuario is None:
        raise UsuarioNaoEncontrado(f"Usuario {usuario_id} nao existe.")
    antes = foto(usuario, ("nome", "email", "nascimento"))
    if "nome" in campos and campos["nome"] is not None:
        nome = campos["nome"].strip()
        if not nome or "\x00" in nome or len(nome) > TAMANHO_MAXIMO_NOME:
            raise ErroUsuario("Nome invalido.")
        usuario.nome = nome
    if "email" in campos and campos["email"] is not None:
        email = normalizar_email(campos["email"])
        if email != usuario.email:
            outro = db.scalar(select(Usuario.id).where(Usuario.email == email, Usuario.id != usuario_id))
            if outro is not None:
                raise EmailJaCadastrado("Ja existe usuario com este e-mail.")
            usuario.email = email
    if "nascimento" in campos:
        usuario.nascimento = campos["nascimento"]
    db.flush()
    depois = foto(usuario, ("nome", "email", "nascimento"))
    registrar_mudanca(db, autor_id, "atualizar", "usuario", usuario_id, antes=antes, depois=depois)
    return antes != depois


def trocar_senha(db: Session, *, usuario_id: int, senha_atual: str, senha_nova: str) -> None:
    """A propria pessoa troca a senha, confirmando a atual. A auditoria
    registra so que trocou — nunca valor (CAMPOS_NUNCA_LOGADOS)."""
    usuario = db.execute(select(Usuario).where(Usuario.id == usuario_id).with_for_update()).scalar_one()
    if not verificar_senha(senha_atual, usuario.senha_hash):
        raise SenhaAtualIncorreta("Senha atual incorreta.")
    validar_senha_nova(senha_nova)
    usuario.senha_hash = hash_senha(senha_nova)
    db.flush()
    registrar(db, usuario_id, "trocar_senha", "usuario", usuario_id)


def criar_primeiro_admin(db: Session, *, nome: str, email: str, senha: str) -> Usuario:
    """Bootstrap (tarefas.md 001, Fase 6). Recusa se ja houver admin ativo —
    nao e porta alternativa para criar admin sem autor na auditoria."""
    _travar_admins(db)
    if contar_admins_ativos(db) > 0:
        raise JaExisteAdminAtivo(
            "Ja existe admin ativo. Novos usuarios sao criados pelo sistema."
        )
    usuario = criar_usuario(
        db, autor_id=None, nome=nome, email=email, senha=senha, origem="bootstrap_cli"
    )
    conceder_papel(db, autor_id=None, usuario_id=usuario.id, papel_codigo=PAPEL_ADMIN)
    return usuario
