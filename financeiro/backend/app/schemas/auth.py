from app.schemas.comum import ModeloDaApi


class Permissoes(ModeloDaApi):
    """Calculadas em `app/auth/permissoes.py`. A tela usa para decidir o que
    mostrar; o backend confere de novo em cada rota."""

    ver: bool
    lancar: bool
    prestacao_contas: bool
    administrar: bool


class UsuarioAutenticado(ModeloDaApi):
    id: int
    nome: str
    email: str
    # Todos os papeis da pessoa, da lista unica (`admin`, `coordenacao`, ...).
    papeis: list[str]
    # Os que sao deste modulo (`tesouraria`, `diretoria`).
    papeis_financeiro: list[str]
    permissoes: Permissoes
