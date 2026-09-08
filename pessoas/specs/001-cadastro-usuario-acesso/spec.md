# 001 — Cadastro da Organização, Usuários, Perfis de Acesso e Auditoria

> Cobre o épico **EP-01 — Fundação do Sistema** do backlog (`MDCA_Pessoas_Requisitos (1).docx`), histórias US-01 a US-04. É a base que bloqueia todo o resto (Fase 0 / Fase 1 do plano de execução).

## Problema

O sistema precisa saber **quem é quem** antes de guardar qualquer dado de criança: qual papel cada pessoa da equipe tem, o que cada papel pode ver e fazer, e quem fez o quê e quando. Isso responde diretamente à pergunta de elicitação *"quem alterou este cadastro, e quando?"* (CONTEXTO_MDCA.md §1) e ao contexto organizacional de equipe pequena com voluntariado rotativo (§4).

Também é aqui que entram os parâmetros institucionais da MDCA (eixos de atuação, capacidade máxima de atendimento) usados por painéis e relatórios em todo o resto do sistema.

## Fora de escopo

- Cadastro de crianças, famílias, fila de espera, projetos/ciclos, matrículas, presenças, psicossocial e benefícios — specs futuras (002 em diante).
- Cadastro de **funcionários e voluntários como registro de RH** (dados admissionais, documentos, CTPS, termo de adesão — épico EP-13 da correção ao backlog). Esta spec cobre apenas o **usuário do sistema** e seu **papel de acesso**; o prontuário funcional/de voluntariado é uma spec separada.
- Provisionamento de infraestrutura real (projeto no Supabase, serviço no Cloud Run, bucket no R2, domínio no Pages) — fica em documentação de operação, não em spec de domínio.
- Autenticação via provedor externo (Google, etc.) — não mencionado pela elicitação; usar o mecanismo mais simples que atenda "só equipe interna" até haver necessidade declarada de outro.

## Regras de negócio

- **RN09** (CONTEXTO_MDCA.md §6): toda escrita relevante gera registro de auditoria com usuário, ação, entidade, identificador e momento. `detalhes_json` pode conter valor anterior/novo de campos pessoais de entidades não confidenciais — exceção deliberada à proibição geral de logar dado pessoal (constituição §1), restrita a essa tabela.
- **RN08/RN14** (CONTEXTO_MDCA.md §6): o log de auditoria é imutável — ninguém, incluindo `admin`, edita ou apaga um registro já gravado — **e nunca contém o conteúdo de um atendimento psicossocial**, só o metadado da alteração. A auditoria não é um canal alternativo para ler o que RN08 protege.
- **Acesso é só para equipe interna.** Não existe papel de acesso para parceiros, financiadores, famílias atendidas ou responsáveis legais (persona explícita no backlog, reafirmando CONTEXTO_MDCA.md §10).
- **Revogar acesso é imediato e não apaga histórico.** Toda rota autenticada confere `usuario.ativo` a cada requisição — não basta invalidar na emissão do token. Registros de auditoria e autoria em outras entidades permanecem intactos após a revogação (US-04).
- Papéis previstos: `admin`, `coordenacao`, `educador`, `psicologo` (CONTEXTO_MDCA.md §9.1 e §10). Nenhum papel além desses é criado sem spec própria — inclusive o papel de acesso do Administrativo/RH (EP-13), que fica em aberto até a spec daquele épico decidir (ver `docs/PERSONAS.md`).

## Comportamento esperado

**Parâmetros institucionais (US-01)**
- Dado que um `admin` está na tela de dados institucionais, quando preenche nome da organização, eixos de atuação (educação, nutrição, apoio psicossocial) e capacidade máxima de atendimento, então o sistema salva esses dados e passa a usá-los como referência em painéis/relatórios.
- Dado que os eixos de atuação estão cadastrados, quando um projeto é criado (spec futura), então pode ser associado a um ou mais eixos.

**Usuários e perfis de acesso — RBAC (US-02)**
- Dado um usuário com papel `educador`, quando acessa o sistema, então vê apenas as turmas/sessões dos ciclos aos quais está vinculado — sem acesso ao cadastro completo de famílias.
- Dado um usuário com papel `coordenacao`, quando tenta acessar o **conteúdo** de um atendimento psicossocial, então o acesso é negado e a tentativa é auditada.
- Dado que só equipe interna acessa o sistema, quando um usuário é criado, então não é possível atribuir a ele um papel externo (parceiro, financiador, família) — porque esse papel não existe no sistema.

**Trilha de auditoria (US-03)**
- Dado qualquer operação de escrita sobre cadastro, matrícula, presença ou benefício (specs futuras), quando executada, então é registrada em log com usuário, ação, entidade afetada e momento.
- Dado um registro de auditoria, quando consultado por `coordenacao` ou `admin`, então mostra valor anterior e novo valor dos campos alterados.
- Dado um log de auditoria, quando qualquer usuário tenta editá-lo ou apagá-lo, então o sistema recusa a operação.

**Entrada e saída de usuários (US-04)**
- Dado um usuário que deixou a organização, quando seu acesso é revogado, então ele perde acesso imediatamente, mas seus registros históricos e autoria em logs permanecem.
- Dado um usuário inativo por mais de um período configurável, quando `coordenacao` consulta o painel de usuários, então a conta aparece sinalizada como candidata a revisão. (Período exato: ver Perguntas em aberto.)

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Parâmetros institucionais | CRUD | leitura | leitura | leitura |
| Usuários e papéis | CRUD | leitura | — | — |
| Auditoria | leitura | leitura | — | — |

(Reproduz CONTEXTO_MDCA.md §10 para as linhas relevantes a esta spec.) Toda verificação é feita no backend — nunca só ocultando elemento de interface.

## Dados

Entidades previstas em CONTEXTO_MDCA.md §9.1:

```
organizacao       (id, nome, eixos_atuacao, capacidade_maxima_atendimento,
                   horario_funcionamento)

usuario           (id, nome, email, senha_hash, ativo, criado_em)
papel             (id, codigo, descricao)
usuario_papel     (usuario_id, papel_id)
log_auditoria     (id, usuario_id, acao, entidade, entidade_id,
                   ocorrido_em, detalhes_json)
```

> Ao escrever `plano.md`, decidir se `eixos_atuacao` é tabela própria (`eixo_atuacao`) ou campo estruturado — projeto (spec futura) precisa referenciar eixo(s).

## Critérios de aceite

- [ ] `admin` cadastra nome da organização, eixos de atuação e capacidade máxima; valores ficam disponíveis para outras telas.
- [ ] `admin` cria usuário e atribui um ou mais papéis dentre `admin`, `coordenacao`, `educador`, `psicologo`.
- [ ] Usuário `educador` autenticado não consegue listar famílias/crianças fora dos ciclos aos quais está vinculado (checagem no backend, testável independentemente do frontend).
- [ ] Tentativa de `coordenacao` acessar conteúdo psicossocial retorna erro de autorização **e** gera entrada de auditoria.
- [ ] Toda operação de escrita coberta pelas specs já existentes gera uma linha em `log_auditoria` com usuário, ação, entidade, id da entidade e timestamp.
- [ ] Consulta a um registro de auditoria mostra valor antigo e novo dos campos alterados — **exceto** para entidades marcadas como confidenciais (hoje, `atendimento_conteudo`), cujo log traz só o metadado da alteração, nunca o texto.
- [ ] Requisição de update/delete diretamente sobre `log_auditoria` é rejeitada pela API, independentemente do papel do usuário autenticado.
- [ ] Revogar acesso de um usuário: (a) o próximo request autenticado dele é rejeitado, mesmo com um token ainda não expirado — a checagem de `usuario.ativo` acontece a cada requisição; (b) não altera nem remove logs ou registros anteriormente criados por ele.
- [ ] Tentativas de login com senha incorreta são limitadas por taxa (rate limit) — não existe endpoint de autenticação sem alguma proteção contra força bruta.
- [ ] Não existe rota, papel ou fluxo de criação de usuário que permita acesso externo (parceiro, financiador, família, responsável legal).

## Perguntas em aberto

1. **SPIKE-06** (backlog): o voluntário remoto se enquadra como usuário do sistema? Se sim, com qual papel/permissões? Sem essa definição, não criar um papel `voluntario` por suposição.
2. Qual é o **período configurável** de inatividade que sinaliza uma conta como candidata a revisão (US-04)? Não definido pelo cliente — não inventar um número; ficar sem esse recurso até haver resposta, ou implementá-lo como configuração vazia/desligada por padrão.
3. Quando um **psicólogo sai da ONG**, quem herda o acesso ao histórico dele? (Pergunta em aberto #6 do CONTEXTO_MDCA.md, diretamente relevante a esta spec — afeta se `log_auditoria`/atendimentos precisam de um mecanismo de transferência de titularidade.)
4. Quantas pessoas há na coordenação hoje, e alguém já usou algum sistema antes? (Pergunta em aberto #8 do CONTEXTO_MDCA.md — afeta o quão simples a tela de gestão de usuários precisa ser.)
5. Ver também pergunta em aberto #9 do CONTEXTO_MDCA.md (admin criar acesso indevido para si mesmo) — decisão já tomada de não mitigar tecnicamente na v1, registrada lá.
