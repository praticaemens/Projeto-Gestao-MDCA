# Estado do sistema — módulo pessoas

> Retrato de **2026-10-29**, atualizado em **2026-11-04** com as specs 003, 005 e 006: o que já foi construído no módulo de gestão de pessoas da MDCA, o que cada parte faz e o que falta. Escrito para quem chega agora no time, para quem revisa o trabalho e para quem vai manter o sistema depois do semestre. Para o *porquê* de cada regra, as fontes continuam sendo `../CONTEXTO_MDCA.md`, `../specs/` e `PADROES_TECNICOS.md`; este documento é o mapa do que existe.

## 1. Em poucas linhas

- O **backend** (FastAPI + Postgres) tem autenticação, perfis de acesso, trilha de auditoria imutável, cadastro de usuários, parâmetros da organização o cadastro de **projetos, ciclos anuais e grade semanal** e, em branches próprias, o cadastro de **crianças, famílias e responsáveis**, a **fila de espera**, as **matrículas** e a **frequência** (sessões, chamada e relatório). Nesta branch são **55 rotas de API** e **402 testes automatizados passando** (358 na branch de crianças e 302 na de escrita).
- O **frontend** (React + TypeScript) está publicado e tem 5 telas: login, painel, projetos, pessoas e acessos, e perfil.
- O **banco** está na migration `0007` na branch de escrita e `0008` na branch de crianças (14 tabelas), no schema `pessoas` e proteções no próprio banco: ninguém apaga pessoa, ninguém edita a auditoria e a aplicação não forja datas.
- As specs **001** (usuários, acesso e auditoria) e **002** (projetos e ciclos) estão implementadas no backend. A spec **004** (crianças, famílias e responsáveis) está **implementada na branch `feat/pessoas/004-criancas-familias`**, e as specs **003** (fila de espera), **005** (matrículas) e **006** (frequência), na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`, criada a partir dela. As quatro ainda são rascunho: os PRs só abrem depois que o time aprovar (constituição §2).
- **Onde está cada coisa:** a `main` (e o que está publicado) tem a parte de leitura e desativação. As rotas de **escrita** (criar e editar) estão na branch `feat/pessoas/001-002-rotas-de-escrita`, aguardando PR.

## 2. Como o sistema está montado

```
Navegador ──► Frontend (Cloudflare Pages)
                 │  HTTPS + token JWT no cabeçalho
                 ▼
             Backend pessoas (Render, virginia) ──► Postgres (Supabase, us-east-1)
                                                     ├─ schema pessoas     (deste módulo)
             Backend financeiro (outro time) ───────►└─ schema financeiro  (do outro time)
```

| Peça | Tecnologia | Onde roda |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, TanStack Query | `https://projeto-gestao-mdca.pages.dev` |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic | `https://projeto-gestao-mdca.onrender.com` (staging) |
| Banco | PostgreSQL 17 | Supabase, um projeto só, compartilhado com o financeiro |

- **Dois módulos, um banco, dois schemas.** O módulo pessoas é dono do schema `pessoas`; o financeiro, do `financeiro`. O único ponto de contato é a leitura de `projeto` e `ciclo` pelo financeiro, descrita em `../../CONTRATO-PROJETO-CICLO.md`.
- **Login único.** O financeiro não tem tela de login própria: ele aceita o token emitido por este módulo.

## 3. O que o backend faz

### 3.1 Login e sessão (spec 001)

- `POST /auth/login` recebe e-mail e senha e devolve um **token JWT** válido por 10 horas (um turno de trabalho), junto com nome e papéis da pessoa.
- **A mensagem de erro é sempre a mesma** — senha errada, e-mail inexistente e conta desativada respondem igual. Assim o login não vira um jeito de descobrir quem trabalha na ONG.
- **Tempo de resposta também é igual:** quando o e-mail não existe, o sistema compara a senha com um hash descartável, gastando o mesmo tempo de um login real.
- **Limite de tentativas:** 6 por e-mail e 30 por IP a cada 10 minutos. Depois disso, `429`. O contador fica no banco (não some quando o servidor reinicia), e o IP é lido de forma que um atacante não consegue falsificar.
- **Revogação imediata:** o token só carrega o id da pessoa. A cada requisição o backend confere no banco se ela continua ativa e quais papéis tem. Desativou alguém, a pessoa cai no próximo clique, mesmo com o token ainda dentro da validade.
- `GET /auth/eu` responde quem está logado; o frontend usa para saber se a sessão continua valendo.

### 3.2 Perfis de acesso (RBAC)

Quatro papéis, lista fechada (`PERSONAS.md`): `admin`, `coordenacao`, `educador`, `psicologo`. Uma pessoa pode ter mais de um. **Quem autoriza é sempre o backend**; o frontend só esconde o que daria erro de qualquer jeito.

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Organização | edita | lê | lê | lê |
| Usuários e papéis | cria, edita, revoga | lê | — | — |
| Trilha de auditoria | lê | lê | — | — |
| Projetos, ciclos e grade | cria, edita, desativa | cria, edita, desativa | lê | lê |

### 3.3 Usuários e papéis (US-02, US-04)

- **Criar usuário** com nome, e-mail, senha inicial e papéis, numa transação só: se um papel não existir, nem o usuário fica criado.
- **E-mail normalizado:** guardado numa forma única (minúsculas, domínio em ASCII), para que `Ana@MDCA.org` e `ana@mdca.org` não virem duas contas. O banco recusa qualquer outra forma.
- **Senha:** mínimo de 12 caracteres, guardada só como hash bcrypt.
- **Conceder e revogar papel**, um de cada vez. O efeito vale na próxima requisição da pessoa.
- **Revogar acesso** é desativar (`ativo: false`), nunca excluir: o histórico e a autoria da pessoa na auditoria continuam.
- **Trava do último admin:** o sistema recusa desativar ou tirar o papel do último administrador ativo, mesmo com duas pessoas tentando ao mesmo tempo.
- **Primeiro admin:** criado por linha de comando (`python -m scripts.criar_admin`), porque pela API seria preciso já ser admin.

### 3.4 Organização (US-01)

- Uma linha só, a MDCA: nome, capacidade máxima de atendimento (150) e horário de funcionamento.
- Os **eixos de atuação** (educação, nutrição, apoio psicossocial) são uma tabela de vocabulário; a organização marca em quais atua.
- Todos leem; só `admin` edita. Toda edição vai para a auditoria.

### 3.5 Trilha de auditoria (US-03)

É a resposta para "quem alterou este cadastro, e quando?".

- **Toda escrita relevante grava um registro** com quem fez, a ação, o registro afetado, o momento e os campos alterados no formato **antes → depois**. A gravação acontece **na mesma transação** da alteração: não existe alteração sem auditoria, nem auditoria de algo que não aconteceu.
- **Imutável (RN14):** ninguém edita nem apaga um registro, nem o `admin`. Não existe rota para isso, e o banco também não deixa.
- **Data à prova de falsificação:** quem preenche o momento é o banco, não a aplicação.
- **Sigilo psicossocial (RN08):** quando a tabela de atendimento psicossocial existir, a auditoria dela guardará só o metadado, nunca o texto — o sistema descarta os detalhes dessa entidade automaticamente.
- **Senha nunca vai para a auditoria:** campos com nome parecido com `senha`, `token` ou `secret` são removidos antes de gravar.
- `GET /auditoria` lista do mais recente para o mais antigo, com filtros por tipo de registro, registro, autor e período.

### 3.6 Projetos, ciclos e grade semanal (spec 002, US-05 a US-08)

- **Projeto** é permanente (RN03): nome, tipo (`edital_externo`, `projeto_da_casa` ou `a_definir`), eixo e descrição. **Nunca é excluído** — é desativado e continua referenciável, inclusive pelo financeiro, anos depois.
- **Ciclo** é a edição anual de um projeto: ano, vigência, vagas e situação (`planejado`, `em_execucao`, `encerrado`). Nasce `planejado`. O banco recusa vigência invertida e vagas zero.
- **Renovação (RN04):** renovar é criar um ciclo novo **no mesmo projeto**, apontando para o ciclo anterior. A continuidade é essa referência, nunca o ano. O sistema recusa um ciclo que "renove" outro de outro projeto.
- **Grade semanal (RN12):** os dias e horários em que o ciclo acontece (segunda a domingo, numerados de 1 a 7 no padrão ISO). É gravada inteira de uma vez, auditada uma vez só. É a base para gerar as sessões de chamada na spec de frequência.
- Toda alteração trava a linha antes de ler o valor antigo, para que duas edições simultâneas não gerem uma auditoria errada.

### 3.7 Crianças, famílias e responsáveis (spec 004, US-12, US-13, US-15)

Na branch `feat/pessoas/004-criancas-familias`, com as decisões provisórias da spec ainda em aprovação.

- **Família** é o núcleo: nome de referência ("Família Souza") e endereço. Os **responsáveis** e as **crianças** penduram nela — por isso irmãos compartilham os mesmos responsáveis e o mesmo endereço, e mudar o telefone do responsável vale para todos os filhos de uma vez (US-12).
- **Responsável** tem nome, parentesco e **pelo menos um contato** (telefone ou e-mail) — a API e o banco recusam sem. Quem deixa de responder pela criança é desativado com data e motivo, nunca apagado.
- **Criança** nasce ativa com nome, data de nascimento e família (US-13). Antes de salvar, o sistema procura **possível duplicidade**: mesmo nome, sem diferença de acento, maiúscula ou espaço, e mesma data de nascimento. Se achar, responde `409` com o cadastro parecido; a coordenação confere e, se for outra criança (gêmeos, homônimos), reenvia confirmando — e a auditoria guarda que a duplicidade foi vista.
- **Desativar e reativar (US-15):** desativar exige a data do fato (pode ser retroativa, nunca futura) e o motivo; a criança some da lista de ativos. Reativar devolve, e a saída anterior continua na auditoria com data e motivo.
- **Ninguém apaga:** não há rota de exclusão (`405`) e a role do banco não tem `DELETE` nas três tabelas.
- **Quem vê:** admin e coordenação cadastram; psicólogo só lê; **educador recebe 403** até existir o vínculo educador ↔ ciclo (sem ele, "ler" seria ler todas as crianças). O financeiro não lê nada disso.
- **Minimização:** CPF, NIS, escola e observações não existem até a MDCA dizer para que servem — mandar `cpf` no corpo é recusado.

**O que foi entregue, arquivo por arquivo** (todos em `backend/`):

| Arquivo | O que faz |
|---|---|
| `migrations/versions/0008_criancas_familias.py` | Cria `familia`, `responsavel` e `crianca`, com as regras no banco (contato obrigatório, situação coerente, nome não vazio), índices, privilégio por coluna e gatilho de `atualizado_em`. Sem `DELETE`, sem acesso do financeiro. |
| `app/models/familia.py`, `responsavel.py`, `crianca.py` | O espelho das tabelas no Python. |
| `app/schemas/crianca.py` | O formato de entrada e saída da API: apara espaços, recusa campo desconhecido, valida telefone e exige contato. |
| `app/services/criancas.py` | As regras de negócio: duplicidade, desativar/reativar, data no futuro, contato no estado final, auditoria de toda escrita. |
| `app/routers/criancas.py` | As 10 rotas e as permissões por papel. |
| `seeds/dados.py`, `seeds/dados_ficticios.py` | 7 famílias, 9 responsáveis e 12 crianças **inventados**, gravados pelo serviço (com auditoria). |
| `tests/test_criancas.py`, `tests/test_criancas_no_banco.py` | 53 testes novos, um ou mais por critério de aceite; mais 3 no `test_seed.py`. |
| `scripts/testa_privilegios.py` | Passa a aceitar a escrita de `ativo` em criança e responsável (desativar é `UPDATE`). |

**Como experimentar no banco local:** `alembic upgrade head`, depois `python -m seeds.dados_ficticios --senha <senha>`, subir o backend e abrir `http://localhost:8000/docs`. Entrar como `ana.coordenacao@seed.mdca.example` para cadastrar, `marina.psicologia@...` para ver que só lê, e `rafael.educacao@...` para ver o 403.

**Decisões provisórias que o time precisa aprovar** (pergunta em aberto da spec entre parênteses): educador sem acesso (#1); endereço em texto livre e opcional (#2); parentesco em texto livre (#3); nenhum campo de ficha (#4); família sem estado ativo/inativo (#5); criança pode trocar de família, com auditoria (#6). Se alguma mudar, muda a spec e o código acompanha.

**Um defeito pego pelos testes antes de chegar a qualquer ambiente:** a regra "inativo precisa de motivo", como estava no plano, aceitava motivo `NULL` (no Postgres, uma regra que dá `NULL` passa). Corrigida na migration e registrada no plano.

### 3.8 Fila de espera (spec 003, US-09, US-10, US-11)

Na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`.

- **Candidato com dado mínimo:** só o nome é obrigatório (decisão do cliente); contato do responsável e projeto de interesse são opcionais. A data de entrada é a do fato, nunca futura.
- **A fila sai por ordem de chegada**, com os **dias de espera** calculados. `?status=aguardando` é a fila ativa.
- **Aprovação externa (CRAS):** `nao_depende`, `aguardando`, `aprovada` ou `dispensada`, com data e observação. Enquanto está `aguardando`, a criança pode ser cadastrada, mas **não pode ser matriculada** (RN11).
- **Promover** cria o cadastro da criança já com o nome da fila, passando pela checagem de duplicidade da spec 004, e marca o candidato como `admitido`. A resposta avisa quando a pendência externa ainda está aberta.
- **Encerrar** (desistiu, não pôde ser admitido) exige data e motivo; o candidato sai da fila ativa, mas não é apagado.
- **Quem usa:** só admin e coordenação. Educador e psicólogo recebem 403.

### 3.9 Matrículas (spec 005, US-16 a US-19)

- **Matrícula** liga uma criança **ativa** a um ciclo **não encerrado**, com data de entrada dentro da vigência. Uma só matrícula ativa por criança e ciclo, garantida também no banco; depois de sair, a criança pode voltar.
- **Vagas:** `GET /ciclos/{id}/vagas` mostra totais, ocupadas e disponíveis. Ciclo cheio responde 409 `ciclo_sem_vagas` (alerta, não bloqueio): reenviar com `confirmarSemVaga` grava, e a auditoria marca que passou do limite. O ciclo é travado durante a matrícula, para duas pessoas não ocuparem a última vaga ao mesmo tempo.
- **Desligar** exige data (não futura, não anterior à entrada) e motivo; a vaga volta na hora.
- **Transferir** encerra a matrícula de origem e abre a de destino numa única operação: se o destino falhar, nada muda.
- **Rematrícula em bloco** no ciclo que renova outro: a coordenação vê as crianças do ciclo anterior e escolhe quem continua.
- **A consulta da criança** passa a trazer todas as matrículas, atuais e passadas, com o projeto e o ano (fecha o último critério da US-13).
- **Desativar a criança** encerra as matrículas ativas dela na mesma operação, senão ela continuaria aparecendo na chamada.
- **Quem usa:** admin e coordenação escrevem; psicólogo lê; educador vê as matrículas do seu ciclo pela chamada.

### 3.10 Frequência (spec 006, US-20, US-21, US-22, US-24)

- **Educadores do ciclo:** a coordenação define quais educadores (contas ativas com papel `educador`) atendem cada ciclo. É esse vínculo que libera a chamada para o educador.
- **Sessões:** geradas a partir da grade de dias ao longo da vigência; gerar de novo só acrescenta. Feriado é **cancelado com motivo** (não apagado); sessão com chamada lançada não se cancela. Dá para criar sessão avulsa (reposição).
- **Chamada:** lista só as crianças com matrícula ativa **na data da sessão**. Presente, falta ou falta justificada; lançar de novo corrige sem duplicar. Quem lançou fica gravado, e **o momento do lançamento é gravado pelo banco**: a aplicação não consegue forjar.
- **Lançamento retroativo (US-22):** conta na data da sessão. Com mais de 7 dias de atraso, a resposta sinaliza e a auditoria guarda o atraso, sem impedir.
- **Recusas:** sessão futura, sessão cancelada, ciclo encerrado e matrícula que não estava ativa naquela data.
- **Relatório (US-24):** por criança, presenças, faltas, justificadas e percentual no período, com destaque para quem tem faltas seguidas acima do limite (padrão 3).
- **Quem usa:** coordenação tudo; educador só a chamada e as sessões dos **seus** ciclos (403 nos outros); psicólogo nada.

### 3.11 Fronteira com o módulo financeiro

- A migration `0007` dá à role do financeiro leitura **somente** de `projeto` e `ciclo` (a superfície do contrato), das colunas `id, nome, email, ativo` de `usuario` — sem a senha — e dos papéis, que ele usa para autorizar com o mesmo login. Ela não lê nada de criança, família ou atendimento, e um teste confere isso.
- Pendente do contrato: a spec 002 trocou `projeto.eixo` (texto) por `eixo_atuacao_id`, e o financeiro ainda não tem leitura de `eixo_atuacao` nem registrou o aceite dessa mudança no contrato.
- O financeiro valida o mesmo token de login deste módulo.

### 3.12 Regras comuns a todas as rotas (contrato de API)

- Prefixo `/api/v1`, recursos em português no plural.
- **Erro sempre no mesmo formato:** `{"erro": {"codigo", "mensagem", "detalhes"}}`. O frontend reage pelo `codigo`.
- **Listas paginadas:** `?pagina=&tamanho=` (máximo 200), resposta `{"itens", "total", "pagina", "tamanho"}`.
- **Campos em camelCase** na resposta (`criadoEm`), em português.
- **Datas sempre em UTC** — garantido por conexão com o banco desde 2026-10-29.
- **Sem `DELETE` de pessoa ou projeto.** O único `DELETE` da API é o de papel de usuário.
- A documentação interativa (`/docs`) fica disponível em staging e desligada em produção.

### 3.13 Todas as rotas

| Rota | Quem usa | Na `main`? |
|---|---|---|
| `GET /saude` | qualquer um (verificação do servidor) | sim |
| `POST /auth/login`, `GET /auth/eu` | qualquer um / logado | sim |
| `GET /usuarios` | admin, coordenacao | sim |
| `PATCH /usuarios/{id}` (revogar/devolver acesso) | admin | sim |
| `POST /usuarios` | admin | branch |
| `POST /usuarios/{id}/papeis`, `DELETE /usuarios/{id}/papeis/{codigo}` | admin | branch |
| `GET /organizacao` | todos os papéis | branch |
| `PATCH /organizacao` | admin | branch |
| `GET /auditoria` | admin, coordenacao | branch |
| `GET /projetos`, `GET /ciclos`, `GET /eixos-de-atuacao` | todos os papéis | sim |
| `PATCH /projetos/{id}` (desativar/reativar) | admin, coordenacao | sim |
| `POST /projetos`, `GET /projetos/{id}`, `PATCH /projetos/{id}` (editar dados) | escrita: admin, coordenacao | branch |
| `GET`/`POST /projetos/{id}/ciclos`, `GET`/`PATCH /ciclos/{id}` | escrita: admin, coordenacao | branch |
| `GET`/`PUT /ciclos/{id}/dias` | escrita: admin, coordenacao | branch |
| `GET`/`POST /familias`, `GET`/`PATCH /familias/{id}` | leitura: admin, coordenacao, psicologo; escrita: admin, coordenacao | branch 004 |
| `POST /familias/{id}/responsaveis`, `PATCH /responsaveis/{id}` | admin, coordenacao | branch 004 |
| `GET`/`POST /criancas`, `GET`/`PATCH /criancas/{id}` | leitura: admin, coordenacao, psicologo; escrita: admin, coordenacao | branch 004 |
| `GET`/`POST /fila-espera`, `GET`/`PATCH /fila-espera/{id}`, `POST /fila-espera/{id}/promover`, `POST /fila-espera/{id}/encerrar` | admin, coordenacao | branch 003-005-006 |
| `POST /matriculas`, `GET /matriculas/{id}`, `POST /matriculas/{id}/desligar`, `POST /matriculas/{id}/transferir` | leitura: admin, coordenacao, psicologo; escrita: admin, coordenacao | branch 003-005-006 |
| `GET /ciclos/{id}/matriculas`, `GET /ciclos/{id}/vagas`, `GET`/`POST /ciclos/{id}/rematricula` | idem | branch 003-005-006 |
| `GET`/`PUT /ciclos/{id}/educadores`, `POST /ciclos/{id}/sessoes/gerar`, `POST /ciclos/{id}/sessoes`, `PATCH /sessoes/{id}`, `GET /ciclos/{id}/frequencia` | admin, coordenacao | branch 003-005-006 |
| `GET /ciclos/{id}/sessoes`, `GET`/`PUT /sessoes/{id}/chamada` | admin, coordenacao e o educador do ciclo | branch 003-005-006 |

"Branch" = `feat/pessoas/001-002-rotas-de-escrita`, ainda não mesclada na `main` nem publicada. "Branch 004" = `feat/pessoas/004-criancas-familias`, criada a partir dela; o PR espera a aprovação da spec 004. "Branch 003-005-006" = `feat/pessoas/003-005-006-fila-matriculas-frequencia`, criada a partir da 004.

## 4. Banco de dados

| Migration | O que criou |
|---|---|
| 0001 | organização, eixos de atuação, usuário, papel, usuário↔papel, log de auditoria, limite de login (com os 4 papéis e os 3 eixos) |
| 0002 | privilégio restritivo por padrão: toda tabela nova nasce **sem `DELETE`** para a aplicação |
| 0003 | correção de nomes de restrições da organização |
| 0004 | e-mail normalizado garantido no banco; datas de criação e atualização só preenchidas pelo banco |
| 0005 | role de backup, somente leitura |
| 0006 | projeto, ciclo e grade semanal |
| 0007 | leitura do financeiro sobre projeto, ciclo, usuário (sem senha) e papéis |
| 0008 | família, responsável e criança (branch 004), sem `DELETE` e sem leitura do financeiro |
| 0009 | fila de espera (branch 003-005-006) |
| 0010 | matrícula, com uma só ativa por criança e ciclo garantida no banco |
| 0011 | educadores do ciclo, sessões e presenças; o momento do lançamento é do banco |

**Proteções que estão no banco, e não só no código:**

- A aplicação conecta com uma role (`pessoas_app`) diferente da que cria as tabelas, e essa role **não consegue apagar** pessoa, projeto, ciclo nem auditoria. Só apaga em quatro tabelas de vínculo ou contador, e um teste falha se aparecer uma quinta.
- A aplicação **não consegue escrever** nas colunas de id e de data de criação e atualização, nem editar a auditoria.
- Toda tabela com `atualizado_em` tem um gatilho no banco que preenche a data.
- O schema `pessoas` fica fora da API pública automática do Supabase.

## 5. Frontend (na `main`, publicado)

| Tela | O que faz | Quem vê |
|---|---|---|
| Login | entra com e-mail e senha; mensagens diferentes para senha errada, excesso de tentativas e servidor fora do ar | todos |
| Painel | número de projetos, de projetos ativos e de pessoas com acesso | todos |
| Projetos | lista com busca, filtro por tipo, ordenação e desativar/reativar | todos; ação só admin e coordenação |
| Pessoas e acessos | lista de usuários com papéis, revogar e devolver acesso | admin e coordenação; ação só admin |
| Meu perfil | dados da própria conta | todos |

Regras do frontend: o token fica **só em memória** (recarregar a página pede login de novo, de propósito); é proibido `localStorage` e `console.log`; nenhum dado é inventado na tela — tudo vem da API; o visual usa o design system compartilhado com o financeiro.

As telas para as rotas novas (criar projeto e ciclo, grade, criar usuário, organização, consulta da auditoria) ainda não existem.

## 6. Ferramentas de operação

| Ferramenta | Para que serve |
|---|---|
| `seeds/dados_ficticios.py` | Popula o banco com dados **inventados**: 8 usuários (um de cada papel, um desativado), 24 projetos, 19 ciclos com renovação encadeada, 25 dias de grade. Recusa produção sempre. |
| `scripts/criar_admin.py` | Cria o primeiro administrador. |
| `scripts/valida_ambiente.py` | Confere o `.env` sem mostrar nenhum valor. |
| `scripts/testa_privilegios.py` | Confere, pelo catálogo do banco, que as proteções da seção 4 estão de pé. |
| `scripts/inventario_seguranca.py` | Inventário de segurança do ambiente. |
| `infra/backup/` | Backup diário cifrado do schema `pessoas` e teste de restauração. **Pronto, mas desligado** até alguém configurar o armazenamento (`BACKUP.md`). |
| `.githooks/pre-commit` | Recusa commit que contenha credencial. Ative com `git config core.hooksPath .githooks`. |

## 7. Qualidade

- **302 testes** na branch de escrita (**358** na branch 004 e **402** na branch 003-005-006), rodados contra um Postgres 17 real e descartável. Cobrem cada permissão negada, cada escrita gerando auditoria, a ausência de exclusão, a revogação imediata, o limite de tentativas e casos de concorrência real entre sessões.
- **20 testes** no frontend.
- Lint limpo (`ruff` e `eslint`), `alembic check` sem diferença entre o código e o banco, e a checagem de privilégios do banco toda OK.
- O projeto passou por várias rodadas de **revisão adversarial**; cada correção tem um teste, conferido por mutação (desfazer a correção faz o teste falhar).

Como rodar localmente: `RETOMADA.md`, seção "Montando o ambiente".

## 8. Linha do tempo

| Data | Entrega |
|---|---|
| 03/09 a 16/09 | Constituição, spec 001, esqueleto do backend, migrations 0001 a 0005, segurança fundacional, backup |
| 22/09 | Spec 002 e migration 0006 (projetos e ciclos); superfície enviada ao financeiro |
| 27/09 a 29/09 | Esqueleto do frontend, design system, telas lendo do banco, dados fictícios; backend passa do Cloud Run para o Render |
| 30/09 | API publicada: login, rate limit, RBAC, rotas de leitura e desativação |
| 05/10 a 06/10 | Remoção dos arquivos com credencial e trava contra repetir; migration 0007 e autenticação do financeiro |
| 06/10 a 08/10 | Rotas de escrita das specs 001 e 002 (branch `feat/pessoas/001-002-rotas-de-escrita`) |
| 20/10 | Suíte completa rodada: 298 testes passando, com a 0007 |
| 29/10 | Datas em UTC, trava de `DELETE` por catálogo, spec 004 em rascunho, este documento |
| 29/10 | Spec 004 implementada na branch `feat/pessoas/004-criancas-familias`: migration 0008, 10 rotas, seed de famílias e crianças fictícias, 355 testes |
| 04/11 | Specs 003 (fila de espera), 005 (matrículas) e 006 (frequência) escritas e implementadas na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`: migrations 0009 a 0011, 37 rotas novas, seed de fila, matrículas e chamadas fictícias, 398 testes |

## 9. Situação por história (Jira, projeto SCRUM)

| História | Situação |
|---|---|
| US-01 Organização (SCRUM-24) | backend pronto na branch; falta tela |
| US-02 Usuários e perfis (SCRUM-25) | backend pronto na branch; falta tela de criação |
| US-03 Auditoria (SCRUM-26) | backend pronto na branch; falta tela |
| US-04 Entrada e saída de usuários (SCRUM-34) | revogação pronta na `main`; falta só a sinalização de inatividade, que depende do cliente definir o prazo |
| US-05 a US-08 Projetos, ciclos, renovação e grade (SCRUM-28, 37, 38, 39) | leitura na `main`; escrita na branch; falta combinar com o PR #1, que implementa as mesmas rotas |
| US-40 Dados fictícios (SCRUM-55) | crianças, famílias, fila, matrículas, sessões e chamadas fictícias no seed (branch 003-005-006) |
| US-12, US-13, US-15 Família, criança, desativação (SCRUM-32, 33, 35) | backend pronto na branch 004 (e as matrículas da criança, na branch 003-005-006); spec aguardando aprovação do time; falta tela |
| US-09, US-10, US-11 Fila de espera e CRAS (SCRUM-40, 50, 41) | backend pronto na branch 003-005-006; spec aguardando aprovação; falta tela |
| US-16, US-17, US-18 Matrícula, vagas, desligamento e transferência (SCRUM-42, 44, 52) | backend pronto na branch 003-005-006, com a rematrícula (US-19) junto; spec aguardando aprovação; falta tela |
| US-20, US-21, US-22 Sessões, chamada e lançamento retroativo (SCRUM-45, 46, 47) | backend pronto na branch 003-005-006, com o relatório (US-24) junto; spec aguardando aprovação; falta tela |

## 10. O que falta

**Para fechar o que já foi feito**
- Abrir o PR da branch de escrita e decidir, com o autor do PR #1, qual implementação das rotas de projeto e ciclo entra.
- CI no GitHub Actions (há uma branch em andamento, `feat/CI`).
- Ligar o backup (bucket no R2 e segredos no GitHub) e fazer o primeiro teste de restauração.
- Trocar as credenciais que ficaram no histórico do Git em 22/09.

**Decisões que dependem da MDCA** (sem resposta, o sistema segue o caminho mais restritivo)
- Terceiro tipo de projeto; dois ciclos no mesmo ano; nome de projeto único; desativação de projeto com data e motivo.
- Transições permitidas de situação do ciclo.
- Prazo de inatividade que sinaliza uma conta para revisão.
- As perguntas em aberto das specs 003 a 006: o que o educador vê, endereço, parentesco, campos da ficha, critérios de prioridade da fila, limite de faltas seguidas e de dias de atraso.

**Próximas specs do backend**, na ordem de dependência: 003, 004, 005 e 006 estão implementadas e aguardam aprovação → 007 psicossocial → benefícios, consentimento, RH, alertas e exportação completa.
