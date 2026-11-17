import { useState, type FormEvent } from "react";
import { Button, Card, EmptyState, ErrorBanner, Field, Select, papelNaTela } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useCriarSolicitacao, useSolicitacoes } from "@/api/solicitacoes";
import { StatusDoPedido } from "@/pages/solicitacoes/StatusDoPedido";
import { ErroDaApi } from "@/types/api";
import { PORTAIS_SOLICITAVEIS, PORTAL_NA_TELA, type Portal } from "@/types/solicitacao";

/** Pedir acesso a outro portal e acompanhar os próprios pedidos. */
export function PedirAcessoCard({ meuId }: { meuId: number }) {
  const { data, isPending, error, refetch } = useSolicitacoes();
  const criar = useCriarSolicitacao();
  const avisar = useAviso();
  const [portal, setPortal] = useState<Portal>(PORTAIS_SOLICITAVEIS[0]);
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  // O backend já filtra por quem pode ver; o admin recebe todos, aqui só interessam os meus.
  const meus = (data ?? []).filter((p) => p.usuarioId === meuId);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    criar.mutate(
      { acesso: portal, ...(justificativa.trim() ? { justificativa: justificativa.trim() } : {}) },
      {
        onSuccess: () => {
          setJustificativa("");
          avisar("Pedido enviado. A administração vai analisar.");
        },
        onError: (err) =>
          setErro(err instanceof ErroDaApi ? err.message : "Não foi possível enviar o pedido. Tente de novo."),
      },
    );
  }

  return (
    <Card pad>
      <h2 className="ds-t3">Pedir acesso a outro portal</h2>
      <form className="config-form" onSubmit={enviar}>
        <Field label="Portal">
          {(c) => (
            <Select value={portal} onChange={(e) => setPortal(e.target.value as Portal)} {...c}>
              {PORTAIS_SOLICITAVEIS.map((p) => (
                <option key={p} value={p}>
                  {PORTAL_NA_TELA[p]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Justificativa" optional>
          {(c) => (
            <textarea
              className="ds-textarea"
              rows={3}
              maxLength={500}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              {...c}
            />
          )}
        </Field>
        {erro && (
          <p role="alert" className="ds-text-danger">
            {erro}
          </p>
        )}
        <div>
          <Button type="submit" disabled={criar.isPending}>
            Pedir acesso
          </Button>
        </div>
      </form>

      <h3 className="ds-t3 config-subtitulo">Meus pedidos</h3>
      {error ? (
        <ErrorBanner message="Não foi possível carregar seus pedidos." onRetry={() => void refetch()} />
      ) : isPending ? (
        <p className="ds-text-secondary">Carregando…</p>
      ) : meus.length === 0 ? (
        <EmptyState title="Você ainda não fez nenhum pedido." />
      ) : (
        <ul className="config-pedidos">
          {meus.map((p) => (
            <li key={p.id} className="config-pedidos__item">
              <span>{PORTAL_NA_TELA[p.acesso as Portal] ?? p.acesso}</span>
              <StatusDoPedido status={p.status} />
              {p.papelConcedido && <span className="ds-caption">Papel: {papelNaTela(p.papelConcedido).label}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
