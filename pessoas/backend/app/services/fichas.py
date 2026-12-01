"""Fichas preenchidas (spec 016). Imutaveis: correcao e ficha nova.

Quem le o que:
- Ficha de Evolucao (conteudo psicossocial, RN08): quem escreveu e
  `psicologo`. Nem `admin` — e a auditoria guarda so o metadado.
- As demais: quem preencheu, `admin` e `coordenacao`.
"""

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.auth.permissoes import ve_tudo
from app.models.dominio import MODELOS_DE_FICHA, MODELOS_PSICOSSOCIAIS, AlvoFicha
from app.models.telas import Crianca, FichaPreenchida
from app.models.usuario import Usuario
from app.schemas.auth import UsuarioAutenticado
from app.schemas.telas import FichaCriacao
from app.services.auditoria import ENTIDADE_FICHA_PSICOSSOCIAL, registrar_mudanca
from app.services.escopo import ForaDoEscopo, exigir_projeto, ve_projeto


class AlvoInvalido(Exception):
    pass


class SoPsicologia(Exception):
    """Tentativa de ESCREVER ficha de conteudo psicossocial sem `atender`."""


def listar(db: Session, usuario: UsuarioAutenticado) -> list[FichaPreenchida]:
    psicologo = "psicologo" in usuario.papeis
    gestao = ve_tudo(usuario.papeis)
    proprias = FichaPreenchida.criado_por == usuario.id
    psicossocial = FichaPreenchida.modelo.in_(MODELOS_PSICOSSOCIAIS)
    condicoes = [proprias]
    if psicologo:
        condicoes.append(psicossocial)
    if gestao:
        condicoes.append(~psicossocial)
    consulta = select(FichaPreenchida).where(or_(*condicoes)).order_by(FichaPreenchida.criado_em.desc())
    return list(db.scalars(consulta))


def criar(db: Session, autor: UsuarioAutenticado, dados: FichaCriacao) -> FichaPreenchida:
    # RN08, e o que o cabecalho deste arquivo ja dizia: ficha de conteudo
    # psicossocial e escrita so pela psicologia. A LEITURA sempre respeitou
    # isso (`listar`, logo acima); a escrita nao conferia nada — a rota pede
    # `preencher_fichas`, que `educador` e quem `gerir` tambem tem. Na
    # pratica, qualquer educador podia gravar uma ficha de evolucao de uma
    # crianca, e depois nao conseguia nem reler o que escreveu.
    #
    # `atender` e a permissao da psicologia (`app/auth/permissoes.py`); usar
    # ela em vez de checar o papel `psicologo` na mao mantem a regra num
    # lugar so.
    if dados.modelo in MODELOS_PSICOSSOCIAIS and not autor.permissoes.atender:
        raise SoPsicologia()
    alvo = MODELOS_DE_FICHA[dados.modelo]
    alvos = list(dict.fromkeys(dados.alvos))
    if alvo == AlvoFicha.PROJETO:
        if dados.projeto_id is None:
            raise AlvoInvalido("Informe o projeto da ficha.")
        exigir_projeto(db, dados.projeto_id)
        if not ve_projeto(db, autor, dados.projeto_id):
            raise ForaDoEscopo()
    else:
        if not alvos:
            raise AlvoInvalido("Escolha ao menos um alvo para a ficha.")
        tabela = Crianca if alvo == AlvoFicha.CRIANCA else Usuario
        existentes = set(db.scalars(select(tabela.id).where(tabela.id.in_(alvos))))
        if existentes != set(alvos):
            raise AlvoInvalido("Algum alvo da ficha nao existe.")
        if alvo == AlvoFicha.CRIANCA and not ve_tudo(autor.papeis):
            projetos = set(db.scalars(select(Crianca.projeto_id).where(Crianca.id.in_(alvos))))
            if not all(ve_projeto(db, autor, p) for p in projetos):
                raise ForaDoEscopo()
    ficha = FichaPreenchida(
        modelo=dados.modelo, projeto_id=dados.projeto_id, alvos=alvos, valores=dados.valores, criado_por=autor.id
    )
    db.add(ficha)
    db.flush()
    entidade = ENTIDADE_FICHA_PSICOSSOCIAL if dados.modelo in MODELOS_PSICOSSOCIAIS else "ficha"
    # So o metadado: as respostas sao dado pessoal e ja estao na propria ficha.
    registrar_mudanca(
        db, autor.id, "preencher", entidade, ficha.id,
        depois={"modelo": ficha.modelo, "projeto_id": ficha.projeto_id, "alvos": alvos},
    )
    return ficha
