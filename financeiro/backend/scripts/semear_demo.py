"""Dados financeiros FICTICIOS para desenvolvimento e staging.

Uso, de dentro de financeiro/backend:

    python -m scripts.semear_demo --usuario-id 1

Para cada projeto ativo de `pessoas.projeto` cria as contas padrao (conta
corrente, poupanca, caixa), mais duas contas do financeiro geral, e gera
lancamentos parecidos com os de demonstracao da tela (`src/demo/financeiro.js`):
doacoes e despesas mensais dos dois ultimos anos e do atual, e tres contas a
vencer nos proximos dias.

`--usuario-id` e quem aparece como autor (precisa existir em
`pessoas.usuario`). Recusa rodar em `production` e em banco que ja tenha
lancamento, para nunca misturar dado ficticio com dado real.
"""

import argparse
import sys
from datetime import date, timedelta
from decimal import Decimal


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--usuario-id", type=int, required=True)
    args = parser.parse_args()

    from sqlalchemy import func, select

    from app.core.config import get_settings
    from app.core.db import SessionLocal
    from app.models.dominio import CONTAS_PADRAO, StatusLancamento, TipoLancamento
    from app.models.financeiro import Categoria, ContaFinanceira, Lancamento
    from app.models.pessoas import projeto, usuario

    if get_settings().is_production:
        print("Recusado: ENVIRONMENT=production. Seed e so para local e staging.")
        return 2

    with SessionLocal() as db:
        if db.scalar(select(func.count()).select_from(Lancamento)):
            print("Recusado: ja existem lancamentos neste banco.")
            return 2
        if db.scalar(select(usuario.c.id).where(usuario.c.id == args.usuario_id)) is None:
            print("Usuario nao encontrado em pessoas.usuario.")
            return 2
        projetos = db.execute(
            select(projeto.c.id, projeto.c.nome).where(projeto.c.ativo).order_by(projeto.c.id)
        ).all()
        if not projetos:
            print("Nenhum projeto ativo em pessoas.projeto — semeie o modulo pessoas antes.")
            return 2

        categorias = {c.nome: c for c in db.scalars(select(Categoria))}
        despesas = ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"]
        descricoes = [
            "Materiais para oficinas", "Transporte de participantes", "Atividades do projeto",
            "Manutenção do espaço", "Serviços de apoio",
        ]
        autor = {"criado_por": args.usuario_id, "atualizado_por": args.usuario_id}

        def conta(projeto_id, nome):
            c = ContaFinanceira(projeto_id=projeto_id, nome=nome)
            db.add(c)
            db.flush()
            return c

        def lancar(c, *, valor, categoria, data, status, descricao, vencimento=None):
            tipo = TipoLancamento.ENTRADA if valor > 0 else TipoLancamento.SAIDA
            db.add(
                Lancamento(
                    tipo=tipo, valor=Decimal(abs(valor)), data=data, vencimento=vencimento,
                    descricao=descricao, categoria_id=categorias[categoria].id, status=status,
                    projeto_id=c.projeto_id, conta_financeira_id=c.id,
                    fonte_recurso="Doações" if valor > 0 else "Recursos próprios",
                    forma_pagamento="PIX" if valor > 0 else "Transferência",
                    contato="", observacoes="", **autor,
                )
            )

        hoje = date.today()
        total = 0
        for indice, (projeto_id, nome) in enumerate(projetos[:10]):
            corrente = [conta(projeto_id, f"{t} — {nome}"[:120]) for t in CONTAS_PADRAO][0]
            for ano in (hoje.year - 2, hoje.year - 1, hoje.year):
                for mes in range(1, 13 if ano < hoje.year else hoje.month + 1):
                    n = (ano - hoje.year + 2) * 12 + mes
                    dia_entrada, dia_saida = 3 + indice % 5, 10 + indice % 7
                    if date(ano, mes, dia_entrada) <= hoje:
                        lancar(
                            corrente, valor=2000 + 150 * indice + 90 * n, categoria="Doação PJ" if indice % 2 else "Doação PF",
                            data=date(ano, mes, dia_entrada), status=StatusLancamento.RECEBIDO,
                            descricao="Doação mensal",
                        )
                        total += 1
                    if date(ano, mes, dia_saida) <= hoje:
                        k = (n + indice) % 5
                        lancar(
                            corrente, valor=-(900 + 80 * indice + 45 * n), categoria=despesas[k],
                            data=date(ano, mes, dia_saida), status=StatusLancamento.PAGO, descricao=descricoes[k],
                        )
                        total += 1
            lancar(
                corrente, valor=-(400 + 50 * indice), categoria="Material didático", data=hoje,
                status=StatusLancamento.A_PAGAR, vencimento=hoje + timedelta(days=2 + indice),
                descricao="Material para oficinas",
            )
            total += 1

        geral = conta(None, "Conta corrente — Financeiro geral")
        conta(None, "Caixa — Financeiro geral")
        lancar(
            geral, valor=2800, categoria="Doação PF", data=hoje, status=StatusLancamento.A_RECEBER,
            vencimento=hoje + timedelta(days=5), descricao="Doação — campanha do mês",
        )
        db.commit()
        print(f"OK: {len(projetos[:10])} projetos, {total + 1} lancamentos ficticios.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
