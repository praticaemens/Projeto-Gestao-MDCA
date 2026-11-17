import { DataTable, ErrorBanner, PageHeader, type Coluna } from "@/components/ui";
import { usePrestacaoDeContas } from "@/api/financeiro";
import { ErroDaApi } from "@/types/api";
import type { LinhaDaPrestacao } from "@/types/financeiro";
import { emReais } from "./formatar";

/**
 * Prestação de contas por rubrica, servida por `GET /prestacao-contas`.
 *
 * A agregação é do backend. Na revisão do PR #13 esta tela somava no
 * navegador a partir de uma lista fixa de categorias e ignorava as do banco,
 * o que fazia a prestação divergir dos lançamentos. Aqui ela pergunta.
 */
export default function PrestacaoContasPage() {
  const { data, isPending, error, refetch } = usePrestacaoDeContas();

  const colunas: Coluna<LinhaDaPrestacao>[] = [
    { key: "rubrica", label: "Rubrica" },
    { key: "tipo", label: "Tipo" },
    { key: "registros", label: "Registros", align: "right", mono: true },
    {
      key: "total",
      label: "Total",
      align: "right",
      mono: true,
      render: (l) => emReais(l.total),
      sortValue: (l) => l.total,
    },
  ];

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Prestação de contas" />
        <ErrorBanner
          message={
            semPermissao
              ? "Sua conta não tem acesso à prestação de contas."
              : "Não foi possível carregar a prestação de contas."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="Prestação de contas"
        subtitle={
          data
            ? `Entradas ${emReais(data.totalEntradas)} · Saídas ${emReais(data.totalSaidas)} · Resultado ${emReais(data.resultado)}`
            : undefined
        }
      />
      <DataTable
        urlNs="prest"
        columns={colunas}
        rows={data?.itens ?? []}
        getId={(l) => `${l.tipo}-${l.rubrica}`}
        loading={isPending}
        searchPlaceholder="Buscar por rubrica"
        emptyPrimeiro="Nenhum lançamento concluído para prestar contas ainda."
      />
    </div>
  );
}
