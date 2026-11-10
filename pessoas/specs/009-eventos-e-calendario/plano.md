# 009 — Plano técnico: eventos e calendário

> **⏳ = depende de pergunta em aberto.** Depende de 002 (projeto) e, para aniversários, de 004.

## 1. Dados

```sql
evento (id, titulo VARCHAR(200) NOT NULL, descricao TEXT, data DATE NOT NULL,
        hora_inicio TIME, hora_fim TIME, cancelado BOOLEAN DEFAULT FALSE,
        motivo_cancelamento TEXT, criado_por, criado_em, atualizado_em,
        CHECK (hora_fim IS NULL OR hora_inicio IS NOT NULL AND hora_fim > hora_inicio),
        CHECK (NOT cancelado OR motivo_cancelamento IS NOT NULL))
evento_projeto (evento_id, projeto_id, PRIMARY KEY (evento_id, projeto_id))
preferencia_calendario (usuario_id, camada VARCHAR, visivel BOOLEAN, PRIMARY KEY (usuario_id, camada))
```

Sem `DELETE` em `evento` ⏳ (pergunta 4). Categoria de evento ⏳ (pergunta 1): fora até responder.

## 2. Aniversários são derivados

`GET /calendario?de=&ate=&camadas=` monta no servidor: eventos visíveis ao usuário + aniversários (de `crianca.data_nascimento` só se o usuário pode ver a criança; de pessoal só se não ocultou). Resposta de aniversário de criança traz **dia/mês e primeiro nome ⏳** (pergunta 2), sem idade e **sem `crianca_id`**: a resposta não traz identificador que permita cruzar com outros endpoints. Consequência assumida: o aniversário **não abre o perfil** ao clicar. Se a MDCA quiser o atalho, é decisão a registrar na spec (retornar o id só a quem já tem acesso ao perfil). Camada padrão desligada.

## 3. Eventos futuros

`GET /eventos/proximos?limite=` ordenado por data, filtrado por visibilidade. Substitui o calendário do Painel por uma lista.

## 4. API

`GET/POST /eventos`, `GET/PATCH /eventos/{id}`, `POST /eventos/{id}/cancelar`, `GET /projetos/{id}/eventos`, `GET /calendario`, `GET/PUT /usuarios/eu/preferencias-calendario` ⏳ (pergunta 6).

## 5. Frontend

`pages/eventos/EventoPage.tsx` (uma tela por evento, rota `/eventos/:id`), `pages/calendario/CalendarioPage.tsx` com painel de camadas, aba Calendário no projeto, "Eventos futuros" no `PainelPage`. Portar um por PR: `CalendarioScreen`, `NovoEventoModal`, `ItemChecklist`. Cores de camada só por tokens.

## 6. Seed

Eventos fictícios sem projeto, com um e com dois projetos; um cancelado.
