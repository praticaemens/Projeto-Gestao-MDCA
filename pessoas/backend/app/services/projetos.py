"""Servico de projetos (spec 002).

Regra que molda este arquivo: **projeto nunca e excluido** (RN01/RN03). Ele
e desativado, continua no historico e continua sendo referenciado pelos
ciclos ja criados e pelo modulo financeiro, que le `pessoas.projeto` direto
no banco, inclusive anos depois. Por isso nao existe funcao de exclusao aqui
— e a role `pessoas_app` tambem nao tem `DELETE` nessa tabela (migration
0002), entao nem por engano.
"""

import enum
from datetime import date, time

from sqlalchemy import Date, cast, delete, exists, func, select
from sqlalchemy.orm import Session

from app.models.ciclo import Ciclo
from app.models.dia_atividade import DiaAtividade
from app.models.eixo_atuacao import EixoAtuacao
from app.models.projeto import Projeto
from app.models.usuario import Usuario
from app.services.auditoria import registrar


class ProjetoNaoEncontrado(Exception):
    pass


class CicloNaoEncontrado(Exception):
    pass


class EixoInexistente(Exception):
    pass


class CicloInvalido(Exception):
    """Erro de regra que so da pra conferir depois de juntar o que ja esta
    salvo com o que veio no PATCH parcial — ex.: so `data_fim` mudou, mas o
    resultado final fica antes de `data_inicio` que ja estava no banco."""


class DiaAtividadeSobreposto(Exception):
    pass


class TransicaoDeStatusInvalida(Exception):
    pass


class ResponsavelInvalido(Exception):
    pass


class CicloEncerrado(Exception):
    """Ciclo encerrado e somente leitura (US-06; linha de 2026-10-29 do
    CONTRATO-PROJETO-CICLO.md). Hipotese, nao regra do contrato: SE a
    resposta a pergunta em aberto #5 dele for que o financeiro usa
    `encerrado` como gatilho da prestacao de contas, o que estava la no
    encerramento nao pode mudar por aqui. Ver P-13 no contrato."""


class RenovacaoInvalida(Exception):
    """Renovacao recusada pelo estado do ciclo anterior (US-07): ele ainda
    nao encerrou, ou ja foi renovado."""


# Fuso da operacao da MDCA: "a data final foi ultrapassada" e no calendario
# local, nao em UTC — as 21h de 15/12 em Brasilia ja e 16/12 em UTC.
FUSO_DA_OPERACAO = "America/Sao_Paulo"


class _NaoEnviado(enum.Enum):
    """Sentinela de PATCH: distingue "campo nao veio" de "veio `null`". So
    `descricao` precisa dela — e o unico campo anulavel editavel; nos outros,
    `None` continua significando "nao mexer"."""

    NAO_ENVIADO = enum.auto()


NAO_ENVIADO = _NaoEnviado.NAO_ENVIADO

# Maquina de estados do ciclo (plano.md 002 secao 7). COMPORTAMENTO
# PROVISORIO ate a resposta da pergunta P-1 da spec 002 (ciclo pode voltar de
# status? quem, com motivo?). So para frente e um passo por vez. A hipotese
# por tras: SE a resposta a pergunta em aberto #5 do CONTRATO-PROJETO-CICLO.md
# for que o financeiro usa `encerrado` como gatilho da prestacao de contas,
# "des-encerrar" ou pular de `planejado` para `encerrado` seria perigoso. O
# contrato NAO afirma isso hoje — e pergunta, nao regra.
TRANSICOES_DE_STATUS: dict[str, frozenset[str]] = {
    "planejado": frozenset({"em_execucao"}),
    "em_execucao": frozenset({"encerrado"}),
    "encerrado": frozenset(),
}


def _conferir_responsavel(db: Session, usuario_id: int) -> None:
    """Responsavel tem de ser uma conta que existe e esta ativa: projeto com
    responsavel desligado e pendencia de renovacao que ninguem ve. Qualquer
    papel serve — provisorio ate a P-5 da spec 002.

    `FOR SHARE` (revisao do PR #12, D-12-4): sem trava, uma desativacao da
    conta que commita entre esta leitura e o commit do projeto deixaria o
    projeto nascer com responsavel inativo. Com ela, a desativacao (UPDATE
    na linha) espera este commit — ou, se commitou antes, esta leitura ja
    ve a conta inativa."""
    usuario = db.execute(
        select(Usuario).where(Usuario.id == usuario_id).with_for_update(read=True)
    ).scalar_one_or_none()
    if usuario is None or not usuario.ativo:
        raise ResponsavelInvalido(
            f"Usuario {usuario_id} nao existe ou esta inativo; nao pode ser responsavel."
        )


def criar_projeto(
    db: Session,
    *,
    autor_id: int | None,
    nome: str,
    tipo: str,
    eixo_atuacao_id: int,
    responsavel_id: int,
    descricao: str | None,
) -> Projeto:
    if db.get(EixoAtuacao, eixo_atuacao_id) is None:
        raise EixoInexistente(f"Eixo de atuacao {eixo_atuacao_id} nao existe.")
    _conferir_responsavel(db, responsavel_id)

    projeto = Projeto(
        nome=nome,
        tipo=tipo,
        eixo_atuacao_id=eixo_atuacao_id,
        responsavel_id=responsavel_id,
        descricao=descricao,
    )
    db.add(projeto)
    db.flush()
    registrar(
        db, autor_id, "criar", "projeto", projeto.id,
        {
            "nome": nome,
            "tipo": tipo,
            "eixo_atuacao_id": eixo_atuacao_id,
            "responsavel_id": responsavel_id,
        },
    )
    return projeto


def atualizar_dados(
    db: Session,
    *,
    autor_id: int | None,
    projeto_id: int,
    nome: str | None = None,
    tipo: str | None = None,
    eixo_atuacao_id: int | None = None,
    responsavel_id: int | None = None,
    descricao: str | None | _NaoEnviado = NAO_ENVIADO,
) -> tuple[Projeto, bool]:
    """Edita nome/tipo/eixo/descricao (nunca `ativo` — isso e `definir_ativo`,
    que audita com um verbo proprio e e preservado como esta por
    `test_coordenacao_desativa_projeto_e_gera_auditoria`).

    `descricao=None` limpa o campo; para nao mexer nele, omita (`NAO_ENVIADO`).

    Mesma trava de `definir_ativo`, pelo mesmo motivo: ler e comparar sem
    `FOR UPDATE` perde a corrida com uma edicao concorrente.
    """
    projeto = db.execute(
        select(Projeto).where(Projeto.id == projeto_id).with_for_update()
    ).scalar_one_or_none()
    if projeto is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")

    if eixo_atuacao_id is not None and db.get(EixoAtuacao, eixo_atuacao_id) is None:
        raise EixoInexistente(f"Eixo de atuacao {eixo_atuacao_id} nao existe.")
    if responsavel_id is not None and responsavel_id != projeto.responsavel_id:
        _conferir_responsavel(db, responsavel_id)

    mudancas: dict[str, object] = {}
    if nome is not None and nome != projeto.nome:
        projeto.nome = nome
        mudancas["nome"] = nome
    if tipo is not None and tipo != projeto.tipo:
        projeto.tipo = tipo
        mudancas["tipo"] = tipo
    if eixo_atuacao_id is not None and eixo_atuacao_id != projeto.eixo_atuacao_id:
        projeto.eixo_atuacao_id = eixo_atuacao_id
        mudancas["eixo_atuacao_id"] = eixo_atuacao_id
    if responsavel_id is not None and responsavel_id != projeto.responsavel_id:
        mudancas["responsavel_id_anterior"] = projeto.responsavel_id
        projeto.responsavel_id = responsavel_id
        mudancas["responsavel_id"] = responsavel_id
    if descricao is not NAO_ENVIADO and descricao != projeto.descricao:
        projeto.descricao = descricao
        mudancas["descricao"] = descricao

    if not mudancas:
        return projeto, False

    db.flush()
    registrar(db, autor_id, "editar", "projeto", projeto.id, mudancas)
    return projeto, True


def definir_ativo(
    db: Session, *, autor_id: int | None, projeto_id: int, ativo: bool
) -> tuple[Projeto, bool]:
    """Liga ou desliga um projeto. Devolve o projeto e se houve mudanca.

    Trava a linha antes de decidir (`FOR UPDATE`), pelo mesmo motivo de
    `usuarios.definir_ativo`: ler o valor e comparar perde a corrida com uma
    operacao concorrente — a desativacao ve "ja esta como eu quero", responde
    "sem mudanca", e o projeto continua ativo sem auditoria nenhuma.

    Nao precisa do advisory lock de admins: nao ha contagem minima a
    preservar aqui, so a linha em si.
    """
    projeto = db.execute(
        select(Projeto).where(Projeto.id == projeto_id).with_for_update()
    ).scalar_one_or_none()
    if projeto is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")

    if projeto.ativo == ativo:
        return projeto, False

    projeto.ativo = ativo
    db.flush()
    registrar(
        db,
        autor_id,
        "ativar" if ativo else "desativar",
        "projeto",
        projeto.id,
        {"nome": projeto.nome, "ativo": ativo},
    )
    return projeto, True


def criar_ciclo(
    db: Session,
    *,
    autor_id: int | None,
    projeto_id: int,
    ano: int,
    data_inicio: date,
    data_fim: date,
    vagas: int,
    renovacao_de_ciclo_id: int | None = None,
) -> Ciclo:
    """`data_fim >= data_inicio` e `vagas > 0` ja vem validado pelo schema
    (sempre os dois presentes na criacao) — aqui so o que o Pydantic nao
    consegue ver: se as FKs apontam para linhas que existem de verdade."""
    if db.get(Projeto, projeto_id) is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")

    if renovacao_de_ciclo_id is not None:
        # FOR UPDATE no anterior serializa duas renovacoes simultaneas do
        # mesmo ciclo: a segunda espera aqui ate a primeira commitar.
        # `populate_existing`: se o ciclo ja estava na sessao (renovar_ciclo o
        # carrega antes), sem isso o SELECT trava a linha mas devolve o objeto
        # antigo do identity map, com o `status` de antes da espera.
        #
        # O lock SOZINHO nao basta para "ja renovado": a renovacao da outra
        # transacao nao altera esta linha, ela INSERE outra apontando para
        # ela, e um SELECT ... FOR UPDATE que esperou devolve as colunas (e o
        # EXISTS de `foi_renovado`) do snapshot tirado ANTES da espera. Por
        # isso a conferencia e um statement separado, logo abaixo, depois do
        # lock — em READ COMMITTED, statement novo e snapshot novo, que ja
        # enxerga o commit de quem segurava o lock (revisao do PR #12, B-12-2).
        anterior = db.execute(
            select(Ciclo)
            .where(Ciclo.id == renovacao_de_ciclo_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()
        if anterior is None:
            raise CicloNaoEncontrado(f"Ciclo {renovacao_de_ciclo_id} (renovacao) nao existe.")
        # RN04: a continuidade e so dentro do mesmo projeto — o CHECK do
        # banco so impede "renovar a si mesmo", nao "renovar ciclo de outro
        # projeto", entao isso e o servico que garante.
        if anterior.projeto_id != projeto_id:
            raise CicloInvalido(
                "O ciclo de renovacao precisa pertencer ao mesmo projeto."
            )
        # US-07: renova-se um ciclo encerrado (provisorio ate a P-7), e uma
        # vez so (provisorio ate a P-6 — regra so aqui, sem indice no banco,
        # para ser facil de desfazer).
        if anterior.status != "encerrado":
            raise RenovacaoInvalida(
                f"So um ciclo encerrado pode ser renovado (o ciclo {anterior.id} "
                f"esta '{anterior.status}')."
            )
        ja_renovado = db.scalar(
            select(exists().where(Ciclo.renovacao_de_ciclo_id == renovacao_de_ciclo_id))
        )
        if ja_renovado:
            raise RenovacaoInvalida(f"O ciclo {anterior.id} ja foi renovado.")

    ciclo = Ciclo(
        projeto_id=projeto_id,
        ano=ano,
        data_inicio=data_inicio,
        data_fim=data_fim,
        vagas=vagas,
        renovacao_de_ciclo_id=renovacao_de_ciclo_id,
    )
    db.add(ciclo)
    db.flush()
    registrar(
        db, autor_id, "criar", "ciclo", ciclo.id,
        {
            "projeto_id": projeto_id,
            "ano": ano,
            "vagas": vagas,
            "renovacao_de_ciclo_id": renovacao_de_ciclo_id,
        },
    )
    return ciclo


def renovar_ciclo(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    ano: int,
    data_inicio: date,
    data_fim: date,
    vagas: int,
) -> Ciclo:
    """US-07: cria o ciclo seguinte do MESMO projeto, apontando para
    `ciclo_id`. O projeto vem do ciclo anterior, nunca do request — e o que
    torna impossivel "renovar" para outro projeto por esta rota."""
    anterior = db.get(Ciclo, ciclo_id)
    if anterior is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return criar_ciclo(
        db,
        autor_id=autor_id,
        projeto_id=anterior.projeto_id,
        ano=ano,
        data_inicio=data_inicio,
        data_fim=data_fim,
        vagas=vagas,
        renovacao_de_ciclo_id=ciclo_id,
    )


def listar_ciclos_do_projeto(db: Session, *, projeto_id: int) -> list[Ciclo]:
    """US-07: historico do projeto em ordem cronologica (pela vigencia, nao
    pelo `ano`, que a spec deixa repetir)."""
    if db.get(Projeto, projeto_id) is None:
        raise ProjetoNaoEncontrado(f"Projeto {projeto_id} nao existe.")
    return list(
        db.scalars(
            select(Ciclo)
            .where(Ciclo.projeto_id == projeto_id)
            .order_by(Ciclo.data_inicio, Ciclo.id)
        ).all()
    )


def hoje_na_operacao(db: Session) -> date:
    """Data de hoje no fuso da MDCA, pelo relogio do banco — a mesma para a
    rotina e para quem conferir depois, sem depender do fuso da maquina."""
    hoje = db.scalar(select(cast(func.timezone(FUSO_DA_OPERACAO, func.now()), Date)))
    # `if`, nao `assert`: com `python -O` o assert some (revisao, S-12-5).
    if hoje is None:
        raise RuntimeError("O banco nao devolveu a data de hoje.")
    return hoje


def encerrar_ciclos_vencidos(db: Session, *, hoje: date | None = None) -> list[int]:
    """US-06: todo ciclo `em_execucao` cuja `data_fim` ja passou vira
    `encerrado`. Devolve os ids encerrados. Acao de sistema (`usuario_id`
    NULL na auditoria, acao `encerrar`).

    So `em_execucao` — provisorio ate a P-9 da spec 002: um `planejado`
    vencido nunca aconteceu, e se o financeiro ler `encerrado` como gatilho
    da prestacao de contas (pergunta #5 do contrato), encerra-lo dispararia
    prestacao de algo que nao rodou. Ele fica como esta ate a MDCA responder.

    `data_fim` e o ultimo dia de atividade, entao encerra no dia SEGUINTE
    (`data_fim < hoje`, no fuso da MDCA) — provisorio ate a P-16. `FOR
    UPDATE` para nao brigar com um PATCH do mesmo ciclo rodando ao mesmo
    tempo.
    """
    if hoje is None:
        hoje = hoje_na_operacao(db)
    vencidos = db.scalars(
        select(Ciclo)
        .where(Ciclo.status == "em_execucao", Ciclo.data_fim < hoje)
        .order_by(Ciclo.id)
        .with_for_update()
    ).all()
    for ciclo in vencidos:
        anterior = ciclo.status
        ciclo.status = "encerrado"
        db.flush()
        registrar(
            db, None, "encerrar", "ciclo", ciclo.id,
            {
                "status_anterior": anterior,
                "status": "encerrado",
                "motivo": "data_fim_ultrapassada",
                "data_fim": ciclo.data_fim.isoformat(),
            },
        )
    return [ciclo.id for ciclo in vencidos]


def atualizar_ciclo(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    vagas: int | None = None,
    status: str | None = None,
) -> tuple[Ciclo, bool]:
    """PATCH parcial. `vagas > 0` e `status` em `STATUS` ja vem validado pelo
    schema; `data_fim >= data_inicio` e conferido AQUI, depois de aplicar as
    mudancas sobre o que ja esta salvo — um request so com `data_fim` nao tem
    como, sozinho, saber se o resultado ainda respeita o `data_inicio`
    antigo (plano.md 2.2, `ck_ciclo_vigencia`).

    `status` so anda conforme `TRANSICOES_DE_STATUS` — a conferencia usa o
    valor travado pelo `FOR UPDATE`, entao duas transicoes concorrentes nao
    passam as duas a partir do mesmo estado de origem."""
    ciclo = db.execute(
        select(Ciclo).where(Ciclo.id == ciclo_id).with_for_update()
    ).scalar_one_or_none()
    if ciclo is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    if ciclo.status == "encerrado":
        raise CicloEncerrado(f"Ciclo {ciclo_id} esta encerrado e e somente leitura.")

    if (
        status is not None
        and status != ciclo.status
        and status not in TRANSICOES_DE_STATUS[ciclo.status]
    ):
        raise TransicaoDeStatusInvalida(
            f"Ciclo nao pode passar de '{ciclo.status}' para '{status}'."
        )

    mudancas: dict[str, object] = {}
    if data_inicio is not None and data_inicio != ciclo.data_inicio:
        ciclo.data_inicio = data_inicio
        mudancas["data_inicio"] = data_inicio.isoformat()
    if data_fim is not None and data_fim != ciclo.data_fim:
        ciclo.data_fim = data_fim
        mudancas["data_fim"] = data_fim.isoformat()
    if vagas is not None and vagas != ciclo.vagas:
        ciclo.vagas = vagas
        mudancas["vagas"] = vagas
    if status is not None and status != ciclo.status:
        mudancas["status_anterior"] = ciclo.status
        ciclo.status = status
        mudancas["status"] = status

    if not mudancas:
        return ciclo, False

    if ciclo.data_fim < ciclo.data_inicio:
        raise CicloInvalido("data_fim nao pode ser anterior a data_inicio.")

    db.flush()
    registrar(db, autor_id, "editar", "ciclo", ciclo.id, mudancas)
    return ciclo, True


def definir_dias_atividade(
    db: Session,
    *,
    autor_id: int | None,
    ciclo_id: int,
    dias: list[tuple[int, time, time]],
) -> list[DiaAtividade]:
    """Reescreve a grade inteira (`DELETE` + `INSERT` na mesma transacao,
    plano.md 2.3/2.2/5) e audita **uma vez** — nao uma linha por dia — como
    acao `definir_dias_atividade` sobre a entidade `ciclo` (o `entidade_id` e
    o id do ciclo, nao de um dia), com `{"antes": [...], "depois": [...]}`.
    Grade identica a atual nao e reescrita nem auditada. `dia_semana` 1-7 e
    `hora_fim > hora_inicio` ja vem validados pelo schema, item a item;
    falta so a sobreposicao DENTRO do proprio request: dois horarios do mesmo
    dia que se cruzam (14:00-17:00 e 15:00-18:00) virariam duas sessoes
    sobrepostas na spec 004. O `UNIQUE (ciclo_id, dia_semana, hora_inicio)`
    do banco so pega o caso particular de inicio igual, e so depois do
    INSERT — conferir aqui cobre os dois e da erro de negocio limpo.

    Trava o ciclo com `FOR UPDATE` antes do `DELETE`: com a grade vazia o
    `DELETE` nao encontra linha e nao toma lock nenhum, entao dois PUTs
    simultaneos (ou um duplo clique) passariam juntos — ou estourando o
    `UNIQUE` em 500, ou fundindo as duas grades em silencio. A trava na linha
    do ciclo serializa a substituicao inteira.
    """
    ciclo = db.execute(
        select(Ciclo).where(Ciclo.id == ciclo_id).with_for_update()
    ).scalar_one_or_none()
    if ciclo is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    if ciclo.status == "encerrado":
        raise CicloEncerrado(f"Ciclo {ciclo_id} esta encerrado e e somente leitura.")

    ordenados = sorted(dias)
    for (dia_a, _, fim_a), (dia_b, inicio_b, _) in zip(ordenados, ordenados[1:], strict=False):
        if dia_a == dia_b and inicio_b < fim_a:
            raise DiaAtividadeSobreposto(
                "A grade enviada tem dois horarios que se sobrepoem no mesmo dia da semana."
            )

    # Lido DEPOIS do lock no ciclo: statement novo, snapshot novo — enxerga
    # a grade que um PUT concorrente ja commitou.
    atuais = list(
        db.scalars(
            select(DiaAtividade)
            .where(DiaAtividade.ciclo_id == ciclo_id)
            .order_by(DiaAtividade.dia_semana, DiaAtividade.hora_inicio)
        ).all()
    )
    antes = [(d.dia_semana, d.hora_inicio, d.hora_fim) for d in atuais]
    if antes == ordenados:
        return atuais

    db.execute(delete(DiaAtividade).where(DiaAtividade.ciclo_id == ciclo_id))
    # Na ordem de `ordenados` (dia, inicio): a resposta do PUT sai na mesma
    # ordem do GET e do caminho "grade identica" acima.
    novos = [
        DiaAtividade(ciclo_id=ciclo_id, dia_semana=dia_semana, hora_inicio=hora_inicio, hora_fim=hora_fim)
        for dia_semana, hora_inicio, hora_fim in ordenados
    ]
    db.add_all(novos)
    db.flush()
    registrar(
        db, autor_id, "definir_dias_atividade", "ciclo", ciclo_id,
        {"antes": _grade_para_auditoria(antes), "depois": _grade_para_auditoria(ordenados)},
    )
    return novos


def _grade_para_auditoria(dias: list[tuple[int, time, time]]) -> list[dict[str, object]]:
    return [
        {
            "dia_semana": dia_semana,
            "hora_inicio": hora_inicio.isoformat(),
            "hora_fim": hora_fim.isoformat(),
        }
        for dia_semana, hora_inicio, hora_fim in dias
    ]


def listar_dias_atividade(db: Session, *, ciclo_id: int) -> list[DiaAtividade]:
    if db.get(Ciclo, ciclo_id) is None:
        raise CicloNaoEncontrado(f"Ciclo {ciclo_id} nao existe.")
    return list(
        db.scalars(
            select(DiaAtividade)
            .where(DiaAtividade.ciclo_id == ciclo_id)
            .order_by(DiaAtividade.dia_semana, DiaAtividade.hora_inicio)
        ).all()
    )
