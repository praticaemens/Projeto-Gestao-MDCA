"""Schemas de entrada e saida da autenticacao.

Nome de dominio em portugues nos dois lados (PADROES_TECNICOS.md secao 3), e
por isso o corpo do login e `{"email", "senha"}` em JSON, e nao o formulario
`username`/`password` do `OAuth2PasswordRequestForm`. O que a PADROES secao 1
decidiu — fluxo de senha, um unico JWT de acesso, sem refresh, 8 a 12 h —
continua exatamente igual; muda so a codificacao do corpo, para o login nao
ser a unica rota da API em `form-urlencoded` e em ingles.
"""

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.auth.permissoes import calcular
from app.schemas.comum import ModeloDaApi


class CredenciaisDeLogin(BaseModel):
    email: EmailStr
    # Sem `min_length` aqui de proposito: a politica de senha vale na criacao
    # (`validar_senha_nova`). No login, recusar por tamanho antes de conferir
    # entregaria de graca a informacao de que a senha guardada e mais longa —
    # e quebraria o login de quem tem senha antiga, se a politica mudar.
    senha: str = Field(min_length=1)


class Permissoes(ModeloDaApi):
    administrar: bool
    gerir: bool
    ver_equipe: bool
    ver_criancas: bool
    preencher_fichas: bool
    atender: bool
    portais: list[str]


class UsuarioAutenticado(BaseModel):
    """O que o frontend recebe sobre quem esta logado. Nunca inclui
    `senha_hash` — nem por engano, porque o schema e explicito."""

    id: int
    nome: str
    email: str
    papeis: list[str]
    # Calculadas de `papeis` (app/auth/permissoes.py), nunca enviadas pelo
    # cliente: a tela usa para decidir o que mostrar; o backend confere de novo.
    permissoes: "Permissoes | None" = None

    @model_validator(mode="after")
    def _com_permissoes(self) -> "UsuarioAutenticado":
        self.permissoes = Permissoes(**calcular(self.papeis))
        return self


class RespostaDeLogin(BaseModel):
    token: str
    usuario: UsuarioAutenticado


class TrocaDeSenha(BaseModel):
    """`POST /auth/senha`. A politica da senha nova e a de criacao
    (`validar_senha_nova`), conferida no servico."""

    senha_atual: str = Field(min_length=1, alias="senhaAtual")
    senha_nova: str = Field(min_length=1, max_length=200, alias="senhaNova")
