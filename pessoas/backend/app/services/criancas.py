"""Cadastro de criancas (spec 016). Crianca nunca e excluida (RN01): sai do
projeto ou e desativada, com data e motivo, e tudo vai para a auditoria.

Spec 004 (familias, migration 0011): a crianca pode ser ligada a uma
`familia`, e o cadastro avisa de possivel duplicidade (mesmo nome sem acento
e caixa, mesma data de nascimento) antes de salvar. Spec 005: desativar a
crianca encerra as matriculas ativas dela, senao ela continuaria na chamada."""

from datetime import UTC, date, datetime

from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from app.models.telas import Crianca
from app.schemas.auth import UsuarioAutenticado
from app.schemas.telas import CriancaCriacao, CriancaEdicao
from app.services import familias
from app.services.auditoria import foto, registrar_mudanca
from app.services.escopo import ForaDoEscopo, exigir_projeto, projetos_visiveis, ve_projeto

CAMPOS = ("nome", "nascimento", "responsavel", "projeto_id", "familia_id", "ativo", "motivo_desativacao")


def listar(db: Session, usuario: UsuarioAutenticado, *, incluir_inativas: bool = False) -> list[Crianca]:
    consulta = select(Crianca).order_by(Crianca.nome, Crianca.id)
    if not incluir_inativas:
        consulta = consulta.where(Crianca.ativo)
    visiveis = projetos_visiveis(db, usuario)
    if visiveis is not None:
        consulta = consulta.where(Crianca.projeto_id.in_(visiveis or {-1}))
    return list(db.scalars(consulta))


def obter(db: Session, usuario: UsuarioAutenticado, crianca_id: int) -> Crianca:
    crianca = db.execute(select(Crianca).where(Crianca.id == crianca_id).with_for_update()).scalar_one_or_none()
    if crianca is None or not ve_projeto(db, usuario, crianca.projeto_id):
        raise ForaDoEscopo()
    return crianca


def criar(db: Session, autor: UsuarioAutenticado, dados: CriancaCriacao) -> Crianca:
    if dados.projeto_id is not None:
        exigir_projeto(db, dados.projeto_id, ativo=True)
    if dados.familia_id is not None:
        familias.garantir_familia(db, dados.familia_id)
    # US-13: aviso de possivel duplicidade antes de salvar (409, a tela
    # confirma reenviando com `confirmarDuplicidade`).
    parecidas = familias.conferir_duplicidade(db, dados.nome, dados.nascimento, dados.confirmar_duplicidade)
    novo_id = db.execute(
        insert(Crianca)
        .values(
            nome=dados.nome,
            nascimento=dados.nascimento,
            responsavel=dados.responsavel,
            projeto_id=dados.projeto_id,
            familia_id=dados.familia_id,
        )
        .returning(Crianca.id)
    ).scalar_one()
    crianca = db.get(Crianca, novo_id)
    depois = foto(crianca, CAMPOS)
    if parecidas:
        depois["duplicidade_confirmada"] = parecidas
    registrar_mudanca(db, autor.id, "criar", "crianca", crianca.id, depois=depois)
    return crianca


def editar(db: Session, autor: UsuarioAutenticado, crianca_id: int, dados: CriancaEdicao) -> Crianca:
    crianca = obter(db, autor, crianca_id)
    antes = foto(crianca, CAMPOS)
    enviados = dados.model_fields_set
    for campo in ("nome", "nascimento", "responsavel"):
        if campo in enviados and getattr(dados, campo) is not None:
            setattr(crianca, campo, getattr(dados, campo))
    if crianca.nome != antes["nome"] or crianca.nascimento.isoformat() != antes["nascimento"]:
        familias.conferir_duplicidade(
            db, crianca.nome, crianca.nascimento, dados.confirmar_duplicidade, ignorar_id=crianca.id
        )
    if "projeto_id" in enviados and dados.projeto_id != crianca.projeto_id:
        if dados.projeto_id is not None:
            exigir_projeto(db, dados.projeto_id, ativo=True)
        crianca.projeto_id = dados.projeto_id
    if "familia_id" in enviados and dados.familia_id != crianca.familia_id:
        if dados.familia_id is not None:
            familias.garantir_familia(db, dados.familia_id)
        crianca.familia_id = dados.familia_id
    desativou = False
    if "ativo" in enviados and dados.ativo is not None and dados.ativo != crianca.ativo:
        crianca.ativo = dados.ativo
        if dados.ativo:
            crianca.desativada_em = None
            crianca.motivo_desativacao = None
        else:
            crianca.desativada_em = datetime.now(UTC)
            crianca.motivo_desativacao = dados.motivo
            desativou = True
    db.flush()
    acao = "desativar" if antes["ativo"] and not crianca.ativo else "atualizar"
    registrar_mudanca(db, autor.id, acao, "crianca", crianca.id, antes=antes, depois=foto(crianca, CAMPOS))
    if desativou:
        # Spec 005. Import local: matriculas -> fila -> familias, e este
        # modulo e importado pelo router antes de matriculas existir.
        from app.services import matriculas

        matriculas.encerrar_ativas_da_crianca(
            db,
            autor_id=autor.id,
            crianca_id=crianca.id,
            data=date.today(),
            motivo=crianca.motivo_desativacao or "sem motivo informado",
        )
    return crianca
