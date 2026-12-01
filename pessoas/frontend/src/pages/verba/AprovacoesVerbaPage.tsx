import { useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  RestrictedState,
  Select,
} from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useSessao } from "@/auth/useSessao";
import { useContasFinanceiras, useCriarContasPadrao, useEuNoFinanceiro, useOpcoesFinanceiras } from "@/api/financeiro";
import { useAprovarPedidoVerba, usePedidosVerba, useRejeitarPedidoVerba } from "@/api/pedidosVerba";
import { ErroDaApi } from "@/types/api";
import type { PedidoVerba, StatusPedidoVerba } from "@/types/financeiro";
import { emReais } from "@/pages/financeiro/formatar";
import { ResumoDoPedido, StatusDaVerba } from "./comum";

function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ErroDaApi)) return "Não foi possível salvar. Tente de novo.";
  const campos = (e.detalhes as { erro?: string }[]).map((d) => d.erro).filter(Boolean);
  return campos.length ? campos.join(" ") : e.message;
}

/**
 * Um pedido pendente: a tesouraria escolhe de que conta sai e como paga.
 * Aprovar cria o lançamento `A pagar` no financeiro; acima do orçamento, o
 * servidor responde 409 `orcamento_excedido` e a tela pede confirmação.
 */
function Pendente({ pedido }: { pedido: PedidoVerba }) {
  const { usuario } = useSessao();
  const contas = useContasFinanceiras();
  const opcoes = useOpcoesFinanceiras();
  const aprovar = useAprovarPedidoVerba();
  const rejeitar = useRejeitarPedidoVerba();
  const criarContas = useCriarContasPadrao();
  const eu = useEuNoFinanceiro();
  const avisar = useAviso();

  const doProjeto = (contas.data ?? []).filter((c) => c.ativa && c.projetoId === pedido.projetoId);
  const [contaId, setContaId] = useState("");
  const [forma, setForma] = useState("");
  const [valor, setValor] = useState(String(pedido.valor));
  const [rejeitando, setRejeitando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [excesso, setExcesso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ocupado = aprovar.isPending || rejeitar.isPending;
  const proprio = pedido.solicitanteId === usuario?.id;

  function enviarAprovacao(confirmarExcesso = false) {
    setErro(null);
    const numero = Number(valor.replace(",", "."));
    if (!contaId || !forma || !(numero > 0)) {
      setErro("Escolha a conta, a forma de pagamento e um valor maior que zero.");
      return;
    }
    aprovar.mutate(
      {
        id: pedido.id,
        contaFinanceiraId: Number(contaId),
        formaPagamento: forma,
        valor: numero,
        confirmarExcesso,
      },
      {
        onSuccess: () => {
          setExcesso(null);
          avisar(`Pedido aprovado: ${emReais(numero)} lançado como "A pagar".`);
        },
        onError: (e) => {
          if (e instanceof ErroDaApi && e.codigo === "orcamento_excedido") setExcesso(e.message);
          else setErro(mensagemDeErro(e));
        },
      },
    );
  }

  return (
    <li className="solicitacao verba__pendente">
      <ResumoDoPedido pedido={pedido} />
      {proprio ? (
        <p className="ds-caption">Você fez este pedido: outra pessoa do financeiro decide.</p>
      ) : (
        <div className="verba__decisao">
          <Select aria-label={`Conta para o pedido ${pedido.id}`} value={contaId} onChange={(e) => setContaId(e.target.value)}>
            <option value="">Conta…</option>
            {doProjeto.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Select>
          <Select aria-label={`Forma de pagamento do pedido ${pedido.id}`} value={forma} onChange={(e) => setForma(e.target.value)}>
            <option value="">Pagamento…</option>
            {(opcoes.data?.formasPagamento ?? []).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
          <Input
            aria-label={`Valor aprovado do pedido ${pedido.id}`}
            inputMode="decimal"
            mono
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
          <Button small disabled={ocupado} onClick={() => enviarAprovacao()}>
            Aprovar
          </Button>
          <Button small variant="secundario" disabled={ocupado} onClick={() => setRejeitando(true)}>
            Rejeitar
          </Button>
        </div>
      )}
      {doProjeto.length === 0 && contas.isSuccess && !proprio && (
        <p className="ds-caption">
          Este projeto ainda não tem conta financeira.{" "}
          {eu.data?.permissoes.lancar ? (
            <Button
              small
              variant="terciario"
              disabled={criarContas.isPending}
              onClick={() =>
                criarContas.mutate(pedido.projetoId, {
                  onSuccess: () => avisar("Contas do projeto criadas: conta corrente, poupança e caixa."),
                  onError: (e) => avisar(mensagemDeErro(e), "erro"),
                })
              }
            >
              Criar contas do projeto
            </Button>
          ) : (
            "Peça à tesouraria para criá-las."
          )}
        </p>
      )}
      {erro && (
        <p role="alert" className="ds-text-danger">
          {erro}
        </p>
      )}
      {rejeitando && (
        <Modal
          title="Rejeitar pedido"
          message={`${pedido.descricao} — ${emReais(pedido.valor)}`}
          confirmLabel="Rejeitar"
          confirmDisabled={!motivo.trim() || ocupado}
          onCancel={() => setRejeitando(false)}
          onConfirm={() =>
            rejeitar.mutate(
              { id: pedido.id, motivo },
              {
                onSuccess: () => {
                  setRejeitando(false);
                  avisar("Pedido rejeitado.");
                },
                onError: (e) => avisar(mensagemDeErro(e), "erro"),
              },
            )
          }
        >
          <Field label="Motivo">
            {(c) => (
              <textarea className="ds-textarea" rows={3} maxLength={2000} value={motivo} onChange={(e) => setMotivo(e.target.value)} {...c} />
            )}
          </Field>
        </Modal>
      )}
      {excesso && (
        <Modal
          title="Acima do orçamento"
          message={excesso}
          confirmLabel="Aprovar mesmo assim"
          variant="primario"
          confirmDisabled={ocupado}
          onCancel={() => setExcesso(null)}
          onConfirm={() => enviarAprovacao(true)}
        />
      )}
    </li>
  );
}

const ABAS: { valor: StatusPedidoVerba | undefined; label: string }[] = [
  { valor: "pendente", label: "Pendentes" },
  { valor: "aprovado", label: "Aprovados" },
  { valor: "rejeitado", label: "Rejeitados" },
  { valor: undefined, label: "Todos" },
];

/**
 * Aprovações de verba: a fila do perfil financeiro (tesouraria, diretoria,
 * admin). Quem decide de verdade é o backend do financeiro.
 */
export default function AprovacoesVerbaPage() {
  const [aba, setAba] = useState<StatusPedidoVerba | undefined>("pendente");
  const { data, isPending, error, refetch } = usePedidosVerba({ status: aba });

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Aprovações de verba" />
        {semPermissao ? (
          <RestrictedState texto="Só o perfil financeiro aprova pedidos de verba." />
        ) : (
          <ErrorBanner message="Não foi possível carregar os pedidos." onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const pedidos = data?.itens ?? [];
  return (
    <div className="ds-page">
      <PageHeader
        title="Aprovações de verba"
        subtitle={data ? `${data.porStatus.pendente} pedidos aguardando decisão` : "Carregando…"}
      />
      <div className="verba__abas" role="group" aria-label="Filtrar por situação">
        {ABAS.map((a) => (
          <Button
            key={a.label}
            small
            variant={aba === a.valor ? "primario" : "secundario"}
            aria-pressed={aba === a.valor}
            onClick={() => setAba(a.valor)}
          >
            {a.label}
            {a.valor && data ? ` (${data.porStatus[a.valor]})` : ""}
          </Button>
        ))}
      </div>
      <Card pad>
        {isPending ? (
          <p className="ds-text-secondary">Carregando…</p>
        ) : pedidos.length === 0 ? (
          <EmptyState title={aba === "pendente" ? "Nenhum pedido esperando decisão." : "Nenhum pedido aqui."} />
        ) : (
          <ul className="solicitacoes">
            {pedidos.map((p) =>
              p.status === "pendente" ? (
                <Pendente key={p.id} pedido={p} />
              ) : (
                <li key={p.id} className="solicitacao">
                  <ResumoDoPedido pedido={p} />
                  <StatusDaVerba pedido={p} />
                </li>
              ),
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
