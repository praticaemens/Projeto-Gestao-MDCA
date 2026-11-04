"""Servico de familias, responsaveis e criancas (spec 004).

Regra que molda este arquivo: **pessoa nunca e excluida** (RN01 e
constituicao secao 4). Crianca e responsavel sao desativados com data do
fato e motivo (RN07) e podem ser reativados; familia nem tem estado. Nao
existe funcao de exclusao aqui, e a role `pessoas_app` nao tem `DELETE`
nessas tabelas (migration 0008) — nem por engano.

Mesmo desenho de `services/projetos.py`: toda escrita chama `registrar()` na
mesma transacao, nenhuma funcao chama commit(), e toda alteracao trava a
linha (`FOR UPDATE`) antes de ler o "antes" da auditoria.
"""

import unicodedata
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import normalizar_email
from app.models.crianca import Crianca
from app.models.familia import Familia
from app.models.responsavel import Responsavel
from app.services.auditoria import registrar

CAMPOS_DE_FAMILIA = ("nome_referencia", "endereco")
CAMPOS_DE_RESPONSAVEL = (
    "nome",
    "parentesco",
    "telefone",
    "email",
    "ativo",
    "desativado_em",
    "motivo_desativacao",
)
CAMPOS_DE_CRIANCA = (
    "familia_id",
    "nome",
    "data_nascimento",
    "ativo",
    "desativado_em",
    "motivo_desativacao",
)


class ErroDeCadastro(Exception):
    """Regra violada; a mensagem e segura para mostrar. `codigo` e o que o
    frontend le (PADROES_TECNICOS.md secao 2)."""

    codigo = "regra_violada"


class FamiliaNaoEncontrada(ErroDeCadastro):
    codigo = "familia_nao_encontrada"


class ResponsavelNaoEncontrado(ErroDeCadastro):
    codigo = "responsavel_nao_encontrado"


class CriancaNaoEncontrada(ErroDeCadastro):
    codigo = "crianca_nao_encontrada"


class FamiliaInexistente(ErroDeCadastro):
    """`familiaId` no corpo aponta para familia que nao existe: 422, nao 404
    — o recurso da URL existe, o que esta errado e o dado enviado."""

    codigo = "familia_inexistente"


class ContatoObrigatorio(ErroDeCadastro):
    codigo = "contato_obrigatorio"


class SituacaoInvalida(ErroDeCadastro):
    codigo = "situacao_invalida"


class DataInvalida(ErroDeCadastro):
    codigo = "data_invalida"


class PossivelDuplicidade(ErroDeCadastro):
    """US-13: aviso antes de salvar, nao bloqueio. Carrega os ids dos
    cadastros parecidos para a tela mostrar."""

    codigo = "possivel_duplicidade"

    def __init__(self, ids: list[int]) -> None:
        super().__init__(
            "Ja existe crianca com o mesmo nome e data de nascimento. "
            "Confira o cadastro existente; se for outra crianca, confirme."
        )
        self.ids = ids


# ------------------------------------------------------------ utilitarios
def normalizar_nome(nome: str) -> str:
    """Forma de comparacao para a deteccao de duplicidade (plano.md 004
    secao 4): sem acento, sem diferenca de caixa e com espacos colapsados.
    "José  da Silva" e "jose da silva" colidem. Nao e o que se grava."""
    sem_acento = "".join(
        c for c in unicodedata.normalize("NFKD", nome) if not unicodedata.combining(c)
    )
    return " ".join(sem_acento.casefold().split())


def _para_json(valor: Any) -> Any:
    # `detalhes_json` e JSONB: date nao serializa sozinho.
    if isinstance(valor, date):
        return valor.isoformat()
    return valor


def _diff(objeto: Any, mudancas: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """So o que de fato muda, no formato `{campo: {antes, depois}}`."""
    return {
        campo: {"antes": _para_json(getattr(objeto, campo)), "depois": _para_json(valor)}
        for campo, valor in mudancas.items()
        if getattr(objeto, campo) != valor
    }


def _como_json(campos: dict[str, Any]) -> dict[str, Any]:
    return {campo: _para_json(valor) for campo, valor in campos.items()}


def _travar(db: Session, modelo: type, ident: int, erro: type[ErroDeCadastro]) -> Any:
    linha = db.execute(
        select(modelo)
        .where(modelo.id == ident)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if linha is None:
        raise erro(f"{modelo.__name__} {ident} nao existe.")
    return linha


def _garantir_familia(db: Session, familia_id: int) -> None:
    # Sem isto a FK estoura como IntegrityError, que vira 500.
    if db.get(Familia, familia_id) is None:
        raise FamiliaInexistente("Familia inexistente.")


def _email(valor: str | None) -> str | None:
    # EmailInvalido (ValueError) sobe para a rota, que responde 422.
    return normalizar_email(valor) if valor is not None else None


def _sem_futuro(data: date, campo: str, hoje: date) -> None:
    if data > hoje:
        raise DataInvalida(f"{campo} nao pode ser no futuro.")


def _resolver_situacao(
    atual: Any, mudancas: dict[str, Any], hoje: date
) -> tuple[dict[str, Any], str]:
    """Aplica as regras de US-15/RN07 sobre o estado FINAL (o que veio somado
    ao que ja esta gravado) e devolve as mudancas completas e a `acao` da
    auditoria.

    - `ativo: false` exige data e motivo; a data e a do fato e nao pode ser
      futura (registro retroativo e normal).
    - `ativo: true` reativa e limpa data e motivo — o CHECK do banco exige, e
      o historico da saida fica na auditoria.
    - Data/motivo sem `ativo: false` num cadastro ativo e erro, nao silencio.
    - Num cadastro ja inativo, data e motivo podem ser corrigidos.
    """
    mudancas = dict(mudancas)
    ativo_final = mudancas.get("ativo", atual.ativo)

    if ativo_final:
        if mudancas.get("desativado_em") is not None or mudancas.get(
            "motivo_desativacao"
        ) is not None:
            raise SituacaoInvalida(
                "Data e motivo de desativacao so valem com ativo = false."
            )
        if not atual.ativo:
            mudancas["desativado_em"] = None
            mudancas["motivo_desativacao"] = None
    else:
        data = mudancas.get("desativado_em", atual.desativado_em)
        motivo = mudancas.get("motivo_desativacao", atual.motivo_desativacao)
        if data is None or not motivo:
            raise SituacaoInvalida("Desativar exige a data do fato e o motivo.")
        _sem_futuro(data, "A data de desativacao", hoje)
        mudancas["desativado_em"] = data
        mudancas["motivo_desativacao"] = motivo

    if ativo_final != atual.ativo:
        acao = "reativar" if ativo_final else "desativar"
    else:
        acao = "atualizar"
    return mudancas, acao


# ------------------------------------------------------------------ familia
def criar_familia(
    db: Session, *, autor_id: int | None, nome_referencia: str, endereco: str | None = None
) -> Familia:
    """US-12. Passa a existir e pode receber responsaveis e criancas."""
    familia = Familia(nome_referencia=nome_referencia, endereco=endereco)
    db.add(familia)
    db.flush()
    registrar(
        db,
        autor_id,
        "criar",
        "familia",
        familia.id,
        {"nome_referencia": nome_referencia, "endereco": endereco},
    )
    return familia


def atualizar_familia(
    db: Session, *, autor_id: int | None, familia_id: int, mudancas: dict[str, Any]
) -> tuple[Familia, bool]:
    """Edita nome de referencia e endereco. O endereco e da familia, entao a
    mudanca vale para todos os irmaos (US-12)."""
    desconhecidos = set(mudancas) - set(CAMPOS_DE_FAMILIA)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")

    familia = _travar(db, Familia, familia_id, FamiliaNaoEncontrada)
    diff = _diff(familia, mudancas)
    if not diff:
        return familia, False

    for campo, valor in mudancas.items():
        setattr(familia, campo, valor)
    db.flush()
    registrar(db, autor_id, "atualizar", "familia", familia.id, diff)
    return familia, True


# -------------------------------------------------------------- responsavel
def criar_responsavel(
    db: Session,
    *,
    autor_id: int | None,
    familia_id: int,
    nome: str,
    parentesco: str,
    telefone: str | None = None,
    email: str | None = None,
) -> Responsavel:
    """US-12: nome, parentesco e pelo menos uma forma de contato. Nasce
    ativo, pendurado na familia — nao na crianca."""
    if db.get(Familia, familia_id) is None:
        raise FamiliaNaoEncontrada(f"Familia {familia_id} nao existe.")
    email = _email(email)
    if telefone is None and email is None:
        raise ContatoObrigatorio("Informe telefone ou e-mail do responsavel.")

    responsavel = Responsavel(
        familia_id=familia_id,
        nome=nome,
        parentesco=parentesco,
        telefone=telefone,
        email=email,
    )
    db.add(responsavel)
    db.flush()
    registrar(
        db,
        autor_id,
        "criar",
        "responsavel",
        responsavel.id,
        {
            "familia_id": familia_id,
            "nome": nome,
            "parentesco": parentesco,
            "telefone": telefone,
            "email": email,
        },
    )
    return responsavel


def atualizar_responsavel(
    db: Session,
    *,
    autor_id: int | None,
    responsavel_id: int,
    mudancas: dict[str, Any],
    hoje: date | None = None,
) -> tuple[Responsavel, bool]:
    """Edita dados e situacao. O contato e conferido no estado final: tirar
    o telefone de quem so tem telefone e 422, nao CheckViolation."""
    desconhecidos = set(mudancas) - set(CAMPOS_DE_RESPONSAVEL)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")

    responsavel = _travar(db, Responsavel, responsavel_id, ResponsavelNaoEncontrado)
    mudancas = dict(mudancas)
    if "email" in mudancas:
        mudancas["email"] = _email(mudancas["email"])
    if (
        mudancas.get("telefone", responsavel.telefone) is None
        and mudancas.get("email", responsavel.email) is None
    ):
        raise ContatoObrigatorio("O responsavel precisa manter telefone ou e-mail.")

    mudancas, acao = _resolver_situacao(responsavel, mudancas, hoje or date.today())
    diff = _diff(responsavel, mudancas)
    if not diff:
        return responsavel, False

    for campo, valor in mudancas.items():
        setattr(responsavel, campo, valor)
    db.flush()
    registrar(db, autor_id, acao, "responsavel", responsavel.id, diff)
    return responsavel, True


# ------------------------------------------------------------------ crianca
def _parecidas(
    db: Session, nome: str, data_nascimento: date, ignorar_id: int | None = None
) -> list[int]:
    """Ids de criancas com o mesmo nome normalizado e a mesma data. A busca
    vai pelo indice de `data_nascimento` e a comparacao do nome e feita aqui:
    com capacidade de 150 criancas, nascidas no mesmo dia sao pouquissimas, e
    isso dispensa `unaccent` no Supabase e coluna derivada para manter."""
    alvo = normalizar_nome(nome)
    consulta = select(Crianca.id, Crianca.nome).where(
        Crianca.data_nascimento == data_nascimento
    )
    if ignorar_id is not None:
        consulta = consulta.where(Crianca.id != ignorar_id)
    return sorted(
        ident for ident, outro in db.execute(consulta).all() if normalizar_nome(outro) == alvo
    )


def criar_crianca(
    db: Session,
    *,
    autor_id: int | None,
    familia_id: int,
    nome: str,
    data_nascimento: date,
    confirmar_duplicidade: bool = False,
    hoje: date | None = None,
) -> Crianca:
    """US-13. Nasce ativa. Possivel duplicata levanta `PossivelDuplicidade`
    a menos que `confirmar_duplicidade` venha ligado — e, quando vem, a
    auditoria guarda quais cadastros a coordenacao viu e confirmou."""
    _garantir_familia(db, familia_id)
    _sem_futuro(data_nascimento, "A data de nascimento", hoje or date.today())

    parecidas = _parecidas(db, nome, data_nascimento)
    if parecidas and not confirmar_duplicidade:
        raise PossivelDuplicidade(parecidas)

    crianca = Crianca(familia_id=familia_id, nome=nome, data_nascimento=data_nascimento)
    db.add(crianca)
    db.flush()
    detalhes = _como_json(
        {"familia_id": familia_id, "nome": nome, "data_nascimento": data_nascimento}
    )
    if parecidas:
        detalhes["duplicidade_confirmada"] = parecidas
    registrar(db, autor_id, "criar", "crianca", crianca.id, detalhes)
    return crianca


def atualizar_crianca(
    db: Session,
    *,
    autor_id: int | None,
    crianca_id: int,
    mudancas: dict[str, Any],
    confirmar_duplicidade: bool = False,
    hoje: date | None = None,
) -> tuple[Crianca, bool]:
    """Edita dados, troca de familia, desativa (US-15) e reativa. Uma
    auditoria por chamada, com `acao` desativar/reativar quando a situacao
    muda — e o que a consulta "quantas vezes saiu e voltou" filtra."""
    desconhecidos = set(mudancas) - set(CAMPOS_DE_CRIANCA)
    if desconhecidos:
        raise ValueError(f"Campos nao editaveis: {sorted(desconhecidos)}")
    hoje = hoje or date.today()

    crianca = _travar(db, Crianca, crianca_id, CriancaNaoEncontrada)
    if "familia_id" in mudancas:
        _garantir_familia(db, mudancas["familia_id"])
    if "data_nascimento" in mudancas:
        _sem_futuro(mudancas["data_nascimento"], "A data de nascimento", hoje)

    mudancas, acao = _resolver_situacao(crianca, mudancas, hoje)
    diff = _diff(crianca, mudancas)
    if not diff:
        return crianca, False

    parecidas: list[int] = []
    if "nome" in diff or "data_nascimento" in diff:
        parecidas = _parecidas(
            db,
            mudancas.get("nome", crianca.nome),
            mudancas.get("data_nascimento", crianca.data_nascimento),
            ignorar_id=crianca.id,
        )
        if parecidas and not confirmar_duplicidade:
            raise PossivelDuplicidade(parecidas)

    for campo, valor in mudancas.items():
        setattr(crianca, campo, valor)
    db.flush()
    detalhes: dict[str, Any] = dict(diff)
    if parecidas:
        detalhes["duplicidade_confirmada"] = parecidas
    registrar(db, autor_id, acao, "crianca", crianca.id, detalhes)
    if acao == "desativar":
        # Spec 005: a crianca desativada sai das matriculas ativas na mesma
        # transacao, senao continuaria aparecendo na chamada. Import local:
        # matriculas -> fila -> criancas faria um ciclo de import.
        from app.services import matriculas

        matriculas.encerrar_ativas_da_crianca(
            db,
            autor_id=autor_id,
            crianca_id=crianca.id,
            data=crianca.desativado_em,
            motivo=crianca.motivo_desativacao,
        )
    return crianca, True
