"""Rate limit de login — contador atomico de janela fixa no Postgres.

Terceira versao do mecanismo; as duas anteriores cairam em revisao adversarial
(plano.md 001, secoes 2.8 e 4). Resumo do porque deste desenho:

- **Nao e contador em memoria.** No plano gratuito do Render o processo dorme
  e sobe de novo o tempo todo; um contador em memoria zera junto.
- **Nao e "contar e depois inserir".** Isso nao e atomico: requisicoes
  concorrentes — que e exatamente o formato de um ataque automatizado —
  passam todas pela contagem antes de qualquer uma gravar.
- **E um `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`.** O Postgres
  serializa no nivel da linha e o `RETURNING` ja devolve o valor pos-
  incremento. Sem advisory lock, sem SERIALIZABLE.

Mora em `services/` e nao em `auth/` porque escreve no banco e commita — e
onde `tarefas.md` da spec 001 (Fase 5) o coloca. O `jwt.py` ficou em `auth/`,
e nao em `core/` como o `tarefas.md` dizia: `core/` guarda o que e transversal
(config, primitivas de senha) e o token so faz sentido ao lado das
dependencias que o consomem. Desvio pequeno, registrado para nao virar
discussao depois.

Trade-off aceito: janela fixa, nao deslizante. Concentrando tentativas na
virada da janela da para chegar perto de 2x o limite num intervalo curto.
Aceito pela simplicidade e pela ausencia total de race condition.
"""

import hashlib
from datetime import UTC, datetime

from sqlalchemy import delete, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.limite_login import LimiteLogin


def _janela_atual(agora: datetime, segundos: int) -> datetime:
    """Inicio do bloco fixo corrente. Ancorado na epoch, para que duas
    instancias do backend concordem sobre onde a janela comeca."""
    epoch = int(agora.timestamp())
    return datetime.fromtimestamp((epoch // segundos) * segundos, tz=UTC)


def chave_de_email(email_normalizado: str) -> str:
    """`sha256` e nao o e-mail em texto: esta tabela so precisa contar, e
    guardar e-mail reconhecivel sem necessidade contraria a minimizacao de
    dados da constituicao secao 1. Sem salt de proposito — nao e senha."""
    digest = hashlib.sha256(email_normalizado.encode("utf-8")).hexdigest()
    return f"email:{digest}"


def chave_de_ip(ip: str) -> str:
    """O IP fica em texto: diferente do e-mail, ele tem uso operacional real
    legivel (bloquear na borda durante um ataque em andamento)."""
    return f"ip:{ip[:70]}"


def _incrementar(db: Session, chave: str, janela: datetime) -> int:
    return db.execute(
        insert(LimiteLogin)
        .values(chave=chave, janela_inicio=janela, contador=1)
        .on_conflict_do_update(
            index_elements=["chave", "janela_inicio"],
            set_={"contador": LimiteLogin.contador + 1},
        )
        .returning(LimiteLogin.contador)
    ).scalar_one()


def dentro_do_limite(db: Session, *, email_normalizado: str, ip: str) -> bool:
    """Incrementa os dois contadores e diz se a tentativa pode prosseguir.

    **Commita por conta propria**, e isso e deliberado: em todo o resto do
    backend quem commita e a rota, mas aqui a contagem precisa sobreviver
    justamente ao caminho de erro — se ela voltasse atras junto com o rollback
    de uma senha errada, o limite nunca contaria nada e a protecao seria
    decorativa. Nesta altura da requisicao nao ha mais nada pendente na
    sessao, entao o commit nao arrasta escrita de outra camada.

    Os dois contadores sao sempre incrementados, mesmo que o primeiro ja
    tenha estourado: nao incrementar o de IP quando o de e-mail estourou
    deixaria um atacante varrer e-mails de graca depois de queimar o
    primeiro.
    """
    settings = get_settings()
    janela = _janela_atual(datetime.now(UTC), settings.login_janela_segundos)

    por_email = _incrementar(db, chave_de_email(email_normalizado), janela)
    por_ip = _incrementar(db, chave_de_ip(ip), janela)

    # Poda oportunista: sem cron no plano gratuito do Render, a limpeza pega
    # carona na propria requisicao. Custa nada — ha indice em `janela_inicio`.
    db.execute(
        delete(LimiteLogin).where(
            LimiteLogin.janela_inicio < text("now() - interval '1 day'")
        )
    )
    db.commit()

    return por_email <= settings.login_limite_por_email and por_ip <= settings.login_limite_por_ip
