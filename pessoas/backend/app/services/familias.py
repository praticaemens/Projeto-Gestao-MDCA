"""Servico de familias, responsaveis e das regras de crianca da spec 004.

A `crianca` e a das telas (spec 016, `app/models/telas.py`), com o cadastro
basico em `services/criancas.py`. Este modulo acrescenta o que a spec 004
pede e ela nao tinha:

- **familia** e **responsaveis legais** (US-12): irmaos penduram na mesma
  familia, e o contato do responsavel muda num lugar so para todos;
- **possivel duplicidade** (US-13): mesmo nome (sem acento, caixa ou espaco
  sobrando) e mesma data de nascimento avisam antes de salvar;
- a crianca criada pela promocao da fila de espera (spec 003).

Pessoa nunca e excluida (RN01, constituicao secao 4): responsavel que deixa
de responder pela crianca e desativado, com data do fato e motivo (RN07).
Nenhuma funcao chama commit(); toda escrita audita na mesma transacao.
"""

import unicodedata
from datetime import date
from typing import Any

from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from app.core.security import normalizar_email
from app.models.familia import Familia
from app.models.responsavel import Responsavel
from app.models.telas import Crianca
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


class ErroDeCadastro(Exception):
    """Regra violada; a mensagem e segura para mostrar."""

    codigo = "regra_violada"


class FamiliaNaoEncontrada(ErroDeCadastro):
    codigo = "familia_nao_encontrada"


class ResponsavelNaoEncontrado(ErroDeCadastro):
    codigo = "responsavel_nao_encontrado"


class FamiliaInexistente(ErroDeCadastro):
    """`familiaId` no corpo aponta para familia que nao existe: 422, nao 404."""

    codigo = "familia_inexistente"


class ContatoObrigatorio(ErroDeCadastro):
    codigo = "contato_obrigatorio"


class SituacaoInvalida(ErroDeCadastro):
    codigo = "situacao_invalida"


class DataInvalida(ErroDeCadastro):
    codigo = "data_invalida"


class PossivelDuplicidade(ErroDeCadastro):
    """US-13: aviso antes de salvar, nao bloqueio. Carrega os ids parecidos."""

    codigo = "possivel_duplicidade"

    def __init__(self, ids: list[int]) -> None:
        super().__init__(
            "Ja existe crianca com o mesmo nome e data de nascimento. "
            "Confira o cadastro existente; se for outra crianca, confirme."
        )
        self.ids = ids


# ------------------------------------------------------------ utilitarios
def normalizar_nome(nome: str) -> str:
    """Forma de comparacao da duplicidade: sem acento, sem diferenca de caixa
    e com espacos colapsados. "José  da Silva" e "jose da silva" colidem."""
    sem_acento = "".join(
        c for c in unicodedata.normalize("NFKD", nome) if not unicodedata.combining(c)
    )
    return " ".join(sem_acento.casefold().split())


def _para_json(valor: Any) -> Any:
    return valor.isoformat() if isinstance(valor, date) else valor


def _diff(objeto: Any, mudancas: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {
        campo: {"antes": _para_json(getattr(objeto, campo)), "depois": _para_json(valor)}
        for campo, valor in mudancas.items()
        if getattr(objeto, campo) != valor
    }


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


def garantir_familia(db: Session, familia_id: int) -> Familia:
    # Sem isto a FK estoura como IntegrityError, que vira 500.
    familia = db.get(Familia, familia_id)
    if familia is None:
        raise FamiliaInexistente("Familia inexistente.")
    return familia


def _email(valor: str | None) -> str | None:
    # EmailInvalido (ValueError) sobe para a rota, que responde 422.
    return normalizar_email(valor) if valor is not None else None


def _sem_futuro(data: date, campo: str, hoje: date) -> None:
    if data > hoje:
        raise DataInvalida(f"{campo} nao pode ser no futuro.")


def parecidas(
    db: Session, nome: str, nascimento: date, ignorar_id: int | None = None
) -> list[int]:
    """Ids de criancas com o mesmo nome normalizado e o mesmo nascimento. A
    busca vai pelo indice de `nascimento`; a comparacao do nome e feita aqui
    (capacidade de 150 criancas: nascidas no mesmo dia sao pouquissimas), sem
    `unaccent` no Supabase nem coluna derivada para manter."""
    alvo = normalizar_nome(nome)
    consulta = select(Crianca.id, Crianca.nome).where(Crianca.nascimento == nascimento)
    if ignorar_id is not None:
        consulta = consulta.where(Crianca.id != ignorar_id)
    return sorted(ident for ident, outro in db.execute(consulta).all() if normalizar_nome(outro) == alvo)


def conferir_duplicidade(
    db: Session,
    nome: str,
    nascimento: date,
    confirmar: bool,
    ignorar_id: int | None = None,
) -> list[int]:
    """Levanta `PossivelDuplicidade` se houver parecida e nao veio
    confirmacao; devolve as parecidas (para a auditoria registrar que a
    duplicidade foi vista e confirmada)."""
    ids = parecidas(db, nome, nascimento, ignorar_id)
    if ids and not confirmar:
        raise PossivelDuplicidade(ids)
    return ids


def responsavel_principal(db: Session, familia: Familia) -> str:
    """O nome que vai em `crianca.responsavel` (o que a tela mostra): o
    primeiro responsavel ativo da familia, ou o nome de referencia dela."""
    nome = db.scalar(
        select(Responsavel.nome)
        .where(Responsavel.familia_id == familia.id, Responsavel.ativo.is_(True))
        .order_by(Responsavel.id)
        .limit(1)
    )
    return nome or familia.nome_referencia


def _resolver_situacao(
    atual: Any, mudancas: dict[str, Any], hoje: date
) -> tuple[dict[str, Any], str]:
    """US-15/RN07 sobre o estado FINAL do responsavel: `ativo: false` exige
    data (do fato, nunca futura) e motivo; `ativo: true` reativa e limpa os
    dois. Data/motivo sem `ativo: false` num cadastro ativo e erro."""
    mudancas = dict(mudancas)
    ativo_final = mudancas.get("ativo", atual.ativo)
    if ativo_final:
        if mudancas.get("desativado_em") is not None or mudancas.get("motivo_desativacao") is not None:
            raise SituacaoInvalida("Data e motivo de desativacao so valem com ativo = false.")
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
    """US-12."""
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
    """O endereco e da familia: a mudanca vale para todos os irmaos (US-12)."""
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
    """US-12: nome, parentesco e pelo menos uma forma de contato."""
    if db.get(Familia, familia_id) is None:
        raise FamiliaNaoEncontrada(f"Familia {familia_id} nao existe.")
    email = _email(email)
    if telefone is None and email is None:
        raise ContatoObrigatorio("Informe telefone ou e-mail do responsavel.")
    responsavel = Responsavel(
        familia_id=familia_id, nome=nome, parentesco=parentesco, telefone=telefone, email=email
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
    """Dados e situacao. O contato e conferido no estado final: tirar o
    telefone de quem so tem telefone e 422, nao CheckViolation."""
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
def criar_crianca_da_familia(
    db: Session,
    *,
    autor_id: int | None,
    familia_id: int,
    nome: str,
    nascimento: date,
    confirmar_duplicidade: bool = False,
    hoje: date | None = None,
) -> Crianca:
    """Cria a crianca ja na familia — o caminho da promocao da fila de espera
    (spec 003). `responsavel` (o nome que a tela mostra) sai da familia."""
    familia = garantir_familia(db, familia_id)
    _sem_futuro(nascimento, "A data de nascimento", hoje or date.today())
    ids = conferir_duplicidade(db, nome, nascimento, confirmar_duplicidade)
    novo_id = db.execute(
        insert(Crianca)
        .values(
            nome=nome,
            nascimento=nascimento,
            responsavel=responsavel_principal(db, familia),
            familia_id=familia_id,
        )
        .returning(Crianca.id)
    ).scalar_one()
    crianca = db.get(Crianca, novo_id)
    detalhes: dict[str, Any] = {
        "familia_id": familia_id,
        "nome": nome,
        "nascimento": nascimento.isoformat(),
    }
    if ids:
        detalhes["duplicidade_confirmada"] = ids
    registrar(db, autor_id, "criar", "crianca", crianca.id, detalhes)
    return crianca
