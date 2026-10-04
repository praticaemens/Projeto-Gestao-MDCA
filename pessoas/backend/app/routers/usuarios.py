"""Rotas de usuarios e papeis (spec 001, US-02 e US-04).

Permissoes, da tabela de `specs/001-cadastro-usuario-acesso/spec.md`:

| Recurso           | admin | coordenacao | educador | psicologo |
|-------------------|-------|-------------|----------|-----------|
| Usuarios e papeis | CRUD  | leitura     | —        | —         |

Entao: listar e admin + coordenacao; alterar e so admin. Educador e
psicologo nao veem esta lista — 403, decidido no backend.

**Nao existe rota de exclusao** e nao vai existir: RN01 e RN13 dizem que
pessoa nunca e excluida deste sistema. Revogar acesso e `PATCH {ativo:false}`,
e a role `pessoas_app` nem tem `DELETE` em `usuario` (migration 0002).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.papel import Papel
from app.models.usuario import Usuario
from app.models.usuario_papel import usuario_papel
from app.schemas.comum import Pagina
from app.schemas.paginacao import Paginacao, paginacao
from app.schemas.usuario import AtualizacaoDeUsuario, UsuarioNaLista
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
    try:
        # Devolve `bool` (se mudou), nao o objeto — diferente do servico de
        # projetos. O usuario e carregado depois, ja com a trava liberada.
        servico.definir_ativo(
            db, autor_id=autor.id, usuario_id=usuario_id, ativo=dados.ativo
        )
    except servico.UsuarioNaoEncontrado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": "usuario_nao_encontrado", "mensagem": "Usuario nao encontrado."},
        ) from None
    except servico.UltimoAdminAtivo:
        # 409 e nao 403: nao e falta de permissao, e um estado que nao pode
        # existir. A mensagem diz o que fazer, senao vira "o sistema travou".
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "ultimo_admin_ativo",
                "mensagem": "Este e o ultimo administrador ativo. Promova outra pessoa antes.",
            },
        ) from None
    except servico.OperacaoConcorrente:
        # A transacao ja esta abortada aqui — o rollback e obrigatorio antes
        # de qualquer outro uso da sessao (ver docstring do servico).
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "operacao_concorrente",
                "mensagem": "Outra alteracao estava em andamento. Tente de novo.",
            },
        ) from None

    db.commit()
    alvo = db.get(Usuario, usuario_id)
    assert alvo is not None  # acabou de ser alterado nesta transacao
    return UsuarioNaLista(
        id=alvo.id,
        nome=alvo.nome,
        email=alvo.email,
        ativo=alvo.ativo,
        papeis=_com_papeis(db, [alvo.id]).get(alvo.id, []),
        criado_em=alvo.criado_em,
    )
