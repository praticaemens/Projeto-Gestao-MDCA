"""O que cada pessoa pode fazer neste modulo — mesma forma do
`financeiro/backend/app/auth/permissoes.py`: a regra fica toda aqui, numa
funcao pura, e as rotas so pedem a permissao pelo nome (`Pode*` em
`dependencies.py`).

Papeis numa lista so (`papel`/`usuario_papel`), dos dois modulos: `admin`,
`coordenacao`, `educador`, `psicologo`, `tesouraria`, `diretoria`.

| Permissao       | quem                                   | o que libera |
|-----------------|----------------------------------------|--------------|
| administrar     | admin                                  | pessoas, papeis, pedidos de acesso |
| gerir           | admin, coordenacao                     | projetos, equipe do projeto, criancas, eventos |
| ver_equipe      | admin, coordenacao                     | lista de pessoas |
| ver_criancas    | gerir + educador, psicologo (*)        | criancas, calendario |
| preencher_fichas| admin, coordenacao, educador, psicologo| fichas (**) |
| atender         | psicologo                              | atendimentos |

(*) educador e psicologo so veem o que for dos projetos de que sao membros
(`projeto_membro`) — o filtro e dos services, nao da tela.

(**) `preencher_fichas` NAO cobre a ficha de conteudo psicossocial
(`MODELOS_PSICOSSOCIAIS`, hoje so `evolucao`): essa exige `atender`, ou seja,
psicologia. A regra e RN08 e vale nos dois sentidos — `fichas.listar` sempre
filtrou a leitura, e `fichas.criar` passou a conferir a escrita em
2026-12-01, quando se descobriu que qualquer educador podia gravar uma ficha
de evolucao de crianca (e depois nem relia o que escreveu).

`portais` diz qual portal do `mdca-telas` abre para a pessoa; o do financeiro
segue a regra do proprio financeiro (`calcular` de la), repetida aqui so para
a tela saber se mostra o portal.
"""

from app.models.dominio import Portal

PAPEIS_DO_FINANCEIRO = frozenset({"tesouraria", "diretoria"})


def calcular(papeis: list[str] | set[str] | frozenset[str]) -> dict:
    p = set(papeis)
    administrar = "admin" in p
    gerir = administrar or "coordenacao" in p
    psicologo = "psicologo" in p
    educador = "educador" in p
    portais = []
    if gerir or educador:
        portais.append(Portal.ADMINISTRATIVO.value)
    # Mesma regra do financeiro: lancar (admin, tesouraria) ou prestacao de
    # contas (admin, diretoria, coordenacao).
    if administrar or "coordenacao" in p or p & PAPEIS_DO_FINANCEIRO:
        portais.append(Portal.FINANCEIRO.value)
    if psicologo:
        portais.append(Portal.PSICOLOGIA.value)
    return {
        "administrar": administrar,
        "gerir": gerir,
        "ver_equipe": gerir,
        "ver_criancas": gerir or educador or psicologo,
        "preencher_fichas": gerir or educador or psicologo,
        "atender": psicologo,
        "portais": portais,
    }


def ve_tudo(papeis) -> bool:
    """admin e coordenacao veem todos os projetos; os demais, so os seus."""
    return bool({"admin", "coordenacao"} & set(papeis))
