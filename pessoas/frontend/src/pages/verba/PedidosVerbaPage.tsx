import { useState, type FormEvent } from "react";
import { Button, Card, EmptyState, ErrorBanner, Field, Input, PageHeader, RestrictedState, Select } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useSessao } from "@/auth/useSessao";
import { useEuNoFinanceiro } from "@/api/financeiro";
import {
  useCancelarPedidoVerba,
  useCategoriasDoPedido,
  useCriarPedidoVerba,
  usePedidosVerba,
} from "@/api/pedidosVerba";
import { useProjetos } from "@/api/projetos";
import { ErroDaApi } from "@/types/api";
import { ResumoDoPedido, StatusDaVerba } from "./comum";

function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ErroDaApi)) return "Não foi possível enviar. Tente de novo.";
  const campos = (e.detalhes as { erro?: string }[]).map((d) => d.erro).filter(Boolean);
  return campos.length ? campos.join(" ") : e.message;
}

/** Formulário do pedido. Projetos: só os de que a pessoa é membro (o backend confere de novo). */
function NovoPedido() {
  const { temPapel } = useSessao();
  const eu = useEuNoFinanceiro();
  const projetos = useProjetos({ tamanho: 100 });
  const categorias = useCategoriasDoPedido();
  const criar = useCriarPedidoVerba();
  const avisar = useAviso();

  const [projetoId, setProjetoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [necessarioAte, setNecessarioAte] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const membro = new Set(eu.data?.projetosMembroIds ?? []);
  const opcoes = (projetos.data?.itens ?? []).filter((p) => p.ativo && (temPapel("admin") || membro.has(p.id)));

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    const numero = Number(valor.replace(",", "."));
    if (!projetoId || !categoriaId || !descricao.trim() || !(numero > 0)) {
      setErro("Preencha projeto, categoria, descrição e um valor maior que zero.");
      return;
    }
    criar.mutate(
      {
        projetoId: Number(projetoId),
        categoriaId: Number(categoriaId),
        descricao,
        valor: numero,
        justificativa,
        fornecedor,
        necessarioAte: necessarioAte || undefined,
      },
      {
        onSuccess: () => {
          avisar("Pedido enviado ao financeiro.");
          setDescricao("");
          setValor("");
          setNecessarioAte("");
          setFornecedor("");
          setJustificativa("");
        },
        onError: (e) => setErro(mensagemDeErro(e)),
      },
    );
  }

  return (
    <Card pad>
      <h2 className="ds-t3">Novo pedido</h2>
      {eu.isSuccess && opcoes.length === 0 && !projetos.isPending ? (
        <p className="ds-text-secondary">
          Você ainda não faz parte da equipe de nenhum projeto. Peça à coordenação para incluir você.
        </p>
      ) : (
        <form className="config-form verba-form" onSubmit={enviar}>
          <Field label="Projeto">
            {(c) => (
              <Select value={projetoId} onChange={(e) => setProjetoId(e.target.value)} {...c}>
                <option value="">Escolha…</option>
                {opcoes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Categoria do gasto">
            {(c) => (
              <Select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} {...c}>
                <option value="">Escolha…</option>
                {(categorias.data ?? []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nome}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="O que precisa">
            {(c) => <Input maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} {...c} />}
          </Field>
          <Field label="Valor (R$)">
            {(c) => (
              <Input inputMode="decimal" mono value={valor} onChange={(e) => setValor(e.target.value)} {...c} />
            )}
          </Field>
          <Field label="Precisa até" optional>
            {(c) => <Input type="date" value={necessarioAte} onChange={(e) => setNecessarioAte(e.target.value)} {...c} />}
          </Field>
          <Field label="Fornecedor" optional>
            {(c) => <Input maxLength={200} value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} {...c} />}
          </Field>
          <Field label="Justificativa" optional>
            {(c) => (
              <textarea
                className="ds-textarea"
                rows={3}
                maxLength={2000}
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
              Enviar ao financeiro
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

/**
 * Pedidos de verba (financeiro/docs/PEDIDOS_DE_VERBA.md): quem trabalha no
 * projeto pede; o financeiro aprova ou rejeita. A tela mostra os pedidos dos
 * projetos da pessoa, e o pagamento acompanha o lançamento gerado.
 */
export default function PedidosVerbaPage() {
  const { usuario } = useSessao();
  const { data, isPending, error, refetch } = usePedidosVerba();
  const cancelar = useCancelarPedidoVerba();
  const avisar = useAviso();

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Pedidos de verba" />
        {semPermissao ? (
          <RestrictedState texto="Seu perfil não faz pedidos de verba." />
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
        title="Pedidos de verba"
        subtitle={data ? `${data.porStatus.pendente} aguardando o financeiro` : "Carregando…"}
      />
      <NovoPedido />
      <Card pad>
        <h2 className="ds-t3">Pedidos dos seus projetos</h2>
        {isPending ? (
          <p className="ds-text-secondary">Carregando…</p>
        ) : pedidos.length === 0 ? (
          <EmptyState title="Nenhum pedido de verba até agora." />
        ) : (
          <ul className="solicitacoes">
            {pedidos.map((p) => (
              <li key={p.id} className="solicitacao">
                <ResumoDoPedido pedido={p} />
                <div className="solicitacao__acoes">
                  <StatusDaVerba pedido={p} />
                  {p.status === "pendente" && p.solicitanteId === usuario?.id && (
                    <Button
                      small
                      variant="secundario"
                      disabled={cancelar.isPending}
                      onClick={() =>
                        cancelar.mutate(p.id, {
                          onSuccess: () => avisar("Pedido cancelado."),
                          onError: (e) => avisar(mensagemDeErro(e), "erro"),
                        })
                      }
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
