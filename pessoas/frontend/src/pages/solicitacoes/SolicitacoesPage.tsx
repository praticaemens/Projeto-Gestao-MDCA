import { useState } from "react";
import { Button, Card, EmptyState, ErrorBanner, PageHeader, RestrictedState, Select, papelNaTela } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useAprovarSolicitacao, useRecusarSolicitacao, useSolicitacoes } from "@/api/solicitacoes";
import { ErroDaApi } from "@/types/api";
import {
  PAPEIS_POR_PORTAL,
  PAPEL_PADRAO_DO_PORTAL,
  PORTAL_NA_TELA,
  type Portal,
  type Solicitacao,
} from "@/types/solicitacao";
import { StatusDoPedido } from "./StatusDoPedido";

function Pendente({ pedido }: { pedido: Solicitacao }) {
  const aprovar = useAprovarSolicitacao();
  const recusar = useRecusarSolicitacao();
  const avisar = useAviso();
  const portal = pedido.acesso as Portal;
  const papeis = PAPEIS_POR_PORTAL[portal] ?? [];
  const [papel, setPapel] = useState("");
  const ocupado = aprovar.isPending || recusar.isPending;

  const falhou = (e: unknown) =>
    avisar(e instanceof ErroDaApi ? e.message : "Não foi possível salvar. Tente de novo.", "erro");

  return (
    <li className="solicitacao">
      <div className="solicitacao__dados">
        <strong>{pedido.nome}</strong> <span className="ds-caption mono">{pedido.email}</span>
        <div>Pede acesso ao portal {PORTAL_NA_TELA[portal] ?? pedido.acesso}</div>
        {pedido.justificativa && <p className="ds-text-secondary">{pedido.justificativa}</p>}
      </div>
      <div className="solicitacao__acoes">
        {papeis.length > 0 && (
          <Select aria-label={`Papel para ${pedido.nome}`} value={papel} onChange={(e) => setPapel(e.target.value)}>
            <option value="">Padrão do portal ({papelNaTela(PAPEL_PADRAO_DO_PORTAL[portal]).label})</option>
            {papeis.map((p) => (
              <option key={p} value={p}>
                {papelNaTela(p).label}
              </option>
            ))}
          </Select>
        )}
        <Button
          small
          disabled={ocupado}
          onClick={() =>
            aprovar.mutate(
              { id: pedido.id, papel: papel || undefined },
              { onSuccess: () => avisar(`Pedido de ${pedido.nome} aprovado.`), onError: falhou },
            )
          }
        >
          Aprovar
        </Button>
        <Button
          small
          variant="secundario"
          disabled={ocupado}
          onClick={() =>
            recusar.mutate(pedido.id, {
              onSuccess: () => avisar(`Pedido de ${pedido.nome} recusado.`),
              onError: falhou,
            })
          }
        >
          Recusar
        </Button>
      </div>
    </li>
  );
}

/** Pedidos de acesso a outro portal (spec 016). Só a administração decide. */
export default function SolicitacoesPage() {
  const { data, isPending, error, refetch } = useSolicitacoes();

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Pedidos de acesso" />
        {semPermissao ? (
          <RestrictedState texto="Só a administração vê os pedidos de acesso." />
        ) : (
          <ErrorBanner message="Não foi possível carregar os pedidos." onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const pedidos = data ?? [];
  const pendentes = pedidos.filter((p) => p.status === "Pendente");
  const decididos = pedidos.filter((p) => p.status !== "Pendente");

  return (
    <div className="ds-page">
      <PageHeader title="Pedidos de acesso" subtitle={data ? `${pendentes.length} pendentes` : "Carregando…"} />
      {isPending ? (
        <p className="ds-text-secondary">Carregando…</p>
      ) : pedidos.length === 0 ? (
        <EmptyState title="Nenhum pedido de acesso até agora." />
      ) : (
        <>
          <Card pad>
            <h2 className="ds-t3">Pendentes</h2>
            {pendentes.length === 0 ? (
              <p className="ds-text-secondary">Nada esperando decisão.</p>
            ) : (
              <ul className="solicitacoes">
                {pendentes.map((p) => (
                  <Pendente key={p.id} pedido={p} />
                ))}
              </ul>
            )}
          </Card>
          <Card pad>
            <h2 className="ds-t3">Decididos</h2>
            {decididos.length === 0 ? (
              <p className="ds-text-secondary">Nenhum pedido decidido ainda.</p>
            ) : (
              <ul className="solicitacoes">
                {decididos.map((p) => (
                  <li key={p.id} className="solicitacao">
                    <div className="solicitacao__dados">
                      <strong>{p.nome}</strong>{" "}
                      <span className="ds-caption">
                        {PORTAL_NA_TELA[p.acesso as Portal] ?? p.acesso}
                        {p.papelConcedido ? ` · ${papelNaTela(p.papelConcedido).label}` : ""}
                      </span>
                    </div>
                    <StatusDoPedido status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
