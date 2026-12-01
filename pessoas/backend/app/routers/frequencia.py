"""Rotas de frequencia (spec 006).

| Recurso                     | admin | coordenacao | educador          | psicologo |
|-----------------------------|-------|-------------|-------------------|-----------|
| Educadores do ciclo         | CRUD  | CRUD        | —                 | —         |
| Sessoes (gerar/criar/cancelar) | CRUD | CRUD      | leitura (seus)    | —         |
| Chamada                     | CRUD  | CRUD        | criar/editar (seus) | —       |
| Relatorio de frequencia     | leit. | leit.       | —                 | —         |

"Seus" = ciclos em que o educador esta vinculado (`ciclo_educador`). A
checagem e daqui, no backend: esconder o botao no front nao e controle de
acesso.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioAutenticado, UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.frequencia import Sessao
from app.schemas.comum import Pagina
from app.schemas.frequencia import (
    Chamada,
    EducadorDoCiclo,
    EducadoresDoCiclo,
    FrequenciaDaCrianca,
    LancamentoDeChamada,
    LinhaDaChamada,
    NovaSessao,
    RelatorioDeFrequencia,
    SessaoNaLista,
    SessoesGeradas,
    SituacaoDaSessao,
)
from app.services import frequencia as servico

router = APIRouter(tags=["frequencia"])

Coordena = Depends(exige_papeis("admin", "coordenacao"))
PAPEIS_DE_COORDENACAO = frozenset({"admin", "coordenacao"})


def _erro(codigo_http: int, codigo: str, mensagem: str):
    return HTTPException(status_code=codigo_http, detail={"codigo": codigo, "mensagem": mensagem})


SEM_PERMISSAO = _erro(
    403, "sem_permissao", "Seu perfil nao tem acesso a esta operacao."
)


@contextmanager
def _traduzindo_erros() -> Iterator[None]:
    try:
        yield
    except (servico.CicloNaoEncontrado, servico.SessaoNaoEncontrada) as erro:
        raise _erro(404, erro.codigo, str(erro)) from None
    except servico.ErroDeFrequencia as erro:
        raise _erro(422, erro.codigo, str(erro)) from None


def _pode_no_ciclo(db: Session, usuario: UsuarioAutenticado, ciclo_id: int) -> None:
    """Coordenacao passa direto; educador so no ciclo em que esta vinculado.
    Qualquer outro papel: 403. A existencia do ciclo e conferida antes, por
    quem chama, para 404 nao vazar para quem nao tem acesso nenhum."""
    if PAPEIS_DE_COORDENACAO & set(usuario.papeis):
        return
    if "educador" in usuario.papeis and servico.e_educador_do_ciclo(db, usuario.id, ciclo_id):
        return
    raise SEM_PERMISSAO


def _sessao_com_acesso(db: Session, usuario: UsuarioAutenticado, sessao_id: int) -> Sessao:
    if not ({"admin", "coordenacao", "educador"} & set(usuario.papeis)):
        raise SEM_PERMISSAO
    with _traduzindo_erros():
        sessao = servico.obter_sessao(db, sessao_id)
    _pode_no_ciclo(db, usuario, sessao.ciclo_id)
    return sessao


def _saida_sessao(sessao: Sessao, com_chamada: set[int]) -> SessaoNaLista:
    return SessaoNaLista.model_validate(
        {
            **{c.key: getattr(sessao, c.key) for c in Sessao.__table__.columns},
            "chamada_feita": sessao.id in com_chamada,
        }
    )


# ------------------------------------------------------ educadores do ciclo
@router.get(
    "/ciclos/{ciclo_id}/educadores",
    response_model=Pagina[EducadorDoCiclo],
    dependencies=[Coordena],
)
def listar_educadores(
    ciclo_id: int, db: Annotated[Session, Depends(get_db)]
) -> Pagina[EducadorDoCiclo]:
    with _traduzindo_erros():
        educadores = servico.listar_educadores(db, ciclo_id)
    itens = [EducadorDoCiclo.model_validate(u) for u in educadores]
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


@router.put(
    "/ciclos/{ciclo_id}/educadores",
    response_model=Pagina[EducadorDoCiclo],
    dependencies=[Coordena],
)
def definir_educadores(
    ciclo_id: int,
    dados: EducadoresDoCiclo,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> Pagina[EducadorDoCiclo]:
    """Substitui a lista inteira. So conta ativa com papel `educador`."""
    with _traduzindo_erros():
        educadores, _mudou = servico.definir_educadores(
            db, autor_id=usuario.id, ciclo_id=ciclo_id, usuario_ids=dados.usuario_ids
        )
        itens = [EducadorDoCiclo.model_validate(u) for u in educadores]
    db.commit()
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


# ------------------------------------------------------------------ sessoes
@router.get("/ciclos/{ciclo_id}/sessoes", response_model=Pagina[SessaoNaLista])
def listar_sessoes(
    ciclo_id: int,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
    de: Annotated[date | None, Query()] = None,
    ate: Annotated[date | None, Query()] = None,
    status_: Annotated[Literal["prevista", "cancelada"] | None, Query(alias="status")] = None,
) -> Pagina[SessaoNaLista]:
    """Coordenacao ve todas; educador, as dos seus ciclos. `chamadaFeita`
    mostra o que ainda falta lancar."""
    if not ({"admin", "coordenacao", "educador"} & set(usuario.papeis)):
        raise SEM_PERMISSAO
    _pode_no_ciclo(db, usuario, ciclo_id)
    with _traduzindo_erros():
        sessoes = servico.listar_sessoes(db, ciclo_id, de, ate, status_)
    com_chamada = servico.sessoes_com_chamada(db, [s.id for s in sessoes])
    itens = [_saida_sessao(s, com_chamada) for s in sessoes]
    return Pagina(itens=itens, total=len(itens), pagina=1, tamanho=len(itens))


@router.post(
    "/ciclos/{ciclo_id}/sessoes/gerar",
    response_model=SessoesGeradas,
    dependencies=[Coordena],
)
def gerar_sessoes(
    ciclo_id: int, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> SessoesGeradas:
    """US-20: uma sessao por dia da grade na vigencia. Rodar de novo so
    acrescenta o que faltar."""
    with _traduzindo_erros():
        criadas = servico.gerar_sessoes(db, autor_id=usuario.id, ciclo_id=ciclo_id)
    db.commit()
    total = len(servico.listar_sessoes(db, ciclo_id))
    return SessoesGeradas(criadas=criadas, total=total)


@router.post(
    "/ciclos/{ciclo_id}/sessoes",
    response_model=SessaoNaLista,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Coordena],
)
def criar_sessao(
    ciclo_id: int,
    dados: NovaSessao,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> SessaoNaLista:
    """Sessao avulsa: reposicao ou atividade fora da grade."""
    with _traduzindo_erros():
        sessao = servico.criar_sessao(
            db, autor_id=usuario.id, ciclo_id=ciclo_id, **dados.model_dump()
        )
    db.commit()
    db.refresh(sessao)
    return _saida_sessao(sessao, set())


@router.patch("/sessoes/{sessao_id}", response_model=SessaoNaLista, dependencies=[Coordena])
def situacao_da_sessao(
    sessao_id: int,
    dados: SituacaoDaSessao,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> SessaoNaLista:
    """US-20: `cancelada` (feriado) com motivo, ou `prevista` para reativar."""
    with _traduzindo_erros():
        sessao, _mudou = servico.definir_situacao_sessao(
            db,
            autor_id=usuario.id,
            sessao_id=sessao_id,
            status=dados.status,
            motivo=dados.motivo_cancelamento,
        )
    db.commit()
    db.refresh(sessao)
    return _saida_sessao(sessao, servico.sessoes_com_chamada(db, [sessao.id]))


# ------------------------------------------------------------------ chamada
def _chamada(
    db: Session, sessao: Sessao, linhas: list, atraso: int = 0
) -> Chamada:
    com_chamada = servico.sessoes_com_chamada(db, [sessao.id])
    return Chamada(
        sessao=_saida_sessao(sessao, com_chamada),
        criancas=[LinhaDaChamada.model_validate(linha, from_attributes=True) for linha in linhas],
        atraso_dias=atraso,
        lancamento_atrasado=atraso > servico.DIAS_PARA_ATRASO,
    )


@router.get("/sessoes/{sessao_id}/chamada", response_model=Chamada)
def abrir_chamada(
    sessao_id: int, usuario: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> Chamada:
    """US-21: so as criancas com matricula ativa na data da sessao."""
    _sessao_com_acesso(db, usuario, sessao_id)
    with _traduzindo_erros():
        sessao, linhas = servico.chamada(db, sessao_id)
    return _chamada(db, sessao, linhas)


@router.put("/sessoes/{sessao_id}/chamada", response_model=Chamada)
def lancar_chamada(
    sessao_id: int,
    dados: LancamentoDeChamada,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> Chamada:
    """US-21/US-22. Grava ou corrige; quem lancou vai junto e o momento e do
    banco. Mais de 7 dias depois da sessao volta `lancamentoAtrasado: true`
    — sinaliza, nao impede."""
    _sessao_com_acesso(db, usuario, sessao_id)
    with _traduzindo_erros():
        sessao, linhas, atraso = servico.registrar_chamada(
            db,
            autor_id=usuario.id,
            sessao_id=sessao_id,
            registros=[(r.matricula_id, r.status) for r in dados.registros],
        )
        resposta = _chamada(db, sessao, linhas, atraso)
    db.commit()
    return resposta


# ---------------------------------------------------------------- relatorio
@router.get(
    "/ciclos/{ciclo_id}/frequencia",
    response_model=RelatorioDeFrequencia,
    dependencies=[Coordena],
)
def relatorio(
    ciclo_id: int,
    db: Annotated[Session, Depends(get_db)],
    de: Annotated[date | None, Query()] = None,
    ate: Annotated[date | None, Query()] = None,
    limite_faltas: Annotated[int, Query(ge=1, le=60)] = servico.LIMITE_FALTAS_PADRAO,
) -> RelatorioDeFrequencia:
    """US-24: percentual de presenca por crianca no periodo, na data da
    sessao, e destaque para quem tem `limite_faltas` faltas seguidas."""
    with _traduzindo_erros():
        linhas = servico.relatorio(db, ciclo_id, de, ate)
    return RelatorioDeFrequencia(
        ciclo_id=ciclo_id,
        de=de,
        ate=ate,
        limite_faltas=limite_faltas,
        criancas=[
            FrequenciaDaCrianca(
                matricula_id=linha.matricula_id,
                crianca_id=linha.crianca_id,
                nome=linha.nome,
                presentes=linha.presentes,
                faltas=linha.faltas,
                faltas_justificadas=linha.faltas_justificadas,
                registradas=linha.registradas,
                percentual=linha.percentual,
                faltas_consecutivas=linha.faltas_consecutivas,
                em_alerta=linha.faltas_consecutivas >= limite_faltas,
            )
            for linha in linhas
        ],
    )
