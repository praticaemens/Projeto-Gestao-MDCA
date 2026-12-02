# Pedidos de verba — spec

> **Status:** proposta do time de pessoas (Pedro), implementada para revisão do time do financeiro. Nada aqui está decidido até o financeiro aprovar; as decisões provisórias estão marcadas.

## Por quê

Hoje quem trabalha nos projetos (coordenação, educadores, psicologia) não tem como pedir dinheiro pelo sistema: o pedido vai por fora e a tesouraria lança direto. O pedido de verba fecha o ciclo **pessoas → financeiro**: quem está no projeto pede, o **perfil financeiro aprova ou rejeita**, e a aprovação já vira o lançamento de saída que a tesouraria paga.

Fica no módulo financeiro porque é dado financeiro (valor, categoria, conta) — o contrato proíbe campo financeiro em pessoas. As telas ficam no frontend único (`pessoas/frontend`), que já consome esta API.

## Quem faz o quê

| Ação | Quem | Escopo |
|---|---|---|
| Pedir | `coordenacao`, `educador`, `psicologo`, `admin` | Projetos de que é membro em `projeto_membro` (admin: qualquer) |
| Ver pedidos | quem pede; quem aprova | Quem pede: pedidos dos seus projetos. Quem aprova: todos |
| Cancelar | quem pediu (ou admin) | Só enquanto pendente |
| Aprovar / rejeitar | `tesouraria`, `diretoria`, `admin` | Todos. **Ninguém decide o próprio pedido** (409 `autoaprovacao`) |

- `/auth/eu` devolve `permissoes.pedirVerba`, `permissoes.aprovarVerba` e `projetosMembroIds`.
- **Pedir não abre o portal financeiro** (`ver` continua igual): o educador pede e acompanha pela tela de pessoas.
- Fora do recorte é **404**, não 403.
- **Decisão provisória:** a diretoria também aprova (é o "perfil financeiro"). Se o time preferir só a tesouraria, basta mudar `aprovar_verba` em `app/auth/permissoes.py`.

## Ciclo de vida

```
pendente ──aprovar──▶ aprovado ──(pagamento segue o lançamento: A pagar → Pago/Vencido)
    │
    ├──rejeitar (motivo obrigatório)──▶ rejeitado
    └──cancelar (quem pediu)──────────▶ cancelado
```

- **Aprovar** cria, **na mesma transação**, um lançamento de saída `A pagar`:
  - `valor`: o aprovado (padrão: o pedido);
  - `vencimento`: o informado, ou o `necessarioAte` do pedido, ou hoje;
  - categoria, projeto, ciclo e descrição: os do pedido; contato: o fornecedor;
  - `aprovado_por`: quem aprovou (coluna que já existia e não era usada);
  - observação: `Pedido de verba #N`.

  Passa pelas mesmas regras do `POST /lancamentos`: conta do mesmo projeto e orçamento (acima do limite → 409, a menos que venha `confirmarExcesso: true`). Se o lançamento for recusado, **o pedido continua pendente**.
- O pedido mostra `situacaoPagamento` (o status atual do lançamento): quem pediu vê quando foi pago sem precisar do portal.
- **Projeto desativado no módulo pessoas:** não recebe pedido novo (422), e um pedido pendente dele não pode mais ser aprovado (409 `projeto_inativo`) — só rejeitado.
- Pedido **nunca é apagado** (a role não tem `DELETE`). O banco recusa estado incoerente (`ck_pedido_verba_situacao`): aprovado sem lançamento, rejeitado sem motivo etc.
- Toda criação e decisão grava na `log_auditoria` (`modulo = 'financeiro'`, `entidade = 'pedido_verba'`).
- Dois cliques simultâneos em "aprovar" não geram dois lançamentos: a linha do pedido é travada (`SELECT ... FOR UPDATE`) e o segundo recebe 409 `pedido_ja_decidido`.

## API

| Rota | Corpo / parâmetros | Resposta |
|---|---|---|
| `GET /pedidos-verba/categorias` | — | categorias de saída ativas, para o formulário (quem pede não tem `GET /categorias`) |
| `GET /pedidos-verba` | `status`, `projeto`, `meus=true`, `pagina`, `tamanho` | `{itens, total, pagina, tamanho, porStatus}`; pendentes primeiro |
| `POST /pedidos-verba` | `{projetoId, cicloId?, categoriaId, descricao, justificativa?, valor, necessarioAte?, fornecedor?}` | 201, o pedido |
| `GET /pedidos-verba/{id}` | — | o pedido |
| `POST /pedidos-verba/{id}/aprovar` | `{contaFinanceiraId, formaPagamento, valor?, vencimentoISO?, observacoes?, confirmarExcesso?}` | o pedido, com `lancamentoId` |
| `POST /pedidos-verba/{id}/rejeitar` | `{motivo}` (obrigatório) | o pedido |
| `POST /pedidos-verba/{id}/cancelar` | `{motivo?}` | o pedido |

O pedido traz, além dos campos acima: `projeto` e `categoria` (nomes), `status`, `solicitante`, `decididoPor`, `decididoEm`, `motivoDecisao`, `lancamentoId`, `situacaoPagamento` e `valorAprovado`.

## Banco

A tabela `public.pedido_verba` (migration `0012_pedido_verba`) entra em `TABELAS_DO_MODULO`:
- RLS ligado, com política para a `financeiro_app`;
- `GRANT SELECT, INSERT, UPDATE`, sem `DELETE`;
- `REVOKE` das roles da Data API.

Ela tem FKs reais para:
- `projeto`, `ciclo` e `usuario` (de pessoas, que o contrato já permite referenciar);
- `categoria` e `lancamento`.

**Não muda o contrato:** o financeiro só lê `projeto_membro` nas colunas já concedidas pela `0010_leitura_equipe_financeiro`.

## Perguntas em aberto (para o time do financeiro)

1. **A coordenação continua lançando saída direto?** Hoje `lancar` inclui a coordenação nos projetos vinculados. Se "todo dinheiro passa por aprovação" valer para ela também, a coordenação sai de `lancar` e passa a pedir. Não mudei, porque altera regra e testes de vocês (`test_acesso_projeto.py`).
2. **Limite por valor?** Por exemplo, pedidos acima de R$ X precisariam da diretoria além da tesouraria. Por enquanto, uma aprovação basta.
3. **Comprovante no pedido** (orçamento do fornecedor): hoje não tem. O comprovante continua sendo do lançamento.
