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
    # Papeis do schema `pessoas` (`admin`, `coordenacao`, ...).
    papeis: list[str]
    # Papel deste modulo (`tesouraria`, `diretoria`, `admin`), se houver.
    papel_financeiro: str | None
    permissoes: Permissoes
