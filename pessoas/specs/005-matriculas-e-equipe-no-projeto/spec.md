# 005 — Matrículas e equipe no projeto

> **RASCUNHO para aprovação.** Cobre **EP-05** (matrículas) e a parte de vínculo de pessoal do **EP-13**. Origem: "Notas do que fazer" ("add pessoas em um projeto, funcionário e criança"; "uma criança pode estar vinculada a mais de um projeto ao mesmo tempo") e a tela de detalhe do projeto no protótipo.

## Problema

No protótipo, adicionar criança ou funcionário a um projeto é só uma lista dentro do projeto. No modelo real, quem participa de algo está vinculado a um **ciclo** (RN03/RN05), não ao projeto genérico, e uma criança pode participar de mais de um projeto ao mesmo tempo. É preciso definir o vínculo antes de haver tela.

## Fora de escopo

- Cadastro da criança (004) e do funcionário (EP-13).
- Presença/sessões (006).
- Criar/renovar ciclo (spec 002; o que falta nela está nas perguntas).

## Regras de negócio

- **RN05**: matrícula vincula **criança ↔ ciclo**, com data de entrada e possível data de saída.
- Uma criança pode ter **várias matrículas ativas simultâneas**, em ciclos de projetos diferentes. Não há `UNIQUE` por criança.
- **RN11**: criança com cadastro "aguardando aprovação externa" **não pode** ser matriculada.
- Matrícula nunca é excluída; encerra-se com data de saída (e motivo).
- Matrícula respeita `ciclo.vagas`; estourar exige decisão (ver perguntas).
- **RN09**: criar/encerrar matrícula e vincular/desvincular equipe gera auditoria.
- Funcionário/voluntário vinculado ao ciclo não é "excluído" do projeto: o vínculo ganha data de fim (RN13).

## Comportamento esperado

- Dada a coordenação, quando adiciona uma criança a um ciclo (a tela do projeto resolve o ciclo vigente), então nasce uma matrícula com `data_entrada`.
- Dada uma criança já matriculada em outro projeto, quando é adicionada a mais um, então a operação é permitida e ela passa a aparecer nos dois.
- Dado um ciclo sem vagas, quando se tenta matricular, então o backend responde com erro de código estável (`ciclo_sem_vaga`) e a tela explica.
- Dado um vínculo de equipe, quando a coordenação o encerra, então some da lista ativa mas segue no histórico.
- Dado um `educador`, então só registra presença nos ciclos a que está vinculado — este vínculo é o que define isso.

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Matrícula | criar/encerrar | criar/encerrar | leitura (seus ciclos) | leitura |
| Vínculo de equipe ao ciclo | criar/encerrar | criar/encerrar | leitura | leitura |

## Dados

```
matricula          (id, crianca_id, ciclo_id, data_entrada, data_saida, motivo_saida, criado_em)
vinculo_equipe     (id, ciclo_id, usuario_id | funcionario_id, funcao, data_inicio, data_fim)
```

`funcionario` ainda não tem modelo (CONTEXTO §5, EP-13); por isso `vinculo_equipe` só é definido quando essa spec existir. Hoje só dá para vincular `usuario`.

## Critérios de aceite

- [ ] Uma criança tem duas matrículas ativas em ciclos de projetos distintos.
- [ ] Matricular criança "aguardando aprovação externa" é recusado pelo backend.
- [ ] Não existe `DELETE` em `matricula`; sair é preencher `data_saida`.
- [ ] `data_saida` anterior a `data_entrada` é rejeitada.
- [ ] Matrícula e vínculo geram entrada em `log_auditoria`.
- [ ] `educador` sem vínculo ao ciclo não consegue ler suas matrículas.

## Perguntas em aberto

1. **Bloqueante:** a spec 002 não tem rota para **alterar ciclo** (o protótipo permite editar a data de fim do projeto). Qual entidade a "data de fim do projeto" realmente altera: `ciclo.data_fim`? Isso exige `PATCH /ciclos/{id}` e auditoria — emenda à 002.
2. Pode matricular acima de `vagas`? Com autorização de quem?
3. Dois ciclos do mesmo projeto no mesmo ano (pergunta #1 da 002) muda o que significa "o ciclo vigente" na tela do projeto.
4. O papel Administrativo/RH existe? Sem ele, quem vincula funcionário (`PERSONAS.md`)?
5. Psicólogo é "equipe do projeto" ou transversal?
