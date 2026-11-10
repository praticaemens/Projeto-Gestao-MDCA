"""Rotas dos parametros institucionais e da trilha de auditoria (spec 001,
US-01 e US-03).

Permissoes, da tabela de `specs/001-cadastro-usuario-acesso/spec.md`:

| Recurso                   | admin   | coordenacao | educador | psicologo |
|---------------------------|---------|-------------|----------|-----------|
| Parametros institucionais | CRUD    | leitura     | leitura  | leitura   |
| Auditoria                 | leitura | leitura     | —        | —         |

A auditoria so tem `GET`: ninguem edita nem apaga registro (RN14), e a role
`pessoas_app` nem tem `UPDATE`/`DELETE` em `log_auditoria` (migration 0001).
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado, exige_papeis
from app.core.db import get_db
from app.models.log_auditoria import LogAuditoria
from app.models.usuario import Usuario
from app.schemas.auditoria import RegistroDeAuditoria
from app.schemas.comum import Pagina
from app.schemas.organizacao import AtualizacaoDeOrganizacao, OrganizacaoNaTela
from app.schemas.paginacao import Paginacao, paginacao
from app.schemas.projeto import EixoNaLista
from app.services import organizacao as servico
from app.services.auditoria import ENTIDADES_CONFIDENCIAIS

router = APIRouter(tags=["organizacao"])

SoAdmin = Depends(exige_papeis("admin"))
LeAuditoria = Depends(exige_papeis("admin", "coordenacao"))


def _na_tela(db: Session) -> OrganizacaoNaTela:
    try:
        organizacao = servico.obter(db)
    except servico.OrganizacaoAusente as erro:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": erro.codigo, "mensagem": str(erro)},
        ) from None
    return OrganizacaoNaTela(
        id=organizacao.id,
        nome=organizacao.nome,
        capacidade_maxima_atendimento=organizacao.capacidade_maxima_atendimento,
        horario_funcionamento=organizacao.horario_funcionamento,
        eixos=[EixoNaLista.model_validate(e) for e in servico.eixos_de(db, organizacao.id)],
        atualizado_em=organizacao.atualizado_em,
    )


@router.get("/organizacao", response_model=OrganizacaoNaTela)
def obter_organizacao(
    _: UsuarioLogado, db: Annotated[Session, Depends(get_db)]
) -> OrganizacaoNaTela:
    return _na_tela(db)


@router.patch("/organizacao", response_model=OrganizacaoNaTela, dependencies=[SoAdmin])
def atualizar_organizacao(
    dados: AtualizacaoDeOrganizacao,
    usuario: UsuarioLogado,
    db: Annotated[Session, Depends(get_db)],
) -> OrganizacaoNaTela:
    enviados = dados.model_dump(include=dados.model_fields_set)
    eixo_ids = enviados.pop("eixo_ids", None)
    try:
        servico.atualizar(db, autor_id=usuario.id, mudancas=enviados, eixo_ids=eixo_ids)
    except servico.OrganizacaoAusente as erro:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"codigo": erro.codigo, "mensagem": str(erro)},
        ) from None
    except servico.ErroDeOrganizacao as erro:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"codigo": erro.codigo, "mensagem": str(erro)},
        ) from None
    db.commit()
    # Relido: `atualizado_em` e do trigger, nao do ORM.
    db.expire_all()
    return _na_tela(db)


@router.get("/auditoria", response_model=Pagina[RegistroDeAuditoria], dependencies=[LeAuditoria])
def listar_auditoria(
    db: Annotated[Session, Depends(get_db)],
    pag: Annotated[Paginacao, Depends(paginacao)],
    entidade: Annotated[str | None, Query(max_length=50)] = None,
    entidade_id: Annotated[int | None, Query()] = None,
    usuario_id: Annotated[int | None, Query(description="Quem fez")] = None,
    desde: Annotated[datetime | None, Query(description="Inclusive, ISO 8601")] = None,
    ate: Annotated[datetime | None, Query(description="Exclusive, ISO 8601")] = None,
) -> Pagina[RegistroDeAuditoria]:
    """Trilha de auditoria (US-03), da mais recente para a mais antiga."""
    consulta = select(LogAuditoria)
    if entidade is not None:
        consulta = consulta.where(LogAuditoria.entidade == entidade.strip().lower())
    if entidade_id is not None:
        consulta = consulta.where(LogAuditoria.entidade_id == entidade_id)
    if usuario_id is not None:
        consulta = consulta.where(LogAuditoria.usuario_id == usuario_id)
    if desde is not None:
        consulta = consulta.where(LogAuditoria.ocorrido_em >= desde)
    if ate is not None:
        consulta = consulta.where(LogAuditoria.ocorrido_em < ate)

    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    sub = consulta.order_by(LogAuditoria.ocorrido_em.desc(), LogAuditoria.id.desc()).limit(
        pag.tamanho
    ).offset(pag.deslocamento).subquery()
    linhas = db.execute(
        select(sub, Usuario.nome)
        .outerjoin(Usuario, Usuario.id == sub.c.usuario_id)
        .order_by(sub.c.ocorrido_em.desc(), sub.c.id.desc())
    ).all()

    return Pagina(
        itens=[
            RegistroDeAuditoria(
                id=linha.id,
                usuario_id=linha.usuario_id,
                usuario_nome=linha.nome,
                acao=linha.acao,
                entidade=linha.entidade,
                entidade_id=linha.entidade_id,
                ocorrido_em=linha.ocorrido_em,
                # Defesa em profundidade (RN08): o `registrar()` ja grava
                # NULL para entidade confidencial; a leitura garante de novo.
                detalhes=None
                if linha.entidade in ENTIDADES_CONFIDENCIAIS
                else linha.detalhes_json,
            )
            for linha in linhas
        ],
        total=total,
        pagina=pag.pagina,
        tamanho=pag.tamanho,
    )
