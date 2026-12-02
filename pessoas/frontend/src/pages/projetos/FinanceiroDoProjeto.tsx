import { Link } from "react-router-dom";
import { IndicatorCard } from "@/components/ui";
import { useSessao } from "@/auth/useSessao";
import { useProjetoFinanceiro } from "@/api/financeiro";
import { usePedidosVerba } from "@/api/pedidosVerba";
import { emReais } from "@/pages/financeiro/formatar";

/**
 * O financeiro do projeto, dentro da página do projeto: saldo e movimento
 * (API do financeiro) e os pedidos de verba dele. É a ligação administrativo
 * → financeiro do lado de cá.
 *
 * Cada bloco só aparece se o backend do financeiro deixar: saldo para quem
 * pode ver o projeto lá (tesouraria, diretoria, admin, coordenação
 * vinculada), pedidos para a equipe do projeto e para quem aprova. Um 403
 * esconde o bloco — não é erro para mostrar.
 */
export function FinanceiroDoProjeto({ projetoId }: { projetoId: number }) {
  const { temPapel } = useSessao();
  const podeVerSaldo = temPapel("admin", "coordenacao", "tesouraria", "diretoria");
  const aprova = temPapel("admin", "tesouraria", "diretoria");
  const saldo = useProjetoFinanceiro(projetoId, podeVerSaldo);
  const pedidos = usePedidosVerba({ projeto: projetoId, tamanho: 1 });

  if (!saldo.isSuccess && !pedidos.isSuccess) return null;
  const porStatus = pedidos.data?.porStatus;

  return (
    <section className="ds-secao" aria-label="Financeiro do projeto">
      <div className="ds-secao__cabecalho">
        <h2 className="ds-t3">Financeiro do projeto</h2>
        <Link className="ds-link-btn" to={aprova ? "/financeiro/aprovacoes" : "/verba"}>
          {aprova ? "Ver aprovações de verba" : "Pedir verba"}
        </Link>
      </div>
      <div className="ds-indicator-row">
        {saldo.isSuccess && (
          <>
            <IndicatorCard label="Saldo realizado" value={emReais(saldo.data.saldoRealizado ?? 0)} />
            <IndicatorCard label="Entradas" value={emReais(saldo.data.entradas ?? 0)} />
            <IndicatorCard label="Saídas" value={emReais(Math.abs(saldo.data.saidas ?? 0))} />
          </>
        )}
        {porStatus && (
          <>
            <IndicatorCard label="Pedidos de verba aguardando" value={porStatus.pendente} />
            <IndicatorCard label="Pedidos aprovados" value={porStatus.aprovado} />
          </>
        )}
      </div>
    </section>
  );
}
