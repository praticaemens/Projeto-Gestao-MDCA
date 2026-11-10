"""Primitivas de seguranca usadas em mais de um lugar (plano.md 001 secoes 2.5 e 4).

Nenhum outro arquivo reimplementa normalizacao de e-mail nem hash de senha.

Historico curto, porque as duas decisoes abaixo parecem exageradas sem ele:
- Duas normalizacoes divergentes ja criaram contas duplicadas. Validado contra
  o banco real em 2026-09-15: o indice antigo `lower(trim(email))` aceitou o
  mesmo e-mail com TAB, com espaco nao-quebravel e com acento em NFD.
- A revisao adversarial seguinte criou 84 contas visualmente identicas usando
  caracteres invisiveis (fillers Hangul, seletores de variacao, bloco de tags)
  que passavam tanto no Python quanto no CHECK do banco. Perseguir lista de
  caracteres invisiveis e corrida perdida: o e-mail passou a ser ASCII.
"""

import secrets
import unicodedata

from email_validator import EmailNotValidError, validate_email
from passlib.context import CryptContext

# Decisao tecnica, nao regra do cliente — ver plano.md 001 secao 4.
TAMANHO_MINIMO_SENHA = 12
# bcrypt ignora tudo depois do 72o byte: duas senhas com os mesmos 72 bytes
# iniciais seriam a mesma senha. Recusar, em vez de truncar em silencio.
TAMANHO_MAXIMO_SENHA_BYTES = 72

_contexto_senha = CryptContext(schemes=["bcrypt"], deprecated="auto")


class EmailInvalido(ValueError):
    """Mensagem segura para mostrar a quem digitou."""


class SenhaInvalida(ValueError):
    """Mensagem segura para mostrar a quem digitou — nunca contem a senha."""


def _gerar_hash_dummy() -> str:
    """Hash descartavel usado quando o e-mail do login nao existe.

    Mitigacao de timing attack (plano.md 001 secao 4): sem isto, um e-mail
    inexistente responde em microssegundos e um existente paga as dezenas ou
    centenas de milissegundos do bcrypt — da para descobrir quem trabalha na
    ONG so cronometrando, mesmo com a mensagem de erro identica.

    Gerado com `hash_senha`, e nao com um custo menor: um dummy mais barato
    que o real reabre a mesma distincao por tempo, so que mais sutil. A senha
    de origem e aleatoria e jogada fora — ninguem consegue logar com ela.
    """
    return _contexto_senha.hash(secrets.token_urlsafe(32))


# Calculado uma vez na importacao do modulo (custa um bcrypt no startup, nao
# um por requisicao).
HASH_DUMMY = _gerar_hash_dummy()


def normalizar_email(email: str, *, permitir_dominio_reservado: bool = False) -> str:
    """Forma canonica do e-mail: e o que `usuario.email` guarda e o que o login
    compara por igualdade. Levanta `EmailInvalido` se nao for um e-mail valido.

    - Parte local **so ASCII** (`allow_smtputf8=False`), em minusculas.
    - Dominio convertido para ASCII/punycode pelo email-validator, o que
      resolve dominio em largura cheia, pontos alternativos (U+3002 etc.) e
      IDN escrito das duas formas — todos viravam contas diferentes antes.
    - O CHECK `ck_usuario_email_normalizado` (migration 0004) recusa no banco
      qualquer coisa fora dessa forma.

    `permitir_dominio_reservado`: o email-validator recusa por sintaxe (nao
    por DNS — `check_deliverability=False` nao afeta isto) qualquer dominio
    nas TLDs reservadas da RFC 2606 (`test`, `example`, `invalid`,
    `localhost`). Os e-mails de `seeds/dados.py` usam `@seed.mdca.example`
    exatamente PORQUE essa TLD nunca resolve e nunca sera registrada — ou
    seja, o dominio foi escolhido pela mesma propriedade que faz o
    email-validator recusa-lo por padrao. Achado rodando o seed pela
    primeira vez (ver docs/BACKUP.md, teste de restauracao de 2026-10-05):
    `python -m seeds.dados_ficticios` nunca tinha completado. So quem chama
    com `origem="seed"` (services/usuarios.py) passa True aqui — login e
    cadastro normal continuam recusando TLD reservada.
    """
    bruto = unicodedata.normalize("NFC", email).strip()
    try:
        validado = validate_email(
            bruto,
            check_deliverability=False,
            allow_smtputf8=False,
            test_environment=permitir_dominio_reservado,
        )
    except EmailNotValidError as erro:
        raise EmailInvalido(f"E-mail invalido: {erro}") from erro
    return f"{validado.local_part.lower()}@{validado.ascii_domain.lower()}"


def _preparar_senha(senha: str) -> str:
    """NFKC antes de qualquer coisa (recomendacao da NIST SP 800-63B): sem
    isso, a mesma senha digitada em teclados/sistemas que produzem formas
    Unicode diferentes nao confere no login."""
    if "\x00" in senha:
        raise SenhaInvalida("A senha nao pode conter o byte nulo.")
    preparada = unicodedata.normalize("NFKC", senha)
    try:
        preparada.encode("utf-8")
    except UnicodeEncodeError as erro:
        raise SenhaInvalida("A senha tem caractere invalido.") from erro
    return preparada


def validar_senha_nova(senha: str) -> None:
    preparada = _preparar_senha(senha)
    if len(preparada) < TAMANHO_MINIMO_SENHA:
        raise SenhaInvalida(
            f"A senha precisa ter pelo menos {TAMANHO_MINIMO_SENHA} caracteres."
        )
    if len(preparada.encode("utf-8")) > TAMANHO_MAXIMO_SENHA_BYTES:
        raise SenhaInvalida(
            f"A senha pode ter no maximo {TAMANHO_MAXIMO_SENHA_BYTES} bytes "
            "(limite do bcrypt)."
        )


def hash_senha(senha: str) -> str:
    # O limite de 72 bytes tambem aqui, e nao so em `validar_senha_nova`: sem
    # isso um caminho futuro que esquecesse de validar gravaria o hash de uma
    # senha TRUNCADA, e `verificar_senha` (que recusa acima de 72) devolveria
    # False para a mesma senha que a pessoa cadastrou — conta impossivel de
    # usar, descoberta so em producao.
    preparada = _preparar_senha(senha)
    if len(preparada.encode("utf-8")) > TAMANHO_MAXIMO_SENHA_BYTES:
        raise SenhaInvalida(
            f"A senha pode ter no maximo {TAMANHO_MAXIMO_SENHA_BYTES} bytes "
            "(limite do bcrypt)."
        )
    return _contexto_senha.hash(preparada)


def verificar_senha(senha: str, senha_hash: str) -> bool:
    """Nunca levanta: qualquer entrada anomala (byte nulo, senha acima do
    limite do bcrypt, hash gravado corrompido) vira `False`. No login isso
    importa: uma excecao aqui seria erro 500 em vez de credencial invalida."""
    try:
        preparada = _preparar_senha(senha)
    except SenhaInvalida:
        return False
    if len(preparada.encode("utf-8")) > TAMANHO_MAXIMO_SENHA_BYTES:
        return False
    try:
        return _contexto_senha.verify(preparada, senha_hash)
    except (ValueError, TypeError):
        return False
