"""Schemas de entrada e saida da autenticacao.

Nome de dominio em portugues nos dois lados (PADROES_TECNICOS.md secao 3), e
por isso o corpo do login e `{"email", "senha"}` em JSON, e nao o formulario
`username`/`password` do `OAuth2PasswordRequestForm`. O que a PADROES secao 1
decidiu — fluxo de senha, um unico JWT de acesso, sem refresh, 8 a 12 h —
continua exatamente igual; muda so a codificacao do corpo, para o login nao
ser a unica rota da API em `form-urlencoded` e em ingles.
"""

from pydantic import BaseModel, EmailStr, Field



class CredenciaisDeLogin(BaseModel):
    email: EmailStr
    # Sem `min_length` aqui de proposito: a politica de senha vale na criacao
    # (`validar_senha_nova`). No login, recusar por tamanho antes de conferir
    # entregaria de graca a informacao de que a senha guardada e mais longa —
    # e quebraria o login de quem tem senha antiga, se a politica mudar.
    senha: str = Field(min_length=1)


class UsuarioAutenticado(BaseModel):
    """O que o frontend recebe sobre quem esta logado. Nunca inclui
    `senha_hash` — nem por engano, porque o schema e explicito."""

    id: int
    nome: str
    email: str
    papeis: list[str]


class RespostaDeLogin(BaseModel):
    token: str
    usuario: UsuarioAutenticado
