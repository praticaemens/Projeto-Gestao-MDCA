import unicodedata

import pytest

from app.core.security import (
    TAMANHO_MAXIMO_SENHA_BYTES,
    TAMANHO_MINIMO_SENHA,
    EmailInvalido,
    SenhaInvalida,
    hash_senha,
    normalizar_email,
    validar_senha_nova,
    verificar_senha,
)

SENHA = "senha-ficticia-forte"

# Invisiveis que a revisao adversarial usou para criar 84 contas
# visualmente identicas. Escritos por codigo, nunca colados no arquivo.
INVISIVEIS = [
    0x00AD,  # soft hyphen
    0x034F,  # combining grapheme joiner
    0x061C,  # arabic letter mark
    0x115F,  # hangul choseong filler
    0x1160,  # hangul jungseong filler
    0x17B4,
    0x180E,
    0x200B,
    0x200D,
    0x2066,  # bidi isolate
    0x2800,  # braille pattern blank
    0x3164,  # hangul filler
    0xFE00,  # variation selector
    0xFEFF,
    0xFFA0,
    0xE0100,  # bloco de tags/variacao
]


@pytest.mark.parametrize(
    "entrada",
    [
        "Ana@MDCA.org",
        " ana@mdca.org",
        "ana@mdca.org\t",
        "ana@mdca.org" + chr(0x00A0),
        "\nANA@mdca.ORG\r\n",
    ],
)
def test_variacoes_do_mesmo_email_viram_a_mesma_forma(entrada):
    assert normalizar_email(entrada) == "ana@mdca.org"


@pytest.mark.parametrize(
    "entrada",
    [
        "ana@"
        + "".join(chr(0xFF00 + ord(c) - 0x20) for c in "mdca")
        + ".org",  # largura cheia
        "ana@mdca" + chr(0x3002) + "org",  # ponto ideografico
        "ana@mdca" + chr(0xFF0E) + "org",  # ponto de largura cheia
        "ana@MDCA.org",
    ],
)
def test_dominio_vira_sempre_a_mesma_forma_ascii(entrada):
    assert normalizar_email(entrada) == "ana@mdca.org"


def test_dominio_internacional_vira_punycode():
    assert normalizar_email("ana@josé.org") == normalizar_email("ana@xn--jos-dma.org")


@pytest.mark.parametrize("codigo", INVISIVEIS)
def test_invisivel_na_parte_local_e_recusado(codigo):
    with pytest.raises(EmailInvalido):
        normalizar_email("ana" + chr(codigo) + "@mdca.org")


@pytest.mark.parametrize("codigo", INVISIVEIS)
def test_invisivel_no_dominio_e_recusado_ou_removido(codigo):
    # Recusar ou normalizar para a mesma conta; o que nao pode e virar outra.
    try:
        assert normalizar_email("ana@md" + chr(codigo) + "ca.org") == "ana@mdca.org"
    except EmailInvalido:
        pass


@pytest.mark.parametrize(
    "email",
    [
        "sem-arroba",
        "ana @mdca.org",
        "ana@",
        "@mdca.org",
        "ana@mdca",  # dominio sem ponto
        "аna@mdca.org",  # 'a' cirilico na parte local
        "ａna@mdca.org",  # largura cheia na parte local
        "straße@mdca.org",
        "ana@mdca.org.",  # ponto final no dominio
    ],
)
def test_email_invalido_ou_nao_ascii_e_recusado(email):
    with pytest.raises(EmailInvalido):
        normalizar_email(email)


def test_normalizar_e_idempotente():
    uma_vez = normalizar_email("  JOSE.Silva@Exemplo.ORG ")
    assert normalizar_email(uma_vez) == uma_vez


def test_senha_curta_e_recusada():
    with pytest.raises(SenhaInvalida):
        validar_senha_nova("a" * (TAMANHO_MINIMO_SENHA - 1))


def test_senha_acima_do_limite_do_bcrypt_e_recusada_mesmo_com_poucos_caracteres():
    senha = "ç" * (TAMANHO_MAXIMO_SENHA_BYTES // 2 + 1)  # 2 bytes cada
    assert len(senha) < TAMANHO_MAXIMO_SENHA_BYTES
    with pytest.raises(SenhaInvalida):
        validar_senha_nova(senha)


def test_senha_com_byte_nulo_e_recusada():
    with pytest.raises(SenhaInvalida):
        validar_senha_nova("senha-ficticia" + chr(0))


def test_senha_com_surrogate_e_recusada():
    with pytest.raises(SenhaInvalida):
        validar_senha_nova("senha-ficticia" + chr(0xD800))


def test_mesma_senha_em_nfc_e_nfd_confere():
    senha = "Jose-ficticio-é"
    guardado = hash_senha(unicodedata.normalize("NFC", senha))
    assert verificar_senha(unicodedata.normalize("NFD", senha), guardado)


def test_hash_confere_so_com_a_senha_certa():
    guardado = hash_senha(SENHA)
    assert verificar_senha(SENHA, guardado)
    assert not verificar_senha("senha-ficticia-errada", guardado)


@pytest.mark.parametrize(
    "senha, guardado",
    [
        ("a" * 5000, None),  # acima do limite do passlib
        ("senha-ficticia" + chr(0), None),  # byte nulo
        (SENHA, "nao-e-um-hash"),  # hash corrompido no banco
        (SENHA, ""),
    ],
)
def test_verificar_senha_nunca_levanta(senha, guardado):
    assert (
        verificar_senha(senha, hash_senha(SENHA) if guardado is None else guardado)
        is False
    )


def test_dominio_internacional_vira_punycode_ascii():
    # Comparar duas chamadas entre si nao provaria nada: um codigo que
    # devolvesse o dominio em Unicode passaria igual (achado da 2a rodada).
    saida = normalizar_email("ana@josé.org")
    assert saida == "ana@xn--jos-dma.org"
    assert saida.isascii()


def test_kelvin_vira_k_minusculo_ascii():
    # Unico par de code points em que a NFC muda o resultado; sem ela o
    # e-mail seria recusado.
    assert normalizar_email("an" + chr(0x212A) + "a@mdca.org") == "anka@mdca.org"


def test_minimo_de_caracteres_e_medido_depois_do_nfkc():
    # 12 caracteres acentuados em NFD sao 24 code points antes do NFKC.
    senha = unicodedata.normalize("NFD", "é" * 12)
    validar_senha_nova(senha)
    with pytest.raises(SenhaInvalida):
        validar_senha_nova(unicodedata.normalize("NFD", "é" * 11))


def test_hash_senha_recusa_acima_do_limite_do_bcrypt():
    # Sem isto o hash sairia de uma senha truncada em 72 bytes e
    # verificar_senha (que recusa acima de 72) nunca confirmaria a senha.
    with pytest.raises(SenhaInvalida):
        hash_senha("a" * 73)
