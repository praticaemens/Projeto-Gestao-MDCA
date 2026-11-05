"""Comprovante de lancamento: PDF, JPG ou PNG, ate 10 MB (a mesma regra de
`arquivoComprovanteValido` na tela).

**O tipo e decidido pelos primeiros bytes, nunca pelo `Content-Type` nem pela
extensao** — os dois vem do cliente. Um HTML renomeado para `.pdf` seria
servido de volta como PDF e aberto pelo navegador de quem baixar.
"""

import re
import unicodedata

from fastapi import UploadFile

from app.core.erros import invalido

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
