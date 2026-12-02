# Tutorial de teste

Como testar a aplicação depois de instalada. Siga primeiro o
[Tutorial de instalação](INSTALACAO.md).

Dá para testar de duas formas:

- **No ambiente publicado**, sem instalar nada: https://projeto-gestao-mdca.pages.dev
- **Na instalação local**, em http://localhost:5173

A diferença está só na senha, explicada abaixo.

---

## Contas de teste

Todas as contas são de demonstração e usam dados fictícios. Todo nome de
criança traz "Fictício" no sobrenome, de propósito.

| E-mail | Perfil | O que esse perfil mostra |
|---|---|---|
| `carlos.admin@seed.mdca.example` | Administração | O sistema inteiro: todos os projetos e crianças, e a administração de acessos |
| `ana.coordenacao@seed.mdca.example` | Coordenação | Gestão do dia a dia, sem administrar o sistema |
| `rafael.educacao@seed.mdca.example` | Educador | Menu reduzido e **apenas os projetos de que ele é membro** |
| `marina.psicologia@seed.mdca.example` | Psicologia | Atendimentos e anamnese — telas que **nem a administração enxerga** |
| `beatriz.educacao@seed.mdca.example` | Educador **desativado** | Não entra: serve para testar acesso revogado |

**A senha depende de onde você está testando:**

- **No ambiente publicado:** a senha foi enviada junto com a entrega.
- **Na instalação local:** é a senha que o comando de seed exibiu ao final do
  passo 3 da instalação. Ela é sorteada a cada execução e não fica gravada em
  lugar nenhum. Se você a perdeu, rode o seed de novo e anote.

---

## Teste 1 — Entrar no sistema

1. Abra a aplicação.
2. Entre com `carlos.admin@seed.mdca.example` e a senha.
3. **Esperado:** a saudação "Olá, Carlos" e o menu lateral com os portais
   **Administrativo** e **Financeiro**.
4. Aperte **F5**. **Esperado:** continuar logado, sem pedir a senha de novo.

**Teste também o caminho de erro:** saia, e tente entrar com a senha errada.
**Esperado:** a mensagem "E-mail ou senha incorretos", sem dizer qual dos dois
está errado.

---

## Teste 2 — Módulo de Administração

Com a conta de administração:

1. **Projetos** → a lista traz 24 projetos. Repare na paginação.
2. Abra um projeto. **Esperado:** as abas de lançamentos, pessoas, crianças e
   eventos.
3. **Crianças** → a lista traz 42 crianças. Busque por um nome.
4. Abra uma criança. **Esperado:** os dados dela, a família e as matrículas.
5. **Fila de espera** → 16 candidatos, com as quatro situações de aprovação
   externa.

**Teste uma criação:** em **Projetos**, clique em **Novo projeto**, preencha
nome, eixo e coordenação, e salve. **Esperado:** o projeto aparece na lista.

---

## Teste 3 — Módulo Financeiro

Ainda com a conta de administração, troque para o portal **Financeiro**:

1. **Painel** → gráficos de entradas e saídas.
2. **Lançamentos** → a lista de movimentações, com filtros.
3. Clique em **Novo lançamento**, preencha e salve. **Esperado:** aparece no
   topo da lista.
4. **Prestação de contas** → o relatório do período.
5. **Inventário**, **Patrimônio**, **Doações**, **Orçamento** e
   **Transparência** → telas do módulo financeiro.

---

## Teste 4 — Integração entre os dois módulos

Este é o ponto em que os dois módulos se encontram.

1. No portal **Administrativo**, crie um projeto novo (ou use um existente) e
   anote o nome.
2. Troque para o portal **Financeiro** e abra **Projetos**.
3. **Esperado:** o mesmo projeto aparece aqui, com o mesmo nome. Os dois
   módulos leem a mesma tabela — não há cópia nem sincronização.
4. Crie um lançamento vinculado a esse projeto.
5. Volte ao portal **Administrativo**, abra o projeto e veja a aba de
   lançamentos. **Esperado:** o lançamento está lá.

---

## Teste 5 — Controle de acesso

É o teste mais importante do sistema, porque trata de dados de crianças.

1. **Saia** e entre com `rafael.educacao@seed.mdca.example` (educador).
   **Esperado:** o menu é menor — sem lista de pessoas, sem solicitações de
   acesso. A lista de projetos traz **apenas os projetos de que ele é
   membro**, não os 24.
2. **Saia** e entre com `marina.psicologia@seed.mdca.example` (psicologia).
   **Esperado:** aparece o portal **Psicologia**, com **Atendimentos** e
   **Anamnese**.
3. Abra **Anamnese**, escolha uma criança e clique em **Nova anamnese**.
   **Esperado:** os dados do cadastro da criança já vêm preenchidos.
4. Preencha a queixa e salve. Reabra a anamnese salva e clique em
   **Imprimir / salvar em PDF**.
5. **Saia** e entre de novo com `carlos.admin@seed.mdca.example`.
   **Esperado:** **a Anamnese não aparece no menu**, e as fichas psicossociais
   que a psicologia preencheu não são visíveis — nem para a administração.

> Essa restrição é aplicada no servidor, não escondendo botões na tela.
> Chamar a API diretamente com a conta de administração também é recusado.

**Teste o acesso revogado:** tente entrar com
`beatriz.educacao@seed.mdca.example`. **Esperado:** o acesso é negado — a
conta existe, mas está desativada. Nenhuma pessoa é excluída do sistema; o
acesso é revogado, e passa a valer no clique seguinte.

---

## Teste 6 — Testes automatizados

Na instalação local.

**Interface** (207 testes):

```
cd mdca-telas
npm test
```

**Módulo de Administração:**

```
cd pessoas/backend
.venv/bin/pytest            # Linux
.\.venv\Scripts\pytest      # Windows
```

**Módulo Financeiro:**

```
cd financeiro/backend
.venv/bin/pytest            # Linux
.\.venv\Scripts\pytest      # Windows
```

As suítes de backend precisam do PostgreSQL de pé (passo 2 da instalação).

Também é possível conferir a qualidade do código da interface:

```
cd mdca-telas
npm run lint
npm run build
```

---

## O que verificar em cada teste

| Teste | Resultado esperado |
|---|---|
| 1 — Entrar | Login funciona; F5 mantém a sessão; senha errada é recusada sem dizer qual campo errou |
| 2 — Administração | 24 projetos, 42 crianças, 16 na fila; criação de projeto funciona |
| 3 — Financeiro | Painel com gráficos; criação de lançamento funciona |
| 4 — Integração | O mesmo projeto aparece nos dois portais, sem sincronização |
| 5 — Acesso | Educador vê menos; psicologia vê a anamnese; administração **não** vê a anamnese |
| 6 — Automatizado | 207 testes de interface passam; suítes de backend passam com o banco de pé |

---

## Limitações conhecidas

- **Não há integração contínua.** Os testes existem e passam, mas dependem de
  alguém executá-los — nada roda automaticamente a cada alteração.
- **As suítes de backend exigem um PostgreSQL de pé**; sem banco, não rodam.
- **A galeria de fotos do projeto** ainda é guardada no navegador, não no
  servidor; fotos de perfil e capas já foram migradas para o banco.
