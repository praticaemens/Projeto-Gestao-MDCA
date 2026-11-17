# 016 — Backend das telas do `mdca-telas` (Administrativo e Psicologia)

> **Status: implementado sem aprovação prévia, aguardando revisão do time de pessoas.**
> Escrito em 2026-11-10, junto com o código, a pedido do dono do produto ("crie o backend que as
> telas pedem, do zero"). A constituição §2 manda aprovar a spec antes do código — por isso este
> PR precisa de revisão de alguém de pessoas antes do merge, e qualquer mudança decidida na revisão
> muda esta spec e o código junto.
>
> **Conflita com trabalho em aberto do time**: `feat/pessoas/002-us05-06-07` (criação/edição de
> projeto e ciclo), `feat/pessoas/004-criancas-familias` (crianças e famílias) e as specs rascunho
> 008 (fichas) e 009 (eventos). As decisões abaixo são provisórias e podem ser trocadas pelas
> dessas specs quando forem aprovadas.

## Problema

O `mdca-telas` (Cloudflare Pages) é o front dos portais Financeiro, Administrativo e Psicologia.
Só o Financeiro falava com API; o login real caía sempre no Financeiro e os outros dois portais
rodavam sobre dados de demonstração, com contas de senha fixa no código. O pedido: tirar as senhas
de demonstração e deixar os portais funcionando de verdade, com backend.

## O que existe agora

Migration `0009_telas_mdca` (depois da `0008_public`), com o mesmo modelo de segurança da 0008:
RLS, política por role, GRANT por coluna, sem DELETE (exceto o vínculo `projeto_membro`), nenhum
GRANT para `financeiro_app`, nada para `anon`/`authenticated`/`service_role`.

| Tela | Rotas (`/api/v1`) | Tabela |
|---|---|---|
| Login, permissões, portais | `POST /auth/login` e `GET /auth/eu` agora trazem `permissoes` | — |
| Trocar senha | `POST /auth/senha {senhaAtual, senhaNova}` (conta no rate limit do login) | `usuario` |
| Pessoas e acessos | `PATCH /usuarios/{id}` aceita `nome`, `email`, `nascimento` além de `ativo`; `POST /usuarios` aceita `nascimento` | `usuario.nascimento` (nova, opcional) |
| Projetos | `POST /projetos`; `PATCH /projetos/{id}` aceita `nome`, `tipo`, `eixoAtuacaoId`, `descricao`, `coordenadorId` | `projeto` |
| Equipe do projeto | `GET /projetos/membros`, `POST /projetos/{id}/membros`, `DELETE /projetos/{id}/membros/{usuarioId}` | `projeto_membro` |
| Crianças | `GET/POST /criancas`, `PATCH /criancas/{id}` (inclui sair do projeto e desativar com motivo) | `crianca` |
| Calendário | `GET/POST /eventos`, `POST /eventos/{id}/cancelar` e `/reativar` | `evento` |
| Pedidos de acesso | `GET/POST /solicitacoes`, `POST /solicitacoes/{id}/aprovar` e `/recusar` | `solicitacao_acesso` |
| Fichas | `GET/POST /fichas` (imutáveis) | `ficha_preenchida` |
| Atendimentos | `GET/POST /atendimentos`, `PATCH /atendimentos/{id}` (status) | `atendimento` |

## Permissões

Regra numa função só, `app/auth/permissoes.py::calcular` (mesmo padrão do financeiro), exposta na
API como `permissoes` e conferida pelas dependências `Pode*` de `app/auth/dependencies.py`.

| | admin | coordenacao | educador | psicologo | tesouraria / diretoria |
|---|---|---|---|---|---|
| Portais no `mdca-telas` | Administrativo, Financeiro | Administrativo, Financeiro | Administrativo | Psicologia | Financeiro |
| Pessoas e papéis | escreve | lê | — | — | — |
| Projetos, equipe, crianças | escreve (todos) | escreve (todos) | lê (seus projetos) | lê (seus projetos) | — |
| Eventos | todos | todos | nos seus projetos | nos seus projetos | — |
| Pedidos de acesso | decide | pede | pede | pede | pede |
| Fichas (exceto evolução) | lê todas, preenche | lê todas, preenche | as suas | as suas | — |
| Ficha de Evolução (RN08) | **não lê** | **não lê** | as suas | todas | — |
| Atendimentos | lê | lê | — | registra e altera os seus | — |

"Seus projetos" = os projetos em que a pessoa está em `projeto_membro`. Registro fora do escopo
responde 404, não 403.

## Regras de negócio assumidas (a confirmar na revisão)

- **Nada se exclui** (RN01/RN13): pessoa "removida" na tela perde o acesso (`ativo = false`);
  criança é desativada com motivo; evento "excluído" é cancelado; ficha é imutável.
- **Criança em um projeto por vez** — é o que a tela diz ("quem já está em outro será movida").
- **Minimização**: a criança tem só nome, nascimento, responsável e projeto. O atendimento guarda
  a criança como "primeiro nome e iniciais", em texto, sem ligar ao cadastro.
- **Aprovar pedido de acesso** concede o papel de menos privilégio do portal pedido:
  Financeiro → `diretoria` (só consulta); Administrativo → `educador`. O admin pode mandar outro
  papel do mesmo portal; `admin` nunca é concedido por pedido.
- **Coordenação do projeto** é a pessoa com papel `coordenador` em `projeto_membro`; trocar a
  coordenação rebaixa a anterior para `membro`.
- Auditoria (RN09) com `antes`/`depois`, só do que mudou (mesmo formato da trilha do financeiro).
  Ficha de Evolução e troca de senha: só o metadado.

## Perguntas em aberto

1. Foto de perfil e capa de projeto ficam só no navegador — falta decidir o armazenamento de
   arquivo (R2?) e o que pode ser guardado.
2. A Ficha de Evolução é conteúdo psicossocial (spec 008 rascunho)? Aqui foi tratada como tal.
3. Os papéis concedidos por pedido de acesso (acima) estão certos?
4. Crianças, fichas e eventos devem migrar para os modelos das specs 004, 008 e 009 quando forem
   aprovadas? (Provável: sim; esta spec é ponte.)

## Testes

`backend/tests/test_telas.py` (20 testes: RBAC negado por papel e por projeto, "desativa, não
exclui", auditoria, RN08 na ficha de evolução, troca de senha). `scripts/testa_privilegios.py`
com as tabelas novas nas allowlists, cada uma justificada.
