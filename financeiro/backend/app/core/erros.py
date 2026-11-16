"""Erros de dominio no envelope `{"erro": {"codigo", "mensagem", "detalhes"}}`
(`docs/PADROES_TECNICOS.md` secao 2). O frontend reage pelo `codigo`."""

from fastapi import HTTPException, status


def erro(
    status_code: int, codigo: str, mensagem: str, detalhes: list[dict] | None = None
) -> HTTPException:
    return HTTPException(
        status_code=status_code,
        detail={"codigo": codigo, "mensagem": mensagem, "detalhes": detalhes or []},
    )


def nao_encontrado(o_que: str) -> HTTPException:
    return erro(status.HTTP_404_NOT_FOUND, "nao_encontrado", f"{o_que} nao encontrado.")


def invalido(detalhes: list[dict], mensagem: str = "Confira os campos enviados.") -> HTTPException:
    """Mesmo codigo e formato da validacao do Pydantic, para a tela tratar
    erro de regra de negocio e erro de formato no mesmo lugar."""
    return erro(status.HTTP_422_UNPROCESSABLE_ENTITY, "dados_invalidos", mensagem, detalhes)


def conflito(codigo: str, mensagem: str) -> HTTPException:
    return erro(status.HTTP_409_CONFLICT, codigo, mensagem)
