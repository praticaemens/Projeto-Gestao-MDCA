"""Catalogo dos dados ficticios (seeds/dados_ficticios.py).

TUDO AQUI E INVENTADO. Nenhum nome, e-mail ou projeto corresponde a pessoa ou
atividade real da MDCA — a constituicao proibe dado real em dev/teste, sem
excecao. Os nomes de bairro (Mathias Velho, Guajuviras, Restinga...) sao
toponimos publicos da regiao, usados so para o cenario parecer plausivel na
tela.

Precisa de mais dados? Acrescente nesta lista — nao no codigo do seed, e nunca
no frontend. O seed e idempotente: rodar de novo so insere o que faltar.
"""

# Dominio reservado pela RFC 2606: o TLD `.example` nao pode ser registrado
# por ninguem, nao resolve e nao recebe e-mail. E o que permite reconhecer uma
# conta de seed de relance, em qualquer ambiente.
#
# Nao use `.test`, `.invalid` nem `.localhost` aqui: o `email-validator` que a
# aplicacao usa recusa esses como "special-use name", e com razao — foi o que
# aconteceu na primeira tentativa. O seed passa pela MESMA validacao de e-mail
# que o cadastro de usuario de verdade, e isso e proposital.
DOMINIO = "seed.mdca.example"

# (nome, usuario_do_email, [papeis], ativo)
USUARIOS: tuple[tuple[str, str, tuple[str, ...], bool], ...] = (
    ("Ana Paula Ribeiro", "ana.coordenacao", ("coordenacao",), True),
    ("Carlos Eduardo Nunes", "carlos.admin", ("admin",), True),
    ("Marina Prado Teixeira", "marina.psicologia", ("psicologo",), True),
    ("Tiago Nunes Barreto", "tiago.psicologia", ("psicologo",), True),
    ("Juliana Freitas Amaral", "juliana.educacao", ("educador",), True),
    ("Rafael Moraes Pinto", "rafael.educacao", ("educador",), True),
    # Dois papeis: exercita a tela de acessos com mais de um vinculo.
    ("Helena Duarte Rocha", "helena.coordenacao", ("coordenacao", "educador"), True),
    # Desativada de proposito: a tela precisa mostrar o estado "sem acesso"
    # (RN01 — ninguem e excluido, so desativado).
    ("Beatriz Camargo Lima", "beatriz.educacao", ("educador",), False),
)

# (nome, tipo, eixo, ativo, descricao)
# 24 projetos: passa dos 20 da pagina padrao, entao a paginacao aparece na tela
# em vez de so existir no contrato.
PROJETOS: tuple[tuple[str, str, str, bool, str | None], ...] = (
    ("Reforço escolar — Mathias Velho", "projeto_da_casa", "educacao", True,
     "Apoio em leitura e matemática no contraturno."),
    ("Reforço escolar — Guajuviras", "projeto_da_casa", "educacao", True, None),
    ("Oficina de música", "projeto_da_casa", "educacao", True,
     "Percussão e canto coral."),
    ("Oficina de artes visuais", "projeto_da_casa", "educacao", True, None),
    ("Iniciação esportiva — futsal", "projeto_da_casa", "educacao", True, None),
    ("Iniciação esportiva — vôlei", "projeto_da_casa", "educacao", False,
     "Suspenso por falta de espaço em quadra."),
    ("Clube de leitura", "projeto_da_casa", "educacao", True, None),
    ("Informática básica", "edital_externo", "educacao", True,
     "Laboratório com dez estações."),
    ("Robótica educacional", "edital_externo", "educacao", True, None),
    ("Preparatório para o ensino médio", "edital_externo", "educacao", True, None),
    ("Alfabetização de adolescentes", "projeto_da_casa", "educacao", True, None),
    ("Inglês instrumental", "a_definir", "educacao", True, None),
    ("Cozinha comunitária", "edital_externo", "nutricao", True,
     "Refeições no contraturno e oficina de alimentação."),
    ("Horta comunitária", "projeto_da_casa", "nutricao", True, None),
    ("Educação alimentar nas famílias", "edital_externo", "nutricao", True, None),
    ("Distribuição de cestas básicas", "projeto_da_casa", "nutricao", True, None),
    ("Lanche saudável na escola", "a_definir", "nutricao", False, None),
    ("Acolhimento psicossocial", "projeto_da_casa", "apoio_psicossocial", True,
     "Atendimento individual e familiar."),
    ("Grupo de convivência de adolescentes", "projeto_da_casa", "apoio_psicossocial",
     True, None),
    ("Roda de conversa com responsáveis", "projeto_da_casa", "apoio_psicossocial",
     True, None),
    ("Mediação de conflitos escolares", "edital_externo", "apoio_psicossocial",
     True, None),
    ("Apoio à primeira infância", "edital_externo", "apoio_psicossocial", True, None),
    ("Escuta especializada", "a_definir", "apoio_psicossocial", True, None),
    ("Oficina de teatro — Restinga", "projeto_da_casa", "educacao", True, None),
)

# (projeto, ano, inicio, fim, vagas, status, renova_o_ciclo_de_ano)
# Anos fechados em 2024/2025 e o corrente em 2026: a tela precisa mostrar
# encerrado, em execucao e planejado lado a lado. `renova_de` liga o ciclo ao
# do ano anterior (RN04: a continuidade e a referencia, nunca o ano).
CICLOS: tuple[tuple[str, int, str, str, int, str, int | None], ...] = (
    ("Reforço escolar — Mathias Velho", 2024, "2024-03-04", "2024-12-13", 40,
     "encerrado", None),
    ("Reforço escolar — Mathias Velho", 2025, "2025-03-03", "2025-12-12", 45,
     "encerrado", 2024),
    ("Reforço escolar — Mathias Velho", 2026, "2026-03-02", "2026-12-11", 45,
     "em_execucao", 2025),
    ("Reforço escolar — Guajuviras", 2025, "2025-03-10", "2025-12-12", 30,
     "encerrado", None),
    ("Reforço escolar — Guajuviras", 2026, "2026-03-09", "2026-12-11", 35,
     "em_execucao", 2025),
    ("Oficina de música", 2025, "2025-04-07", "2025-11-28", 24, "encerrado", None),
    ("Oficina de música", 2026, "2026-04-06", "2026-11-27", 28, "em_execucao", 2025),
    ("Oficina de artes visuais", 2026, "2026-03-16", "2026-12-04", 20,
     "em_execucao", None),
    ("Iniciação esportiva — futsal", 2026, "2026-03-09", "2026-12-11", 36,
     "em_execucao", None),
    ("Clube de leitura", 2026, "2026-04-13", "2026-11-30", 18, "em_execucao", None),
    ("Informática básica", 2026, "2026-03-23", "2026-12-04", 30, "em_execucao", None),
    ("Robótica educacional", 2026, "2026-08-03", "2026-12-11", 16, "planejado", None),
    ("Cozinha comunitária", 2026, "2026-02-17", "2026-12-18", 60, "em_execucao", None),
    ("Horta comunitária", 2026, "2026-03-02", "2026-11-27", 25, "em_execucao", None),
    ("Acolhimento psicossocial", 2025, "2025-02-10", "2025-12-19", 50,
     "encerrado", None),
    ("Acolhimento psicossocial", 2026, "2026-02-09", "2026-12-18", 55,
     "em_execucao", 2025),
    ("Grupo de convivência de adolescentes", 2026, "2026-03-11", "2026-11-25", 22,
     "em_execucao", None),
    ("Apoio à primeira infância", 2026, "2026-09-14", "2026-12-18", 20,
     "planejado", None),
    ("Oficina de teatro — Restinga", 2026, "2026-08-10", "2026-12-07", 20,
     "planejado", None),
)

# (projeto, ano do ciclo, dia_semana ISO 1=segunda, hora_inicio, hora_fim)
DIAS_DE_ATIVIDADE: tuple[tuple[str, int, int, str, str], ...] = (
    ("Reforço escolar — Mathias Velho", 2026, 1, "14:00", "16:00"),
    ("Reforço escolar — Mathias Velho", 2026, 3, "14:00", "16:00"),
    ("Reforço escolar — Mathias Velho", 2026, 5, "14:00", "16:00"),
    ("Reforço escolar — Guajuviras", 2026, 2, "08:30", "10:30"),
    ("Reforço escolar — Guajuviras", 2026, 4, "08:30", "10:30"),
    ("Oficina de música", 2026, 2, "14:00", "15:30"),
    ("Oficina de música", 2026, 4, "14:00", "15:30"),
    ("Oficina de artes visuais", 2026, 1, "09:00", "11:00"),
    ("Iniciação esportiva — futsal", 2026, 3, "16:00", "18:00"),
    ("Iniciação esportiva — futsal", 2026, 6, "09:00", "11:00"),
    ("Clube de leitura", 2026, 5, "10:00", "11:30"),
    ("Informática básica", 2026, 2, "13:30", "15:30"),
    ("Informática básica", 2026, 4, "13:30", "15:30"),
    ("Robótica educacional", 2026, 3, "08:00", "10:00"),
    ("Cozinha comunitária", 2026, 1, "11:00", "13:00"),
    ("Cozinha comunitária", 2026, 2, "11:00", "13:00"),
    ("Cozinha comunitária", 2026, 3, "11:00", "13:00"),
    ("Cozinha comunitária", 2026, 4, "11:00", "13:00"),
    ("Cozinha comunitária", 2026, 5, "11:00", "13:00"),
    ("Horta comunitária", 2026, 6, "08:00", "10:00"),
    ("Acolhimento psicossocial", 2026, 2, "09:00", "12:00"),
    ("Acolhimento psicossocial", 2026, 5, "13:00", "16:00"),
    ("Grupo de convivência de adolescentes", 2026, 3, "14:00", "16:00"),
    ("Apoio à primeira infância", 2026, 4, "09:00", "11:00"),
    ("Oficina de teatro — Restinga", 2026, 6, "14:00", "16:30"),
)
