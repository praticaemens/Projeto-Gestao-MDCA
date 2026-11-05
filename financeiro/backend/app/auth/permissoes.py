"""O que cada pessoa pode fazer neste modulo.

Duas fontes de papel convivem: os de `pessoas.papel` (`admin`,
`coordenacao`, ...) e o papel proprio do financeiro em
`financeiro.acesso_usuario`. A regra fica toda aqui, numa funcao pura, para
ser lida e testada de uma vez.

Correspondencia com a tela (`mdca-telas/src/App.jsx`):

- `lancar` e o `podeFinanceiro` — criar, editar, excluir lancamento e conta;
- `prestacao_contas` e o `ehAdm` da tela de prestacao de contas;
- `administrar` cobre categorias, acessos e auditoria;
- `ver` e entrar no portal financeiro.

`admin` de pessoas tem tudo: e quem concede o primeiro acesso, e sem isso o
modulo nasceria sem ninguem capaz de administra-lo.
"""

from app.models.dominio import PapelFinanceiro


def calcular(papeis_pessoas: list[str], papel_financeiro: str | None) -> dict[str, bool]:
    admin_geral = "admin" in papeis_pessoas
    administrar = admin_geral or papel_financeiro == PapelFinanceiro.ADMIN
    lancar = administrar or papel_financeiro == PapelFinanceiro.TESOURARIA
    prestacao = (
        administrar
        or papel_financeiro == PapelFinanceiro.DIRETORIA
        or "coordenacao" in papeis_pessoas
    )
    return {
        "ver": lancar or prestacao or papel_financeiro is not None,
        "lancar": lancar,
        "prestacao_contas": prestacao,
        "administrar": administrar,
    }
