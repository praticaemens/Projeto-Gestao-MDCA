# Guia do site — cada tela, quem vê e o que cada botão faz

> **Retrato de 2026-12-01**, conferido no navegador com os 7 perfis de demonstração (dados fictícios, banco local `mdca_demo`), clicando em todos os itens do menu: 60 telas abertas, **nenhum erro** de tela, de console ou de rede. O fluxo de pedido de verba foi feito de ponta a ponta pelas telas (pedir → aprovar → lançamento → acompanhar → rejeitar).
>
> Esconder um item do menu **não é** a segurança do sistema: quem recusa é sempre o backend, a cada requisição. A coluna "quem vê" diz o que o menu mostra; o backend confere de novo.

## Quem vê o quê no menu

| Tela | admin | coordenação | educador | psicólogo | tesouraria | diretoria |
|---|---|---|---|---|---|---|
| Painel | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Projetos | ✓ | ✓ | ✓ | ✓ | ✓ (leitura) | ✓ (leitura) |
| Crianças | ✓ | ✓ | seus projetos | seus projetos | | |
| Calendário | ✓ | ✓ | seus projetos | seus projetos | | |
| Pessoas e acessos | ✓ | ✓ | | | | |
| **Pedidos de verba** | ✓ | ✓ | ✓ | ✓ | | |
| Pedidos de acesso | ✓ | | | | | |
| Painel financeiro, Lançamentos, Prestação de contas | ✓ | projetos vinculados | | | ✓ | ✓ (leitura) |
| **Aprovações de verba** | ✓ | | | | ✓ | ✓ |
| Fichas | ✓ | ✓ | ✓ | ✓ | | |
| Atendimentos | ✓ (metadado) | ✓ (metadado) | | ✓ | | |

## Telas

### Entrar (login)
- **E-mail / Senha → Entrar:** abre a sessão. O token fica só na memória: recarregar a página pede login de novo (proposital, ver `frontend/CLAUDE.md`).

### Barra do topo (todas as telas)
- **Ícone de painel lateral:** recolhe ou abre o menu.
- **Selo do papel** (ex.: "Tesouraria"): o perfil com que você entrou.
- **Engrenagem → Preferências de exibição:** tema (claro, escuro, sistema) e densidade.
- **Avatar (iniciais):** nome e e-mail, **Meu perfil** (abre Configurações) e **Sair**.

### Painel
- Indicadores: **Projetos ativos**, **Ciclos em execução**, **Pessoas com acesso** (admin/coordenação) e **Pedidos de verba aguardando** (novo: quem pede vê os dos seus projetos; quem aprova, a fila inteira).
- **Eventos futuros** dos projetos.
- **Filtro Ativos/Inativos/Todos**, **busca** e **Cartão/Lista:** filtram os projetos. **Clicar num projeto** abre a página dele.

### Projetos
- **Novo projeto** (admin/coordenação): nome, tipo, eixo, descrição e coordenador. **Novo:** o projeto já nasce com **conta corrente, poupança e caixa no financeiro** — sem conta, nenhum pedido de verba dele poderia ser aprovado.
- Filtros **Tipo / Situação** e busca. **Desativar / Reativar** (projeto nunca é apagado, RN01).
- **Página do projeto:**
  - dados do projeto e **Configurações do projeto** (editar);
  - **Ciclos**;
  - **Equipe**: **Adicionar à equipe** e **Remover da equipe**. A equipe decide o que educador e psicólogo veem, e agora também onde podem pedir verba;
  - **Crianças do projeto** e **Eventos**;
  - **Fichas de evolução** (só psicologia);
  - **Novo — Financeiro do projeto**:
    - **saldo realizado, entradas e saídas**, vindos do financeiro, para quem pode ver o projeto lá;
    - **pedidos de verba aguardando e aprovados**;
    - link **Pedir verba** ou **Ver aprovações de verba**.

### Crianças
- **Nova criança**, filtro por **Projeto**, **Mostrar inativas**.
- Por criança:
  - **Editar**;
  - **Mudar projeto**;
  - **Desativar**, com motivo (nunca apaga);
  - clicar abre o **perfil**, com ficha, família, responsáveis e matrículas. O educador vê sem família e responsáveis.
- Criar ou renomear com o mesmo nome e nascimento de outra criança avisa **possível duplicidade** (pode confirmar).

### Calendário
- **Novo evento**, **Mês anterior / Próximo mês / Hoje**; clicar num dia mostra os eventos dele. **Cancelar evento** (com confirmação) e **desfazer** o cancelamento.

### Pessoas e acessos (admin, coordenação)
- **Nova pessoa**, filtros **Todas / Funcionários / Psicólogos / Papel**.
- Por pessoa: **Editar pessoa**, **Revogar acesso** / **Reativar** — revogar vale no próximo clique da pessoa, nos dois módulos.

### Pedidos de verba (novo — admin, coordenação, educador, psicólogo)
- **Novo pedido:**
  - **Projeto**: só os projetos de cuja equipe você faz parte;
  - **Categoria do gasto**: as de saída do financeiro;
  - **O que precisa** e **Valor**;
  - opcionais: **Precisa até**, **Fornecedor** e **Justificativa**.

  O botão **Enviar ao financeiro** manda o pedido para a fila de aprovação.
- **Lista "Pedidos dos seus projetos":**
  - situação: *Aguardando o financeiro*, *Aprovado*, *Rejeitado* (com o motivo) ou *Cancelado*;
  - **depois de aprovado, o status do pagamento** (*A pagar*, *Pago*...) e o valor aprovado, se for diferente do pedido.
- **Cancelar:** só quem pediu, e só enquanto está aguardando.

### Pedidos de acesso (admin)
- Pedidos de acesso a outro portal (feitos em Configurações). **Papel** + **Aprovar**, ou **Recusar**.

### Painel financeiro, Lançamentos, Prestação de contas (portal financeiro — API do financeiro)
- **Painel financeiro:** saldo, entradas e saídas do período, gastos por categoria, vencimentos e gráfico por mês.
- **Lançamentos:**
  - **Novo lançamento**, filtros e busca;
  - clicar abre o painel lateral: editar, anexar ou remover comprovante, **Excluir** (com "desfazer");
  - os pedidos aprovados aparecem aqui como saída **A pagar**, com a observação "Pedido de verba #N".
- **Prestação de contas:** totais por rubrica e tipo no período.

### Aprovações de verba (novo — tesouraria, diretoria, admin)
- Abas **Pendentes / Aprovados / Rejeitados / Todos**, com a contagem de cada uma.
- Para cada pedido pendente, escolha **conta** (do projeto), **forma de pagamento** e **valor** (vem preenchido com o pedido), e então:
  - **Aprovar:** cria na hora o lançamento de saída **A pagar** no financeiro, com quem aprovou registrado.
    - Acima do orçamento da categoria, o sistema mostra **"Acima do orçamento"**, e **Aprovar mesmo assim** confirma.
    - Projeto desativado depois do pedido não pode mais ser aprovado, só rejeitado.
  - **Rejeitar:** pede o **motivo** (obrigatório), que quem pediu vê.
- **Criar contas do projeto:** aparece quando o projeto ainda não tem conta financeira, para quem lança.
- **Ninguém decide o próprio pedido:** no pedido feito por você aparece "outra pessoa do financeiro decide".

### Fichas
- **Preencher \<formulário\>**: cadastro de educandos, ingresso de educadores e funcionários, autônomo, voluntários etc. Ficha salva não é alterada.
- **Preencher Ficha de Evolução:** só psicologia.

### Atendimentos
- **Novo atendimento** (psicologia).
- A lista mostra **só data, criança, tipo e situação**: o conteúdo é só de quem atende (RN08), nem o admin vê.

### Configurações (avatar → Meu perfil)
- **Meu perfil**.
- **Trocar senha**.
- **Aparência**.
- **Pedir acesso a outro portal**, com justificativa: vira um pedido em "Pedidos de acesso".

## Onde os dois módulos se ligam

1. **Mesmo login e mesmos papéis:** o token emitido por pessoas vale no financeiro; desativar alguém em pessoas tira o acesso dos dois.
2. **Projeto e ciclo são de pessoas:** todo lançamento, orçamento e pedido de verba aponta para eles.
3. **Equipe do projeto (pessoas) → escopo no financeiro:**
   - a coordenação só opera os projetos em que é coordenadora;
   - quem está na equipe pode pedir verba para aquele projeto.
4. **Pedido de verba:** quem trabalha no projeto pede pelo administrativo, e o financeiro aprova (vira lançamento) ou rejeita. Quem pediu acompanha o pagamento.
5. **Projeto novo → contas no financeiro**, automaticamente.
6. **Página do projeto → financeiro do projeto** (saldo e pedidos).
7. **Projeto desativado em pessoas → não recebe pedido novo nem aprovação.**
