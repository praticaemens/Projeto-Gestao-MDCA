from app.schemas.comum import ModeloDaApi


class UsuarioAutenticado(ModeloDaApi):
    """Quem esta logado, do ponto de vista deste modulo.

    Os papeis sao os do schema `pessoas` (`admin`, `coordenacao`, `educador`,
    `psicologo`) — NAO os papeis do financeiro (Diretoria, Tesouraria...).
    Como os dois se relacionam e decisao deste time, e vive numa tabela do
    schema `financeiro`; ver docs/PADROES_TECNICOS.md secao 3.
    """

    id: int
    nome: str
    email: str
    papeis: list[str]
