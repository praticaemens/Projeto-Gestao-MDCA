"""Fotos de perfil e capa (spec 017).

Quem ve e quem troca, por alvo — e a mesma regra de quem ve e edita a
entidade, nao uma regra nova:

| alvo      | ver                                  | trocar                     |
|-----------|--------------------------------------|----------------------------|
| `pessoa`  | `ver_equipe`, ou a propria foto      | a propria, ou `administrar`|
| `crianca` | `ver_criancas` + projeto no escopo   | `gerir` + projeto no escopo|
| `projeto` | projeto no escopo                    | `gerir` + projeto no escopo|

Fora do escopo responde 404, nao 403 — dizer "existe, mas nao e seu" ja
entrega dado (mesma regra de `services/escopo.py`).
"""

from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from app.models.foto import TAMANHO_MAXIMO, TIPOS_MIME, Foto
from app.models.projeto import Projeto
from app.models.telas import Crianca
from app.models.usuario import Usuario
from app.schemas.auth import UsuarioAutenticado
from app.services.auditoria import registrar_mudanca
from app.services.escopo import projetos_visiveis, ve_projeto


class FotoInvalida(Exception):
    pass


class AlvoNaoEncontrado(Exception):
    pass


def _projeto_do_alvo(db: Session, tipo: str, alvo_id: int) -> int | None:
    """Projeto que manda no escopo do alvo. `None` = alvo sem projeto."""
    if tipo == "projeto":
        existe = db.scalar(select(Projeto.id).where(Projeto.id == alvo_id))
        if existe is None:
            raise AlvoNaoEncontrado()
        return alvo_id
    if tipo == "crianca":
        linha = db.execute(select(Crianca.id, Crianca.projeto_id).where(Crianca.id == alvo_id)).first()
        if linha is None:
            raise AlvoNaoEncontrado()
        return linha.projeto_id
    if db.scalar(select(Usuario.id).where(Usuario.id == alvo_id)) is None:
        raise AlvoNaoEncontrado()
    return None


def pode_ver(db: Session, usuario: UsuarioAutenticado, tipo: str, alvo_id: int) -> bool:
    projeto_id = _projeto_do_alvo(db, tipo, alvo_id)
    if tipo == "pessoa":
        return alvo_id == usuario.id or usuario.permissoes.ver_equipe
    if tipo == "crianca" and not usuario.permissoes.ver_criancas:
        return False
    # Crianca sem projeto so aparece para quem ve tudo; `ve_projeto` com
    # `None` ja devolve isso.
    return ve_projeto(db, usuario, projeto_id)


def pode_trocar(db: Session, usuario: UsuarioAutenticado, tipo: str, alvo_id: int) -> bool:
    projeto_id = _projeto_do_alvo(db, tipo, alvo_id)
    if tipo == "pessoa":
        # Trocar a propria foto nao depende de papel nenhum.
        return alvo_id == usuario.id or usuario.permissoes.administrar
    return usuario.permissoes.gerir and ve_projeto(db, usuario, projeto_id)


def obter(db: Session, tipo: str, alvo_id: int) -> Foto | None:
    """Com os bytes: `conteudo` e `deferred` no modelo, entao so vem com o
    `undefer` explicito — quem quer so saber se existe nao paga por eles."""
    return db.scalar(
        select(Foto).where(Foto.tipo == tipo, Foto.alvo_id == alvo_id).options(undefer(Foto.conteudo))
    )


def alvos_com_foto(db: Session, usuario: UsuarioAutenticado, tipo: str) -> list[int]:
    """Quais alvos tem foto, sem carregar um byte. A tela usa para saber onde
    mostrar avatar sem pedir imagem que nao existe.

    Ja sai recortado pelo escopo: a lista nao pode revelar a existencia de
    crianca ou projeto que a pessoa nao enxerga."""
    com_foto = select(Foto.alvo_id).where(Foto.tipo == tipo)

    if tipo == "pessoa":
        if usuario.permissoes.ver_equipe:
            return list(db.scalars(com_foto))
        return list(db.scalars(com_foto.where(Foto.alvo_id == usuario.id)))

    visiveis = projetos_visiveis(db, usuario)
    if tipo == "crianca":
        if not usuario.permissoes.ver_criancas:
            return []
        if visiveis is None:
            return list(db.scalars(com_foto))
        if not visiveis:
            return []
        dentro = select(Crianca.id).where(Crianca.projeto_id.in_(visiveis))
        return list(db.scalars(com_foto.where(Foto.alvo_id.in_(dentro))))

    if visiveis is None:
        return list(db.scalars(com_foto))
    if not visiveis:
        return []
    return list(db.scalars(com_foto.where(Foto.alvo_id.in_(visiveis))))


def salvar(
    db: Session, usuario: UsuarioAutenticado, tipo: str, alvo_id: int, conteudo: bytes, tipo_mime: str
) -> Foto:
    if tipo_mime not in TIPOS_MIME:
        raise FotoInvalida(f"Formato nao aceito. Use {', '.join(TIPOS_MIME)}.")
    if not conteudo:
        raise FotoInvalida("Arquivo vazio.")
    if len(conteudo) > TAMANHO_MAXIMO:
        raise FotoInvalida(f"Imagem acima de {TAMANHO_MAXIMO // 1024} KB. Reduza antes de enviar.")

    foto = db.scalar(select(Foto).where(Foto.tipo == tipo, Foto.alvo_id == alvo_id))
    novo = foto is None
    if novo:
        foto = Foto(tipo=tipo, alvo_id=alvo_id, criado_por=usuario.id)
        db.add(foto)
    foto.conteudo = conteudo
    foto.tipo_mime = tipo_mime
    foto.tamanho = len(conteudo)
    db.flush()
    # So o metadado na trilha: a imagem e o dado pessoal, e ja esta na tabela.
    registrar_mudanca(
        db, usuario.id, "trocar_foto" if not novo else "adicionar_foto", "foto", foto.id,
        depois={"tipo": tipo, "alvo_id": alvo_id, "tamanho": foto.tamanho},
    )
    return foto


def remover(db: Session, usuario: UsuarioAutenticado, tipo: str, alvo_id: int) -> bool:
    """Apagar foto nao e apagar pessoa: direito de imagem retirado pela
    familia e pedido de exclusao (LGPD) precisam funcionar. O cadastro fica."""
    foto = db.scalar(select(Foto).where(Foto.tipo == tipo, Foto.alvo_id == alvo_id))
    if foto is None:
        return False
    registrar_mudanca(
        db, usuario.id, "remover_foto", "foto", foto.id,
        antes={"tipo": tipo, "alvo_id": alvo_id, "tamanho": foto.tamanho},
    )
    db.delete(foto)
    return True
