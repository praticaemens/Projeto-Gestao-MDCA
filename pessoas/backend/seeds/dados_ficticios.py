"""Popula o banco com dados FICTICIOS, para as telas lerem do banco de verdade
em vez de carregarem lista fixa no frontend.

Uso, de dentro de pessoas/backend com o venv ativo:

    python -m seeds.dados_ficticios                 # insere o que faltar
    python -m seeds.dados_ficticios --conferir      # so conta o que ja existe
    python -m seeds.dados_ficticios --desativar     # desliga tudo que e do seed

O que ele cria esta em `seeds/dados.py`, e nada ali corresponde a pessoa ou
atividade real da MDCA (constituicao 1: dado real nunca entra em dev/teste).

Decisoes que valem a leitura:

- **Idempotente, e declarativo.** Rodar dez vezes deixa o banco igual a rodar
  uma: tudo e procurado antes (e-mail, nome do projeto, ano do ciclo) ou
  inserido com ON CONFLICT DO NOTHING. Alem disso, o seed *declara* o estado —
  se um usuario ou projeto do catalogo estiver com `ativo` diferente, ele
  corrige. E por isso que `--desativar` e reversivel: basta rodar o seed.
- **Escreve com a role de runtime** (DATABASE_URL / pessoas_app), nunca com a
  role dona. Se o seed precisar de um privilegio que a aplicacao nao tem, isso
  e um defeito do seed — nao um motivo para trocar de credencial.
- **Gera auditoria** (RN09) em tudo que insere, com `origem: "seed"`. Alem de
  ser a regra, e o que da conteudo para a tela de trilha de auditoria.
- **Nenhuma senha fixa em codigo.** Uma senha aleatoria e sorteada por
  execucao e impressa UMA vez, no fim. `--senha` existe para o banco local,
  onde repetir a senha entre execucoes e conveniente.
- **Conta de seed e reconhecivel:** todo e-mail termina em `@seed.mdca.example`
  (`.example` e reservado pela RFC 2606: nao pode ser registrado, nao resolve
  e nao recebe e-mail). Achar e desligar as contas de seed e um `LIKE`.
- **Banco remoto exige `--confirmar-remoto`, e `production` e recusado
  sempre.** Rodar sem querer contra o Supabase compartilhado com o financeiro
  seria barulho no ambiente dos dois times. As duas travas valem para quem
  escreve: `--conferir` so faz `SELECT count(*)` e roda em qualquer banco.

Familias, responsaveis e criancas (spec 004), fila de espera (003),
matriculas (005) e educadores, sessoes e chamadas (006) entram aqui, todos
pelo servico — mesmas regras e mesma auditoria da tela. `--desativar` nao mexe em crianca: desativar exige
data e motivo do fato (RN07), e "limpar o ambiente" nao e um fato.
"""

import argparse
import secrets
import sys
from datetime import UTC, date, datetime, time

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from seeds import dados

HOSTS_LOCAIS = frozenset({"127.0.0.1", "::1", "localhost", ""})
ORIGEM = "seed"


def _e_local(url: str) -> bool:
    return (make_url(url).host or "").lower() in HOSTS_LOCAIS


def _hosp(url: str) -> str:
    """Host e porta, sem usuario nem senha — isto vai para a tela."""
    u = make_url(url)
    return f"{u.host or '?'}:{u.port or '?'}/{u.database or '?'}"


# --------------------------------------------------------------- insercoes
def _semear_usuarios(db: Session, senha: str, relato: dict[str, int]) -> int | None:
    """Devolve o id do admin do seed, que vira autor das demais insercoes."""
    from app.services import usuarios

    admin_id = None
    for nome, conta, papeis, ativo in dados.USUARIOS:
        email = f"{conta}@{dados.DOMINIO}"
        try:
            usuario = usuarios.criar_usuario(
                db, autor_id=None, nome=nome, email=email, senha=senha, origem=ORIGEM
            )
            usuario_id = usuario.id
            relato["usuarios_criados"] += 1
        except usuarios.EmailJaCadastrado:
            usuario_id = db.scalar(
                select(_Usuario.id).where(_Usuario.email == email.lower())
            )
            relato["usuarios_existentes"] += 1

        for papel in papeis:
            if usuarios.conceder_papel(
                db, autor_id=None, usuario_id=usuario_id, papel_codigo=papel
            ):
                relato["papeis_concedidos"] += 1
            if papel == "admin":
                admin_id = usuario_id

        # O seed DECLARA o estado: se a linha existe com `ativo` diferente do
        # catalogo, ele corrige nos dois sentidos. E o que faz `--desativar`
        # ser reversivel — rodar o seed de novo devolve o ambiente ao padrao.
        # Sempre pelo servico: a trava de "ultimo admin ativo" e a auditoria
        # (RN01: desativa, nao exclui) valem para o seed como para a tela.
        if db.get(_Usuario, usuario_id).ativo != ativo:
            usuarios.definir_ativo(
                db, autor_id=None, usuario_id=usuario_id, ativo=ativo
            )
            relato["usuarios_desativados" if not ativo else "usuarios_reativados"] += 1

    return admin_id


def _semear_organizacao_eixos(db: Session, relato: dict[str, int]) -> None:
    from app.models.organizacao import Organizacao
    from app.models.organizacao_eixo import organizacao_eixo

    organizacao_id = db.scalar(select(Organizacao.id).limit(1))
    if organizacao_id is None:
        return
    for eixo_id in db.scalars(select(_EixoAtuacao.id)).all():
        feito = db.execute(
            insert(organizacao_eixo)
            .values(organizacao_id=organizacao_id, eixo_atuacao_id=eixo_id)
            .on_conflict_do_nothing()
            .returning(organizacao_eixo.c.eixo_atuacao_id)
        ).first()
        if feito is not None:
            relato["eixos_vinculados"] += 1


def _semear_projetos(
    db: Session, autor_id: int | None, relato: dict[str, int]
) -> dict[str, int]:
    from app.services.auditoria import registrar

    eixos = {
        codigo: ident
        for codigo, ident in db.execute(
            select(_EixoAtuacao.codigo, _EixoAtuacao.id)
        ).all()
    }
    por_nome: dict[str, int] = {}

    for nome, tipo, eixo, ativo, descricao in dados.PROJETOS:
        existente = db.scalar(select(_Projeto.id).where(_Projeto.nome == nome))
        if existente is not None:
            por_nome[nome] = existente
            relato["projetos_existentes"] += 1
            if db.get(_Projeto, existente).ativo != ativo:
                _mudar_ativo_projeto(db, existente, ativo, autor_id, relato)
            continue

        novo_id = db.execute(
            insert(_Projeto)
            .values(
                nome=nome,
                tipo=tipo,
                eixo_atuacao_id=eixos[eixo],
                descricao=descricao,
                ativo=ativo,
            )
            .returning(_Projeto.id)
        ).scalar_one()
        por_nome[nome] = novo_id
        relato["projetos_criados"] += 1
        registrar(
            db, autor_id, "criar", "projeto", novo_id,
            {"nome": nome, "tipo": tipo, "origem": ORIGEM},
        )

    return por_nome


def _mudar_ativo_projeto(
    db: Session, projeto_id: int, ativo: bool, autor_id: int | None,
    relato: dict[str, int],
) -> None:
    """Unico caminho para ligar/desligar projeto no seed. Existe para a
    auditoria (RN09) nao depender de quem lembrou de chamar `registrar`:
    na primeira versao o `--desativar` mexeu em 22 projetos sem deixar
    rastro nenhum."""
    from app.services.auditoria import registrar

    db.execute(
        _Projeto.__table__.update().where(_Projeto.id == projeto_id).values(ativo=ativo)
    )
    registrar(
        db, autor_id, "ativar" if ativo else "desativar", "projeto", projeto_id,
        {"ativo": ativo, "origem": ORIGEM},
    )
    relato["projetos_reativados" if ativo else "projetos_desativados"] += 1


def _semear_ciclos(
    db: Session, projetos: dict[str, int], autor_id: int | None, relato: dict[str, int]
) -> dict[tuple[str, int], int]:
    from app.services.auditoria import registrar

    por_chave: dict[tuple[str, int], int] = {}

    for projeto, ano, inicio, fim, vagas, status, renova_de in dados.CICLOS:
        projeto_id = projetos[projeto]
        existente = db.scalar(
            select(_Ciclo.id).where(_Ciclo.projeto_id == projeto_id, _Ciclo.ano == ano)
        )
        if existente is not None:
            por_chave[(projeto, ano)] = existente
            relato["ciclos_existentes"] += 1
            continue

        novo_id = db.execute(
            insert(_Ciclo)
            .values(
                projeto_id=projeto_id,
                ano=ano,
                data_inicio=date.fromisoformat(inicio),
                data_fim=date.fromisoformat(fim),
                vagas=vagas,
                status=status,
                # O ciclo anterior ja foi inserido: a lista esta em ordem
                # cronologica por projeto. Se nao estiver, fica NULL em vez de
                # apontar para o ciclo errado.
                renovacao_de_ciclo_id=por_chave.get((projeto, renova_de))
                if renova_de
                else None,
            )
            .returning(_Ciclo.id)
        ).scalar_one()
        por_chave[(projeto, ano)] = novo_id
        relato["ciclos_criados"] += 1
        registrar(
            db, autor_id, "criar", "ciclo", novo_id,
            {"projeto_id": projeto_id, "ano": ano, "status": status, "origem": ORIGEM},
        )

    return por_chave


def _semear_dias(
    db: Session,
    ciclos: dict[tuple[str, int], int],
    autor_id: int | None,
    relato: dict[str, int],
) -> None:
    from app.services.auditoria import registrar

    for projeto, ano, dia_semana, inicio, fim in dados.DIAS_DE_ATIVIDADE:
        ciclo_id = ciclos.get((projeto, ano))
        if ciclo_id is None:
            continue
        novo_id = db.execute(
            insert(_DiaAtividade)
            .values(
                ciclo_id=ciclo_id,
                dia_semana=dia_semana,
                hora_inicio=time.fromisoformat(inicio),
                hora_fim=time.fromisoformat(fim),
            )
            .on_conflict_do_nothing(
                index_elements=["ciclo_id", "dia_semana", "hora_inicio"]
            )
            .returning(_DiaAtividade.id)
        ).scalar_one_or_none()
        if novo_id is None:
            relato["dias_existentes"] += 1
            continue
        relato["dias_criados"] += 1
        registrar(
            db, autor_id, "criar", "dia_atividade", novo_id,
            {"ciclo_id": ciclo_id, "dia_semana": dia_semana, "origem": ORIGEM},
        )


def _situacao(ativo: bool, data: str | None, motivo: str | None) -> dict:
    if ativo:
        return {"ativo": True}
    return {
        "ativo": False,
        "desativado_em": date.fromisoformat(data),
        "motivo_desativacao": motivo,
    }


def _semear_criancas(db: Session, autor_id: int | None, relato: dict[str, int]) -> None:
    """Familias, responsaveis e criancas (spec 004). Tudo pelo servico, e nao
    por INSERT direto: as regras (contato obrigatorio, situacao coerente,
    duplicidade) e a auditoria valem para o seed como para a tela.

    Procura antes de inserir — familia pelo nome de referencia, responsavel
    pelo nome dentro da familia, crianca por nome + nascimento dentro da
    familia — e declara a situacao: se o catalogo diz inativo e o banco diz
    ativo (ou o contrario), corrige pelo servico, que audita.

    A crianca e a das telas (spec 016), ligada a familia pela `familia_id`
    (spec 004, migration 0011)."""
    from app.services import familias as criancas
    from app.services.auditoria import registrar_mudanca

    familias: dict[str, int] = {}
    for nome_referencia, endereco in dados.FAMILIAS:
        existente = db.scalar(
            select(_Familia.id).where(_Familia.nome_referencia == nome_referencia)
        )
        if existente is None:
            existente = criancas.criar_familia(
                db, autor_id=autor_id, nome_referencia=nome_referencia, endereco=endereco
            ).id
            relato["familias_criadas"] += 1
        familias[nome_referencia] = existente

    for familia, nome, parentesco, telefone, conta, ativo, data, motivo in dados.RESPONSAVEIS:
        familia_id = familias[familia]
        responsavel = db.scalar(
            select(_Responsavel).where(
                _Responsavel.familia_id == familia_id, _Responsavel.nome == nome
            )
        )
        if responsavel is None:
            responsavel = criancas.criar_responsavel(
                db,
                autor_id=autor_id,
                familia_id=familia_id,
                nome=nome,
                parentesco=parentesco,
                telefone=telefone,
                email=f"{conta}@{dados.DOMINIO}" if conta else None,
            )
            relato["responsaveis_criados"] += 1
        if responsavel.ativo != ativo:
            criancas.atualizar_responsavel(
                db,
                autor_id=autor_id,
                responsavel_id=responsavel.id,
                mudancas=_situacao(ativo, data, motivo),
            )
            relato["responsaveis_desativados" if not ativo else "responsaveis_reativados"] += 1

    for familia, nome, nascimento, ativo, data, motivo in dados.CRIANCAS:
        familia_id = familias[familia]
        data_nascimento = date.fromisoformat(nascimento)
        crianca = db.scalar(
            select(_Crianca).where(
                _Crianca.familia_id == familia_id,
                _Crianca.nome == nome,
                _Crianca.nascimento == data_nascimento,
            )
        )
        if crianca is None:
            # Confirmado de proposito: o par de possiveis duplicados do
            # catalogo e intencional, e a auditoria registra que foi visto.
            crianca = criancas.criar_crianca_da_familia(
                db,
                autor_id=autor_id,
                familia_id=familia_id,
                nome=nome,
                nascimento=data_nascimento,
                confirmar_duplicidade=True,
            )
            relato["criancas_criadas"] += 1
        if crianca.ativo != ativo:
            # Mesmo efeito do PATCH das telas (services/criancas.py::editar),
            # com a data do fato do catalogo. O seed roda antes das
            # matriculas: crianca desativada aqui nao tem matricula a encerrar.
            antes = {"ativo": crianca.ativo, "motivo_desativacao": crianca.motivo_desativacao}
            crianca.ativo = ativo
            crianca.desativada_em = (
                None if ativo else datetime.combine(date.fromisoformat(data), time(), tzinfo=UTC)
            )
            crianca.motivo_desativacao = None if ativo else motivo
            db.flush()
            registrar_mudanca(
                db,
                autor_id,
                "reativar" if ativo else "desativar",
                "crianca",
                crianca.id,
                antes=antes,
                depois={"ativo": ativo, "motivo_desativacao": crianca.motivo_desativacao},
            )
            relato["criancas_desativadas" if not ativo else "criancas_reativadas"] += 1


def _semear_fila(db: Session, autor_id: int | None, relato: dict[str, int]) -> None:
    """Fila de espera (spec 003), pelo servico. Procura pelo nome; a
    situacao final (encerrado/admitido) so e aplicada a quem ainda aguarda."""
    from app.services import fila

    projetos = {nome: ident for ident, nome in db.execute(select(_Projeto.id, _Projeto.nome))}
    familias = {
        nome: ident
        for ident, nome in db.execute(select(_Familia.id, _Familia.nome_referencia))
    }
    for nome, contato, projeto, entrou_em, aprovacao, situacao in dados.FILA:
        candidato = db.scalar(select(_FilaEspera).where(_FilaEspera.nome == nome))
        if candidato is None:
            candidato = fila.criar_candidato(
                db,
                autor_id=autor_id,
                nome=nome,
                contato_responsavel=contato,
                projeto_interesse_id=projetos.get(projeto) if projeto else None,
                entrou_em=date.fromisoformat(entrou_em),
                aprovacao_externa=aprovacao,
            )
            relato["candidatos_criados"] += 1
        if candidato.status != "aguardando" or situacao == "aguardando":
            continue
        tipo, *partes = situacao.split(":", 2)
        if tipo == "encerrado":
            fila.encerrar(
                db,
                autor_id=autor_id,
                candidato_id=candidato.id,
                encerrado_em=date.fromisoformat(partes[0]),
                motivo=partes[1],
            )
        else:
            fila.promover(
                db,
                autor_id=autor_id,
                candidato_id=candidato.id,
                familia_id=familias[partes[0]],
                data_nascimento=date.fromisoformat(partes[1]),
                confirmar_duplicidade=True,
            )
        relato["candidatos_movidos"] += 1


def _ciclo_por_nome(db: Session) -> dict[tuple[str, int], int]:
    return {
        (nome, ano): ident
        for ident, nome, ano in db.execute(
            select(_Ciclo.id, _Projeto.nome, _Ciclo.ano).join(
                _Projeto, _Projeto.id == _Ciclo.projeto_id
            )
        )
    }


def _semear_matriculas(db: Session, autor_id: int | None, relato: dict[str, int]) -> None:
    """Matriculas e a transferencia do catalogo (spec 005), pelo servico —
    vagas, pendencia externa e auditoria valem aqui tambem. Uma crianca que
    ja teve matricula naquele ciclo (ativa ou nao) nao ganha outra."""
    from app.services import matriculas

    ciclos = _ciclo_por_nome(db)
    criancas = {nome: ident for ident, nome in db.execute(select(_Crianca.id, _Crianca.nome))}

    def _existente(crianca_id: int, ciclo_id: int):
        return db.scalar(
            select(_Matricula).where(
                _Matricula.crianca_id == crianca_id, _Matricula.ciclo_id == ciclo_id
            )
        )

    for crianca, projeto, ano, entrada in dados.MATRICULAS:
        crianca_id, ciclo_id = criancas[crianca], ciclos[(projeto, ano)]
        if _existente(crianca_id, ciclo_id) is not None:
            continue
        matriculas.matricular(
            db,
            autor_id=autor_id,
            crianca_id=crianca_id,
            ciclo_id=ciclo_id,
            data_entrada=date.fromisoformat(entrada),
            confirmar_sem_vaga=True,
        )
        relato["matriculas_criadas"] += 1

    for crianca, origem, ano_o, destino, ano_d, data, motivo in dados.TRANSFERENCIAS:
        crianca_id = criancas[crianca]
        atual = _existente(crianca_id, ciclos[(origem, ano_o)])
        if atual is None or atual.status != "ativa":
            continue
        matriculas.transferir(
            db,
            autor_id=autor_id,
            matricula_id=atual.id,
            ciclo_destino_id=ciclos[(destino, ano_d)],
            data=date.fromisoformat(data),
            motivo=motivo,
            confirmar_sem_vaga=True,
        )
        relato["transferencias"] += 1


def _status_ficticio(sessao_n: int, matricula_n: int, faltoso: bool, finais: bool) -> str:
    """Padrao fixo, sem sorteio: ~10% de falta e ~5% de justificada. Os
    faltosos do catalogo faltam nas ultimas sessoes (destaque da US-24)."""
    if faltoso and finais:
        return "falta"
    marca = (sessao_n * 7 + matricula_n * 3) % 20
    if marca in (0, 1):
        return "falta"
    if marca == 2:
        return "falta_justificada"
    return "presente"


def _semear_frequencia(db: Session, autor_id: int | None, relato: dict[str, int]) -> None:
    """Educadores, sessoes e chamadas (spec 006), pelo servico. So lanca
    chamada em sessao passada e ainda sem chamada — rodar de novo nao mexe
    no que ja existe."""
    from app.services import frequencia

    ciclos = _ciclo_por_nome(db)
    contas: dict[str, int] = {}
    por_ciclo: dict[int, list[int]] = {}
    for projeto, ano, conta in dados.EDUCADORES_DOS_CICLOS:
        usuario_id = db.scalar(
            select(_Usuario.id).where(_Usuario.email == f"{conta}@{dados.DOMINIO}")
        )
        contas[conta] = usuario_id
        por_ciclo.setdefault(ciclos[(projeto, ano)], []).append(usuario_id)
    for ciclo_id, usuario_ids in por_ciclo.items():
        _, mudou = frequencia.definir_educadores(
            db, autor_id=autor_id, ciclo_id=ciclo_id, usuario_ids=usuario_ids
        )
        relato["ciclos_com_educador"] += int(mudou)

    hoje = date.today()
    for projeto, ano in dados.CICLOS_COM_CHAMADA:
        ciclo_id = ciclos[(projeto, ano)]
        relato["sessoes_criadas"] += frequencia.gerar_sessoes(
            db, autor_id=autor_id, ciclo_id=ciclo_id
        )
        sessoes = [
            s for s in frequencia.listar_sessoes(db, ciclo_id, ate=hoje, status="prevista")
        ]
        feitas = frequencia.sessoes_com_chamada(db, [s.id for s in sessoes])
        lancador = (por_ciclo.get(ciclo_id) or [autor_id])[0]
        for n, sessao in enumerate(sessoes):
            if sessao.id in feitas:
                continue
            _, linhas = frequencia.chamada(db, sessao.id)
            if not linhas:
                continue
            finais = n >= len(sessoes) - 3
            registros = [
                (
                    linha.matricula_id,
                    _status_ficticio(n, j, linha.nome in dados.FALTOSOS, finais),
                )
                for j, linha in enumerate(linhas)
            ]
            frequencia.registrar_chamada(
                db, autor_id=lancador, sessao_id=sessao.id, registros=registros, hoje=hoje
            )
            relato["chamadas_lancadas"] += 1


# ------------------------------------------------------------------ modos
def _conferir(db: Session) -> None:
    from app.models.log_auditoria import LogAuditoria

    linhas = (
        ("usuarios do seed", select(func.count()).select_from(_Usuario).where(
            _Usuario.email.like(f"%@{dados.DOMINIO}"))),
        ("  ...ativos", select(func.count()).select_from(_Usuario).where(
            _Usuario.email.like(f"%@{dados.DOMINIO}"), _Usuario.ativo.is_(True))),
        ("projetos", select(func.count()).select_from(_Projeto)),
        ("  ...ativos", select(func.count()).select_from(_Projeto).where(
            _Projeto.ativo.is_(True))),
        ("ciclos", select(func.count()).select_from(_Ciclo)),
        ("  ...em execucao", select(func.count()).select_from(_Ciclo).where(
            _Ciclo.status == "em_execucao")),
        ("dias de atividade", select(func.count()).select_from(_DiaAtividade)),
        ("familias", select(func.count()).select_from(_Familia)),
        ("responsaveis", select(func.count()).select_from(_Responsavel)),
        ("criancas", select(func.count()).select_from(_Crianca)),
        ("  ...ativas", select(func.count()).select_from(_Crianca).where(
            _Crianca.ativo.is_(True))),
        ("candidatos na fila", select(func.count()).select_from(_FilaEspera)),
        ("matriculas", select(func.count()).select_from(_Matricula)),
        ("  ...ativas", select(func.count()).select_from(_Matricula).where(
            _Matricula.status == "ativa")),
        ("sessoes", select(func.count()).select_from(_Sessao)),
        ("presencas lancadas", select(func.count()).select_from(_Presenca)),
        ("entradas de auditoria", select(func.count()).select_from(LogAuditoria)),
    )
    for rotulo, consulta in linhas:
        print(f"  {rotulo:.<32} {db.scalar(consulta)}")


def _desativar(db: Session, relato: dict[str, int]) -> None:
    """Desliga o que o seed criou. Nao apaga nada: `pessoas_app` nem tem DELETE
    em `usuario` (migration 0002), e RN01 diz que pessoa nao se exclui."""
    from app.services import usuarios

    for usuario_id in db.scalars(
        select(_Usuario.id).where(
            _Usuario.email.like(f"%@{dados.DOMINIO}"), _Usuario.ativo.is_(True)
        )
    ).all():
        try:
            usuarios.definir_ativo(db, autor_id=None, usuario_id=usuario_id, ativo=False)
            relato["usuarios_desativados"] += 1
        except usuarios.UltimoAdminAtivo:
            # O admin de seed e o unico admin ativo do banco: desliga-lo
            # trancaria todo mundo do lado de fora. Fica ligado, e o relato diz.
            relato["admin_mantido"] += 1

    nomes = [nome for nome, *_ in dados.PROJETOS]
    for projeto_id in db.scalars(
        select(_Projeto.id).where(_Projeto.nome.in_(nomes), _Projeto.ativo.is_(True))
    ).all():
        _mudar_ativo_projeto(db, projeto_id, False, None, relato)


# ------------------------------------------------------------------- main
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--senha",
        help="Senha das contas de seed. Sem isto, uma aleatoria e sorteada e "
        "impressa uma vez. Use apenas no banco local.",
    )
    parser.add_argument("--conferir", action="store_true", help="So conta, nao escreve.")
    parser.add_argument(
        "--desativar", action="store_true", help="Desliga usuarios e projetos do seed."
    )
    parser.add_argument(
        "--confirmar-remoto",
        action="store_true",
        help="Exigido quando o banco nao e local (ex.: Supabase).",
    )
    args = parser.parse_args(argv)

    from app.core.config import get_settings

    settings = get_settings()

    # As travas abaixo valem para quem ESCREVE. `--conferir` so faz SELECT
    # count(*) e nao precisa passar por elas: exigir --confirmar-remoto para
    # contar linhas empurra a pessoa a digitar o flag de escrita por habito,
    # que e o oposto do que ele existe para fazer.
    local = _e_local(settings.database_url)

    if not args.conferir:
        if settings.environment == "production":
            print(
                "Recusado: ENVIRONMENT=production. Dado ficticio nao entra em producao.",
                file=sys.stderr,
            )
            return 2

    if not args.conferir and not local and not args.confirmar_remoto:
        print(
            f"Recusado: o banco de destino nao e local ({_hosp(settings.database_url)}).\n"
            "Se e mesmo para semear esse banco, rode de novo com --confirmar-remoto.\n"
            "Lembre que o Supabase e compartilhado com o time do financeiro.",
            file=sys.stderr,
        )
        return 2

    if args.senha and not local and not args.conferir:
        print(
            "Recusado: --senha so em banco local. Fora dele, a senha e sorteada.",
            file=sys.stderr,
        )
        return 2

    _carregar_modelos()

    from app.core.db import SessionLocal
    from app.core.security import EmailInvalido, SenhaInvalida
    from app.services import familias as criancas
    from app.services import fila, frequencia, matriculas, usuarios

    print(f"Banco: {_hosp(settings.database_url)}  (ENVIRONMENT={settings.environment})")

    with SessionLocal() as db:
        if args.conferir:
            _conferir(db)
            return 0

        relato: dict[str, int] = dict.fromkeys(
            (
                "usuarios_criados", "usuarios_existentes", "papeis_concedidos",
                "usuarios_desativados", "usuarios_reativados", "eixos_vinculados",
                "projetos_criados", "projetos_existentes", "projetos_desativados",
                "projetos_reativados", "ciclos_criados", "ciclos_existentes",
                "dias_criados", "dias_existentes", "admin_mantido",
                "familias_criadas", "responsaveis_criados", "responsaveis_desativados",
                "responsaveis_reativados", "criancas_criadas", "criancas_desativadas",
                "criancas_reativadas", "candidatos_criados", "candidatos_movidos",
                "matriculas_criadas", "transferencias", "ciclos_com_educador",
                "sessoes_criadas", "chamadas_lancadas",
            ),
            0,
        )

        # Senha nunca fica em variavel de ambiente nem em arquivo: vive nesta
        # variavel local e some quando o processo termina.
        senha = args.senha or f"Seed-{secrets.token_urlsafe(15)}"

        try:
            if args.desativar:
                _desativar(db, relato)
            else:
                admin_id = _semear_usuarios(db, senha, relato)
                _semear_organizacao_eixos(db, relato)
                projetos = _semear_projetos(db, admin_id, relato)
                ciclos = _semear_ciclos(db, projetos, admin_id, relato)
                _semear_dias(db, ciclos, admin_id, relato)
                _semear_criancas(db, admin_id, relato)
                _semear_fila(db, admin_id, relato)
                _semear_matriculas(db, admin_id, relato)
                _semear_frequencia(db, admin_id, relato)
            db.commit()
        except (
            SenhaInvalida,
            EmailInvalido,
            usuarios.ErroUsuario,
            usuarios.OperacaoConcorrente,
            criancas.ErroDeCadastro,
            fila.ErroDaFila,
            matriculas.ErroDeMatricula,
            frequencia.ErroDeFrequencia,
        ) as erro:
            db.rollback()
            print(f"Nada foi gravado: {erro}", file=sys.stderr)
            return 1
        except SQLAlchemyError as erro:
            # Mensagem neutra: o texto de um erro do SQLAlchemy carrega os
            # parametros do comando, inclusive senha_hash.
            db.rollback()
            print(
                f"Nada foi gravado: o banco recusou a operacao ({type(erro).__name__}).",
                file=sys.stderr,
            )
            return 1

        print()
        for chave, valor in relato.items():
            if valor:
                print(f"  {chave.replace('_', ' '):.<32} {valor}")
        print()
        _conferir(db)

    if not args.desativar and (relato["usuarios_criados"] or args.senha):
        print()
        print(f"  Contas: <conta>@{dados.DOMINIO} (ver seeds/dados.py)")
        print(f"  Senha:  {senha}")
        print("  Esta senha nao fica gravada em lugar nenhum. Anote agora ou rode")
        print("  o seed de novo com --senha, no banco local.")
    return 0


def _carregar_modelos() -> None:
    """Importa os models depois das checagens de ambiente — importar
    `app.core.db` abre o pool de conexoes."""
    global _Usuario, _Projeto, _Ciclo, _DiaAtividade, _EixoAtuacao
    global _Familia, _Responsavel, _Crianca, _FilaEspera, _Matricula, _Sessao, _Presenca
    from app.models.ciclo import Ciclo
    from app.models.telas import Crianca
    from app.models.dia_atividade import DiaAtividade
    from app.models.eixo_atuacao import EixoAtuacao
    from app.models.familia import Familia
    from app.models.fila_espera import FilaEspera
    from app.models.frequencia import Presenca, Sessao
    from app.models.matricula import Matricula
    from app.models.projeto import Projeto
    from app.models.responsavel import Responsavel
    from app.models.usuario import Usuario

    _Usuario, _Projeto, _Ciclo, _DiaAtividade, _EixoAtuacao = (
        Usuario, Projeto, Ciclo, DiaAtividade, EixoAtuacao,
    )
    _Familia, _Responsavel, _Crianca = Familia, Responsavel, Crianca
    _FilaEspera, _Matricula, _Sessao, _Presenca = FilaEspera, Matricula, Sessao, Presenca


if __name__ == "__main__":
    sys.exit(main())
