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

# ---------------------------------------------------------------- spec 004
# Familias, responsaveis e criancas. TUDO INVENTADO, como o resto do arquivo:
# nenhum nome, data ou telefone e de crianca ou familia real. Telefones na
# faixa 9 0000-xxxx, que nao e distribuida; e-mails no dominio reservado.
#
# O cenario cobre o que a spec 004 pede para a tela mostrar (US-40): irmaos
# na mesma familia, uma familia com dois responsaveis e um deles desativado,
# criancas desativadas com data e motivo, e um par de possiveis duplicados
# (mesmo nome sem acento, mesma data, familias diferentes) — gravado com a
# duplicidade confirmada, como a coordenacao faria com dois homonimos.

# (nome_referencia, endereco)
FAMILIAS: tuple[tuple[str, str | None], ...] = (
    ("Família Ficticia Andrade", "Rua das Acácias Inventada, 120 — Mathias Velho"),
    ("Família Ficticia Barbosa", "Travessa Imaginária, 45 — Guajuviras"),
    ("Família Ficticia Cardoso", "Rua Exemplo, 980 — Restinga"),
    ("Família Ficticia Duarte", None),
    ("Família Ficticia Esteves", "Avenida de Teste, 12 — Mathias Velho"),
    ("Família Ficticia Fonseca", "Rua Sem Saída Fictícia, 7 — Guajuviras"),
    ("Família Ficticia Gomes", "Beco do Seed, 3 — Restinga"),
)

# (familia, nome, parentesco, telefone, conta_do_email ou None,
#  ativo, desativado_em, motivo)
RESPONSAVEIS: tuple[
    tuple[str, str, str, str | None, str | None, bool, str | None, str | None], ...
] = (
    ("Família Ficticia Andrade", "Rosana Andrade Ficticia", "mãe",
     "(51) 90000-0101", None, True, None, None),
    ("Família Ficticia Andrade", "Paulo Andrade Ficticio", "pai",
     None, "paulo.andrade", True, None, None),
    ("Família Ficticia Barbosa", "Cleusa Barbosa Ficticia", "avó",
     "(51) 90000-0202", None, True, None, None),
    ("Família Ficticia Barbosa", "Marcos Barbosa Ficticio", "pai",
     "(51) 90000-0203", None, False, "2026-05-20", "Perdeu a guarda por decisão judicial"),
    ("Família Ficticia Cardoso", "Sandra Cardoso Ficticia", "mãe",
     "(51) 90000-0301", "sandra.cardoso", True, None, None),
    ("Família Ficticia Duarte", "Joana Duarte Ficticia", "tia",
     "(51) 90000-0401", None, True, None, None),
    ("Família Ficticia Esteves", "Lúcia Esteves Ficticia", "mãe",
     "(51) 90000-0501", None, True, None, None),
    ("Família Ficticia Fonseca", "Ivone Fonseca Ficticia", "responsável judicial",
     None, "ivone.fonseca", True, None, None),
    ("Família Ficticia Gomes", "Renato Gomes Ficticio", "pai",
     "(51) 90000-0701", None, True, None, None),
)

# (familia, nome, data_nascimento, ativo, desativado_em, motivo)
CRIANCAS: tuple[tuple[str, str, str, bool, str | None, str | None], ...] = (
    # Tres irmaos na mesma familia.
    ("Família Ficticia Andrade", "Lucas Andrade Ficticio", "2014-03-12", True, None, None),
    ("Família Ficticia Andrade", "Larissa Andrade Ficticia", "2016-07-25", True, None, None),
    ("Família Ficticia Andrade", "Léo Andrade Ficticio", "2019-01-08", True, None, None),
    ("Família Ficticia Barbosa", "Gabriel Barbosa Ficticio", "2013-11-30", True, None, None),
    ("Família Ficticia Barbosa", "Yasmin Barbosa Ficticia", "2015-09-02", True, None, None),
    # Desativada: parou de frequentar (US-15) — a tela mostra o estado.
    ("Família Ficticia Cardoso", "Thiago Cardoso Ficticio", "2012-04-17", False,
     "2026-06-30", "Parou de frequentar; família mudou de bairro"),
    ("Família Ficticia Cardoso", "Bianca Cardoso Ficticia", "2017-12-05", True, None, None),
    ("Família Ficticia Duarte", "Enzo Duarte Ficticio", "2018-06-14", True, None, None),
    # Par de possiveis duplicados: mesmo nome sem acento e mesma data, em
    # familias diferentes. O segundo entra com a duplicidade confirmada.
    ("Família Ficticia Esteves", "Maria Eduarda Silva Ficticia", "2015-02-20", True, None, None),
    ("Família Ficticia Fonseca", "Maria Eduarda Sílva Fictícia", "2015-02-20", True, None, None),
    ("Família Ficticia Fonseca", "Davi Fonseca Ficticio", "2011-08-09", False,
     "2026-02-10", "Completou a idade máxima atendida pelos projetos"),
    ("Família Ficticia Gomes", "Alice Gomes Ficticia", "2020-10-01", True, None, None),
)

# ------------------------------------------------------ specs 003, 005, 006
# Fila de espera: (nome, contato_responsavel, projeto_de_interesse,
# entrou_em, aprovacao_externa, situacao) — situacao e "aguardando",
# "encerrado:<data>:<motivo>" ou "admitido:<familia>:<nascimento>".
# O admitido com CRAS pendente mostra a RN11: tem cadastro, mas a matricula
# fica bloqueada ate a coordenacao resolver ou dispensar.
FILA: tuple[tuple[str, str | None, str | None, str, str, str], ...] = (
    ("Heitor Ficticio Ramos", "(51) 90000-0801", "Oficina de música",
     "2026-07-14", "nao_depende", "aguardando"),
    ("Sofia Ficticia Prates", None, "Reforço escolar — Mathias Velho",
     "2026-08-02", "aguardando", "aguardando"),
    ("Miguel Ficticio Teles", "(51) 90000-0803", None,
     "2026-09-20", "nao_depende", "aguardando"),
    ("Valentina Ficticia Rosa", "(51) 90000-0804", "Clube de leitura",
     "2026-05-11", "nao_depende", "encerrado:2026-08-30:Família não retornou o contato"),
    ("Arthur Duarte Ficticio", "(51) 90000-0401", "Reforço escolar — Guajuviras",
     "2026-06-03", "aguardando", "admitido:Família Ficticia Duarte:2017-09-21"),
)

# Matriculas: (crianca, projeto, ano do ciclo, data_entrada).
MATRICULAS: tuple[tuple[str, str, int, str], ...] = (
    ("Lucas Andrade Ficticio", "Reforço escolar — Mathias Velho", 2026, "2026-03-02"),
    ("Larissa Andrade Ficticia", "Reforço escolar — Mathias Velho", 2026, "2026-03-02"),
    ("Léo Andrade Ficticio", "Oficina de música", 2026, "2026-04-06"),
    ("Gabriel Barbosa Ficticio", "Reforço escolar — Guajuviras", 2026, "2026-03-09"),
    ("Yasmin Barbosa Ficticia", "Reforço escolar — Guajuviras", 2026, "2026-03-09"),
    ("Bianca Cardoso Ficticia", "Oficina de artes visuais", 2026, "2026-03-16"),
    ("Enzo Duarte Ficticio", "Clube de leitura", 2026, "2026-04-13"),
    ("Maria Eduarda Silva Ficticia", "Reforço escolar — Mathias Velho", 2026, "2026-03-09"),
    ("Alice Gomes Ficticia", "Apoio à primeira infância", 2026, "2026-09-14"),
)

# Transferencia (US-18): (crianca, projeto/ano de origem, projeto/ano de
# destino, data, motivo).
TRANSFERENCIAS: tuple[tuple[str, str, int, str, int, str, str], ...] = (
    ("Yasmin Barbosa Ficticia", "Reforço escolar — Guajuviras", 2026,
     "Oficina de música", 2026, "2026-06-29", "Mudou para o turno da tarde"),
)

# Educadores vinculados (spec 006): (projeto, ano, conta do e-mail).
EDUCADORES_DOS_CICLOS: tuple[tuple[str, int, str], ...] = (
    ("Reforço escolar — Mathias Velho", 2026, "juliana.educacao"),
    ("Reforço escolar — Guajuviras", 2026, "rafael.educacao"),
    ("Oficina de música", 2026, "rafael.educacao"),
    ("Clube de leitura", 2026, "juliana.educacao"),
)

# Ciclos com sessoes geradas e chamadas lancadas ate hoje (US-20, US-21).
# O padrao de presenca e deterministico (sem sorteio): rodar de novo da o
# mesmo resultado. `FALTOSOS` termina com faltas seguidas, para o destaque
# do relatorio (US-24) aparecer na tela.
CICLOS_COM_CHAMADA: tuple[tuple[str, int], ...] = (
    ("Reforço escolar — Mathias Velho", 2026),
    ("Oficina de música", 2026),
    ("Clube de leitura", 2026),
)
FALTOSOS: tuple[str, ...] = ("Enzo Duarte Ficticio",)
