# Personas — referência canônica

> Lista fechada de atores usados em toda spec, no campo "Permissões". Não crie um ator novo numa spec sem antes adicioná-lo aqui. Fonte: `MDCA_Pessoas_Requisitos (1).docx` §2 e `MDCA_Pessoas_Requisitos_Correcoes.docx` §2.

## Decisão de nomenclatura

O documento de correções aponta uma divergência entre dois materiais do grupo: `MDCA_Pessoas_Requisitos (1).docx` nomeia personas só pelo papel (Coordenação, Educador...); `Personas_e_UserStories_ONG.docx` usa nomes fictícios (Marta, Carla, Diego, Fernanda), e pede que **o grupo** escolha um padrão único antes da entrega de E1.

**Recomendação:** usar nome de papel em toda documentação técnica (specs, código, API, banco) — é o que já está em uso no `CONTEXTO_MDCA.md`, no modelo de permissões e nas migrations previstas (`papel.codigo`). Reservar nomes fictícios (Marta, Carla, Diego, Fernanda) para material de elicitação, apresentação e discurso com a MDCA, nunca para nomear um papel de acesso ou uma coluna de banco. **Esta é uma recomendação, não uma decisão travada** — confirmar com o restante da turma antes de considerar fechada.

## Usuários do sistema (papel de acesso já confirmado)

| Persona | Papel no sistema (`papel.codigo`) | Acesso principal | Fonte |
|---|---|---|---|
| Coordenação | `coordenacao` | Cadastra crianças/famílias, gerencia fila, matrículas, indicadores, pendências. | Backlog §2 |
| Educador(a) / Professor(a) | `educador` | Conduz atividades; registra presença/falta apenas dos ciclos aos quais está vinculado. | Backlog §2 |
| Psicólogo(a) / Equipe Psicossocial | `psicologo` | Único papel com acesso ao **conteúdo** do atendimento psicossocial (RN08). | Backlog §2 |
| Administrador(a) do Sistema | `admin` | Cadastros estruturantes, usuários e papéis. **Não** vê conteúdo psicossocial (RN08 aplica-se a todos, inclusive admin). | Backlog §2 |
| Tesouraria | `tesouraria` | **Módulo financeiro.** Registra e altera lançamentos e contas. Nenhum acesso a dado de criança. | Migration `0008_public` (2026-11-10) |
| Diretoria | `diretoria` | **Módulo financeiro.** Consulta o financeiro e a prestação de contas. Nenhum acesso a dado de criança. | Migration `0008_public` (2026-11-10) |

> `tesouraria` e `diretoria` entraram na lista quando os dois módulos passaram a dividir o schema `public` com uma tabela `papel` só (`../../CONTRATO-PROJETO-CICLO.md`, "Schema único"). Eles não dão acesso a nada do módulo pessoas: nenhuma rota daqui os aceita em `exige_papeis`. Quem os concede é o `admin`, pelo `PUT /api/v1/acessos/{id}` do financeiro.

## Enquadramento como usuário ainda pendente

Estas personas **podem** vir a ser usuárias do sistema, mas isso depende de resposta da MDCA — não são tratadas como usuárias confirmadas enquanto a pendência não for resolvida, e nenhuma spec deve criar papel de acesso para elas por suposição.

| Persona | Situação | Depende de | Fonte |
|---|---|---|---|
| Administrativo/RH ("Fernanda" em `Personas_e_UserStories_ONG.docx`) | Vai operar o cadastro de funcionários/voluntários (EP-13) — mas ainda sem `papel.codigo` definido. Decidir na spec de EP-13 se reaproveita `admin`/`coordenacao` ou cria papel novo. **Prioritário:** EP-13 é Must/MVP, então essa decisão bloqueia a spec, não só uma US isolada. | Decisão da equipe (não do cliente) | Correções §2 |
| Voluntário(a) Remoto(a) | O próprio backlog diz que "seu enquadramento como usuário do sistema depende de definição da MDCA" — pode nem vir a ter login. | Resposta da MDCA (SPIKE-06) | Backlog §2, SPIKE-06 |

## Não são usuários do sistema (sem login, aparecem só como dado)

| Persona | Papel no domínio | Observação |
|---|---|---|
| Responsável Legal | Assina consentimento; pode solicitar revogação. | Solicitação é sempre presencial, registrada por `coordenacao` — não tem tela própria. |
| Criança ou Adolescente Atendido(a) | Titular dos dados tratados. | Sujeito de proteção reforçada (LGPD art. 14, ECA) — nunca é usuário, nunca acessa o sistema. |

## Regra de uso nas specs

Ao preencher a seção "Permissões" de uma spec nova, referencie apenas os `papel.codigo` desta tabela. Se uma história do backlog precisar de uma persona que não está aqui (ex.: um papel novo para EP-13), a spec correspondente formaliza o papel novo e este arquivo é atualizado antes do PR — não durante a implementação.
