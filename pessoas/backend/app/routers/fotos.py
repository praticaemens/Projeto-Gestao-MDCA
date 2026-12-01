"""Fotos de perfil e capa (spec 017).

Os bytes passam por aqui, nunca por URL publica: a regra do modulo e "nunca
bucket publico", e foto de crianca e dado sensivel. Quem le e quem troca esta
em `app/services/fotos.py`.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.auth.dependencies import UsuarioLogado
from app.core.db import get_db
from app.core.erros import erro, invalido, nao_encontrado
from app.models.foto import TAMANHO_MAXIMO
from app.services import fotos as servico

router = APIRouter(tags=["fotos"])
Db = Annotated[Session, Depends(get_db)]
Tipo = Literal["pessoa", "crianca", "projeto"]

# Cache no navegador, mas `private`: um proxy compartilhado nao pode guardar
# foto de crianca. `must-revalidate` para a troca aparecer no proximo F5.
CACHE = "private, max-age=300, must-revalidate"


def _alvo_ou_404(db: Session, usuario, tipo: str, alvo_id: int, *, escrita: bool) -> None:
    try:
        permitido = (
            servico.pode_trocar(db, usuario, tipo, alvo_id)
            if escrita
            else servico.pode_ver(db, usuario, tipo, alvo_id)
        )
    except servico.AlvoNaoEncontrado:
        raise nao_encontrado("Alvo da foto") from None
    if not permitido:
        # 404 e nao 403: dizer "existe, mas nao e seu" ja entrega dado.
        raise nao_encontrado("Alvo da foto")


@router.get("/fotos/{tipo}")
def listar(tipo: Tipo, usuario: UsuarioLogado, db: Db) -> dict:
    """Ids que tem foto, ja recortados pelo escopo. Sem bytes."""
    return {"alvos": servico.alvos_com_foto(db, usuario, tipo)}


@router.get(
    "/fotos/{tipo}/{alvo_id}",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}}},
)
def obter(tipo: Tipo, alvo_id: int, usuario: UsuarioLogado, db: Db) -> Response:
    _alvo_ou_404(db, usuario, tipo, alvo_id, escrita=False)
    foto = servico.obter(db, tipo, alvo_id)
    if foto is None or foto.conteudo is None:
        raise nao_encontrado("Foto")
    return Response(
        content=foto.conteudo,
        media_type=foto.tipo_mime,
        headers={"Cache-Control": CACHE},
    )


@router.put("/fotos/{tipo}/{alvo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def enviar(
    tipo: Tipo,
    alvo_id: int,
    usuario: UsuarioLogado,
    db: Db,
    arquivo: Annotated[UploadFile, File()],
) -> Response:
    _alvo_ou_404(db, usuario, tipo, alvo_id, escrita=True)
    # Le no maximo o teto + 1 byte: sem isso, um upload de 1 GB entraria
    # inteiro na memoria so para ser recusado depois.
    conteudo = await arquivo.read(TAMANHO_MAXIMO + 1)
    try:
        servico.salvar(db, usuario, tipo, alvo_id, conteudo, arquivo.content_type or "")
    except servico.FotoInvalida as e:
        db.rollback()
        raise invalido([{"campo": "arquivo", "erro": str(e)}], str(e)) from None
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/fotos/{tipo}/{alvo_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover(tipo: Tipo, alvo_id: int, usuario: UsuarioLogado, db: Db) -> Response:
    _alvo_ou_404(db, usuario, tipo, alvo_id, escrita=True)
    if not servico.remover(db, usuario, tipo, alvo_id):
        raise nao_encontrado("Foto")
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
