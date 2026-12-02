"""Rotas de usuarios e papeis (spec 001, US-02 e US-04).

Permissoes, da tabela de `specs/001-cadastro-usuario-acesso/spec.md`:

| Recurso           | admin | coordenacao | educador | psicologo |
|-------------------|-------|-------------|----------|-----------|
| Usuarios e papeis | CRUD  | leitura     | —        | —         |

Entao: listar e admin + coordenacao; criar, alterar e conceder/revogar papel
e so admin. Educador e psicologo nao veem esta lista — 403, decidido no
backend.

**Nao existe rota de exclusao** e nao vai existir: RN01 e RN13 dizem que
pessoa nunca e excluida deste sistema. Revogar acesso e `PATCH {ativo:false}`,
e a role `pessoas_app` nem tem `DELETE` em `usuario` (migration 0002). O
unico `DELETE` daqui e o de PAPEL (`/usuarios/{id}/papeis/{codigo}`), que
apaga a linha de `usuario_papel` — o historico fica em `log_auditoria`
(plano.md 001 secao 2.6).
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.core.security import EmailInvalido, SenhaInvalida
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.schemas.comum import Pagina
from app.schemas.paginacao import Paginacao, paginacao
from app.schemas.usuario import (
    AtualizacaoDeUsuario,
    ConcessaoDePapel,
    CriacaoDeUsuario,
    UsuarioNaLista,
)
from app.services import usuarios as servico

router = APIRouter(tags=["usuarios"])

PodeLer = Depends(exige_papeis("admin", "coordenacao"))
PodeEscrever = Depends(exige_papeis("admin"))


def _com_papeis(db: Session, ids: list[int]) -> dict[int, list[str]]:
    """Papeis de varios usuarios numa consulta so — sem isto a listagem faz
    uma consulta por linha (N+1), o que num pool de 2 conexoes aparece rapido."""
    if not ids:
        return {}
    linhas = db.execute(
        select(usuario_papel.c.usuario_id, Papel.codigo)
        .join(Papel, Papel.id == usuario_papel.c.papel_id)
        .where(usuario_papel.c.usuario_id.in_(ids))
    ).all()
    saida: dict[int, list[str]] = {i: [] for i in ids}
    for usuario_id, codigo in linhas:
        saida[usuario_id].append(codigo)
    return {i: sorted(codigos) for i, codigos in saida.items()}


def _na_lista(db: Session, usuario_id: int) -> UsuarioNaLista:
    alvo = db.get(Usuario, usuario_id)
    if alvo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "usuario_nao_encontrado", "mensagem": "Usuario nao encontrado."},
        )
    return UsuarioNaLista(
        id=alvo.id,
        nome=alvo.nome,
        email=alvo.email,
        ativo=alvo.ativo,
        papeis=_com_papeis(db, [alvo.id]).get(alvo.id, []),
        criado_em=alvo.criado_em,
        nascimento=alvo.nascimento,
    )


def _erro(codigo_http: int, codigo: str, mensagem: str) -> HTTPException:
    return HTTPException(
        status_code=codigo_http, detail={"codigo": codigo, "mensagem": mensagem}
    )


@contextmanager
def _traduzindo_erros(db: Session) -> Iterator[None]:
    """Erros do servico de usuarios -> envelope do contrato. Um lugar so, para
    as quatro rotas de escrita responderem igual ao mesmo erro."""
    try:
        yield
    except servico.UsuarioNaoEncontrado:
        raise _erro(404, "usuario_nao_encontrado", "Usuario nao encontrado.") from None
    except servico.UltimoAdminAtivo:
        # 409 e nao 403: nao e falta de permissao, e um estado que nao pode
        # existir. A mensagem diz o que fazer, senao vira "o sistema travou".
        raise _erro(
            409,
            "ultimo_admin_ativo",
            "Este e o ultimo administrador ativo. Promova outra pessoa antes.",
        ) from None
    except servico.EmailJaCadastrado:
        raise _erro(409, "email_ja_cadastrado", "Ja existe usuario com este e-mail.") from None
    except servico.PapelInexistente:
        raise _erro(422, "papel_inexistente", "Papel inexistente.") from None
    except EmailInvalido:
        raise _erro(422, "email_invalido", "E-mail invalido.") from None
    except SenhaInvalida as erro:
        # A mensagem de SenhaInvalida diz a regra (tamanho), nunca a senha.
        raise _erro(422, "senha_invalida", str(erro)) from None
    except servico.ErroUsuario as erro:
        raise _erro(422, "dados_invalidos", str(erro)) from None
    except servico.OperacaoConcorrente:
        # A transacao ja esta abortada aqui — o rollback e obrigatorio antes
        # de qualquer outro uso da sessao (ver docstring do servico).
        db.rollback()
        raise _erro(
            409, "operacao_concorrente", "Outra alteracao estava em andamento. Tente de novo."
        ) from None


@router.get("/usuarios", response_model=Pagina[UsuarioNaLista], dependencies=[PodeLer])
def listar_usuarios(
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    ativo: Annotated[bool | None, Query(description="Filtra por situacao de acesso")] = None,
) -> Pagina[UsuarioNaLista]:
    consulta = select(Usuario)
    if ativo is not None:
        consulta = consulta.where(Usuario.ativo.is_(ativo))

    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    usuarios = db.scalars(
        consulta.order_by(Usuario.nome, Usuario.id).limit(pag.tamanho).offset(pag.deslocamento)
    ).all()

    papeis = _com_papeis(db, [u.id for u in usuarios])
    return Pagina(
        itens=[
            UsuarioNaLista(
                id=u.id,
                nome=u.nome,
                email=u.email,
                ativo=u.ativo,
                papeis=papeis.get(u.id, []),
                criado_em=u.criado_em,
                nascimento=u.nascimento,
            )
            for u in usuarios
        ],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )


@router.get("/usuarios/{usuario_id}", response_model=UsuarioNaLista)
def obter_usuario(
    usuario_id: int,
    quem_pede: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioNaLista:
    """Perfil de um funcionario (spec 009). `admin` e `coordenacao` abrem o de
    qualquer pessoa; os demais papeis so o proprio. A checagem vem ANTES da
    consulta: quem nao pode ver recebe o mesmo 403 exista ou nao o id, para a
    rota nao servir de sonda de cadastro."""
    if usuario_id != quem_pede.id and {"admin", "coordenacao"}.isdisjoint(quem_pede.papeis):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "codigo": "sem_permissao",
                "mensagem": "Seu perfil nao tem acesso a esta operacao.",
            },
        )
    alvo = db.get(Usuario, usuario_id)
    if alvo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "usuario_nao_encontrado", "mensagem": "Usuario nao encontrado."},
        )
    return UsuarioNaLista(
        id=alvo.id,
        nome=alvo.nome,
        email=alvo.email,
        ativo=alvo.ativo,
        papeis=_com_papeis(db, [alvo.id]).get(alvo.id, []),
        criado_em=alvo.criado_em,
    )


@router.patch(
    "/usuarios/{usuario_id}", response_model=UsuarioNaLista, dependencies=[PodeEscrever]
)
def atualizar_usuario(
    usuario_id: int,
    dados: AtualizacaoDeUsuario,
    autor: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioNaLista:
    """Revoga ou devolve acesso. O efeito e imediato: a dependencia de
    autenticacao le `usuario.ativo` a cada requisicao, entao a pessoa cai no
    proximo clique mesmo com o token ainda dentro da validade (US-04)."""
    enviados = dados.model_fields_set
    campos = {c: getattr(dados, c) for c in ("nome", "email", "nascimento") if c in enviados}
    with _traduzindo_erros(db):
        if campos:
            servico.atualizar_dados(db, autor_id=autor.id, usuario_id=usuario_id, campos=campos)
        # Devolve `bool` (se mudou), nao o objeto — diferente do servico de
        # projetos. O usuario e carregado depois, ja com a trava liberada.
        if dados.ativo is not None:
            servico.definir_ativo(
                db, autor_id=autor.id, usuario_id=usuario_id, ativo=dados.ativo
            )
    db.commit()
    return _na_lista(db, usuario_id)


@router.post(
    "/usuarios",
    response_model=UsuarioNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[PodeEscrever],
)
def criar_usuario(
    dados: CriacaoDeUsuario,
    autor: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioNaLista:
    """US-02. Cria o usuario e concede os papeis pedidos numa transacao so:
    se um papel nao existir, nem o usuario fica criado."""
    with _traduzindo_erros(db):
        novo = servico.criar_usuario(
            db, autor_id=autor.id, nome=dados.nome, email=dados.email, senha=dados.senha
        )
        if dados.nascimento is not None:
            servico.atualizar_dados(
                db, autor_id=autor.id, usuario_id=novo.id, campos={"nascimento": dados.nascimento}
            )
        for codigo in dict.fromkeys(dados.papeis):  # sem repetidos, na ordem
            servico.conceder_papel(
                db, autor_id=autor.id, usuario_id=novo.id, papel_codigo=codigo
            )
    db.commit()
    return _na_lista(db, novo.id)


@router.post(
    "/usuarios/{usuario_id}/papeis",
    response_model=UsuarioNaLista,
    dependencies=[PodeEscrever],
)
def conceder_papel(
    usuario_id: int,
    dados: ConcessaoDePapel,
    autor: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioNaLista:
    """Idempotente: conceder um papel que a pessoa ja tem responde 200 e nao
    gera auditoria. Vale no proximo request dela (papeis sao lidos do banco a
    cada requisicao, nunca do token)."""
    with _traduzindo_erros(db):
        servico.conceder_papel(
            db, autor_id=autor.id, usuario_id=usuario_id, papel_codigo=dados.codigo
        )
    db.commit()
    return _na_lista(db, usuario_id)


@router.delete(
    "/usuarios/{usuario_id}/papeis/{codigo}",
    response_model=UsuarioNaLista,
    dependencies=[PodeEscrever],
)
def revogar_papel(
    usuario_id: int,
    codigo: str,
    autor: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> UsuarioNaLista:
    """Apaga a linha de `usuario_papel`, nunca o usuario. Recusa (409) tirar
    `admin` do ultimo admin ativo."""
    with _traduzindo_erros(db):
        if db.get(Usuario, usuario_id) is None:
            raise servico.UsuarioNaoEncontrado(f"Usuario {usuario_id} nao existe.")
        servico.revogar_papel(
            db, autor_id=autor.id, usuario_id=usuario_id, papel_codigo=codigo
        )
    db.commit()
    return _na_lista(db, usuario_id)
