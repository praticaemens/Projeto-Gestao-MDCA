"""Comprovante de lancamento ou item: PDF, JPG ou PNG, ate 10 MB (a mesma regra
de `arquivoComprovanteValido` na tela).

**O tipo e decidido pelos primeiros bytes, nunca pelo `Content-Type` nem pela
extensao** — os dois vem do cliente. Um HTML renomeado para `.pdf` seria
servido de volta como PDF e aberto pelo navegador de quem baixar.
"""

import re
import unicodedata
from urllib.parse import quote

from fastapi import Response, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.erros import invalido, nao_encontrado
from app.models.financeiro import Comprovante
from app.services import auditoria

TAMANHO_MAXIMO = 10 * 1024 * 1024
_ASSINATURAS = (
    (b"%PDF-", "application/pdf"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
)
_FALHA = "Escolha PDF, JPG ou PNG de ate 10 MB."


def tipo_pelo_conteudo(inicio: bytes) -> str | None:
    for assinatura, tipo in _ASSINATURAS:
        if inicio.startswith(assinatura):
            return tipo
    return None


def nome_seguro(nome: str | None) -> str:
    """So o nome do arquivo, sem caminho nem caractere de controle."""
    nome = (nome or "").replace("\\", "/").rsplit("/", 1)[-1]
    nome = "".join(c for c in unicodedata.normalize("NFC", nome) if unicodedata.category(c)[0] != "C")
    nome = re.sub(r"\s+", " ", nome).strip(" .")
    return (nome or "comprovante")[:255]


async def ler(arquivo: UploadFile) -> tuple[bytes, str, str]:
    """Le no maximo 10 MB + 1 byte: arquivo maior e recusado sem ser lido
    inteiro para a memoria."""
    conteudo = await arquivo.read(TAMANHO_MAXIMO + 1)
    if not conteudo or len(conteudo) > TAMANHO_MAXIMO:
        raise invalido([{"campo": "arquivo", "erro": _FALHA}], _FALHA)
    tipo = tipo_pelo_conteudo(conteudo[:8])
    if tipo is None:
        raise invalido([{"campo": "arquivo", "erro": _FALHA}], _FALHA)
    return conteudo, tipo, nome_seguro(arquivo.filename)


async def anexar(
    db: Session,
    *,
    alvo,
    entidade: str,
    usuario_id: int,
    arquivo: UploadFile,
) -> None:
    """Anexa ou substitui o comprovante de um lancamento ou item, auditado."""
    conteudo, tipo, nome = await ler(arquivo)
    antes = alvo.comprovante.nome if alvo.comprovante else None
    if alvo.comprovante is None:
        alvo.comprovante = Comprovante(
            nome=nome, tipo_mime=tipo, tamanho=len(conteudo), conteudo=conteudo, enviado_por=usuario_id
        )
    else:
        alvo.comprovante.nome, alvo.comprovante.tipo_mime = nome, tipo
        alvo.comprovante.tamanho, alvo.comprovante.conteudo = len(conteudo), conteudo
        alvo.comprovante.enviado_por, alvo.comprovante.enviado_em = usuario_id, func.now()
    auditoria.registrar(
        db,
        usuario_id=usuario_id,
        acao="anexar_comprovante",
        entidade=entidade,
        entidade_id=alvo.id,
        antes={"comprovante": antes},
        depois={"comprovante": nome},
    )
    db.commit()


def resposta_download(comprovante: Comprovante | None) -> Response:
    if comprovante is None:
        raise nao_encontrado("Comprovante")
    return Response(
        content=comprovante.conteudo,
        media_type=comprovante.tipo_mime,
        headers={
            # `attachment` e `nosniff`: o navegador baixa, nunca interpreta.
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(comprovante.nome)}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


def remover(db: Session, *, alvo, entidade: str, usuario_id: int) -> None:
    if alvo.comprovante is None:
        raise nao_encontrado("Comprovante")
    auditoria.registrar(
        db,
        usuario_id=usuario_id,
        acao="remover_comprovante",
        entidade=entidade,
        entidade_id=alvo.id,
        antes={"comprovante": alvo.comprovante.nome},
        depois={"comprovante": None},
    )
    alvo.comprovante = None
    db.commit()