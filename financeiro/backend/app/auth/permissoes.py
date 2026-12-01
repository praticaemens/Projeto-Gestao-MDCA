"""O que cada pessoa pode fazer neste modulo.

Desde a migration 0002 os papeis sao uma lista so (`papel`/`usuario_papel`),
dos dois modulos: `admin`, `coordenacao`, `educador`, `psicologo`,
`tesouraria`, `diretoria`. A regra fica toda aqui, numa funcao pura.

Correspondencia com a tela (`mdca-telas/src/App.jsx`):

- `lancar` e o `podeFinanceiro` — criar, editar, excluir lancamento e conta;
- `prestacao_contas` e o `ehAdm` da tela de prestacao de contas;
- `administrar` cobre categorias, acessos e auditoria — so o `admin` geral;
- `ver` e entrar no portal financeiro.
"""

from app.models.dominio import PapelFinanceiro


def calcular(papeis: list[str]) -> dict[str, bool]:
    administrar = "admin" in papeis
    # Coordenacao opera somente nos projetos vinculados; o limite de escopo e
    # imposto pelo servico de autorizacao em cada rota.
    lancar = administrar or PapelFinanceiro.TESOURARIA in papeis or "coordenacao" in papeis
    prestacao = administrar or PapelFinanceiro.TESOURARIA in papeis or PapelFinanceiro.DIRETORIA in papeis or "coordenacao" in papeis
    # Pedido de verba (docs/PEDIDOS_DE_VERBA.md): quem trabalha nos projetos
    # pede, e so o perfil financeiro decide. Pedir nao abre o portal (`ver`):
    # educador e psicologo pedem pela tela de pessoas e so veem os pedidos dos
    # projetos de que sao membros.
    pedir_verba = administrar or bool({"coordenacao", "educador", "psicologo"} & set(papeis))
    aprovar_verba = (
        administrar or PapelFinanceiro.TESOURARIA in papeis or PapelFinanceiro.DIRETORIA in papeis
    )
    return {
        "ver": lancar or prestacao,
        "lancar": lancar,
        "prestacao_contas": prestacao,
        "administrar": administrar,
        "pedir_verba": pedir_verba,
        "aprovar_verba": aprovar_verba,
    }
