import { useState } from "react";
import {
  Button,
  DataTable,
  ErrorBanner,
  PageHeader,
  Select,
  Tag,
  type Coluna,
} from "@/components/ui";
import {
  useContasFinanceiras,
  useEuNoFinanceiro,
  useLancamentos,
  useOpcoesFinanceiras,
  useProjetosFinanceiros,
} from "@/api/financeiro";
import { ErroDaApi } from "@/types/api";
import type { Lancamento } from "@/types/financeiro";
import { emDataBR, emReais } from "./formatar";
import { STATUS_DE_LANCAMENTO } from "./status";
import { NovoLancamentoModal } from "./NovoLancamentoModal";
import { PainelDeLancamento } from "./PainelDeLancamento";

/**
 * Lançamentos do portal financeiro.
 *
 * Os dados vêm do backend do outro time e são REAIS — não há nada simulado
 * nesta tela. Se a lista vier vazia, é porque o banco do financeiro está
 * vazio, e a tela diz isso em vez de inventar linhas.
 *
 * Escrever (novo lançamento, edição, comprovante, exclusão) depende de
 * `permissoes.lancar`, que o backend DELES informa em `/auth/eu`. O frontend
 * usa isso só para não oferecer botão que daria 403 — quem autoriza é o
 * servidor, a cada chamada.
 */
export default function LancamentosPage() {
  const [projetoId, setProjetoId] = useState<number | undefined>(undefined);
  const [criando, setCriando] = useState(false);
  const [aberto, setAberto] = useState<Lancamento | null>(null);

  const { data, isPending, error, refetch } = useLancamentos({ projetoId });
  const { data: projetos } = useProjetosFinanceiros();
  const { data: contas } = useContasFinanceiras();
  const { data: opcoes } = useOpcoesFinanceiras();
  const { data: eu } = useEuNoFinanceiro();

  const podeLancar = eu?.permissoes.lancar ?? false;
  const nomeDoProjeto = (id: number | null) => projetos?.find((p) => p.id === id)?.nome ?? "—";

  const colunas: Coluna<Lancamento>[] = [
    {
      key: "dataISO",
      label: "Data",
      render: (l) => emDataBR(l.dataISO),
      sortValue: (l) => l.dataISO,
      searchValue: (l) => emDataBR(l.dataISO),
    },
    { key: "descricao", label: "Descrição" },
    {
      key: "projetoId",
      label: "Projeto",
      render: (l) => nomeDoProjeto(l.projetoId),
      searchValue: (l) => nomeDoProjeto(l.projetoId),
    },
    { key: "rubrica", label: "Categoria" },
    {
      key: "status",
      label: "Situação",
      render: (l) => <Tag {...STATUS_DE_LANCAMENTO[l.status]} />,
      searchValue: (l) => STATUS_DE_LANCAMENTO[l.status].label,
    },
    {
      key: "valor",
      label: "Valor",
      align: "right",
      mono: true,
      // Saída aparece negativa: o sinal é informação, não enfeite.
      render: (l) => (l.tipo === "saida" ? `− ${emReais(l.valor)}` : emReais(l.valor)),
      sortValue: (l) => (l.tipo === "saida" ? -l.valor : l.valor),
    },
  ];

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Lançamentos" />
        <ErrorBanner
          message={
            semPermissao
              ? "Sua conta não tem acesso ao portal financeiro."
              : "Não foi possível carregar os lançamentos."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const totais = data?.totais;

  return (
    <div className="ds-page">
      <PageHeader
        title="Lançamentos"
        subtitle={
          totais
            ? `Entradas ${emReais(totais.entradas)} · Saídas ${emReais(totais.saidas)} · Saldo ${emReais(totais.saldo)}`
            : undefined
        }
      >
        {podeLancar && (
          <Button variant="primario" icon="plus" onClick={() => setCriando(true)}>
            Novo lançamento
          </Button>
        )}
      </PageHeader>

      <DataTable
        urlNs="lanc"
        columns={colunas}
        rows={data?.itens ?? []}
        getId={(l) => l.id}
        onRowClick={(l) => setAberto(l)}
        loading={isPending}
        searchPlaceholder="Buscar por descrição, categoria ou projeto"
        filtro={{
          label: "Projeto",
          opcoes: (projetos ?? []).map((p) => p.nome),
          valor: (l) => nomeDoProjeto(l.projetoId),
        }}
        emptyPrimeiro="Nenhum lançamento registrado ainda."
        emptyActionLabel={podeLancar ? "Novo lançamento" : undefined}
        onEmptyAction={podeLancar ? () => setCriando(true) : undefined}
        footerLabel="lançamento(s)"
        toolbarExtra={
          projetos && projetos.length > 0 ? (
            <Select
              aria-label="Filtrar por projeto"
              value={projetoId ?? ""}
              onChange={(e) => setProjetoId(e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">Todos os projetos</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          ) : undefined
        }
      />

      {criando && (
        <NovoLancamentoModal
          projetos={projetos ?? []}
          contas={contas ?? []}
          opcoes={opcoes}
          onFechar={() => setCriando(false)}
        />
      )}

      {aberto && (
        <PainelDeLancamento
          /* key: trocar de linha com o painel aberto tem de remontar o
             formulário, senão os campos ficam com os valores da linha anterior. */
          key={aberto.id}
          lancamento={aberto}
          projetos={projetos ?? []}
          contas={contas ?? []}
          opcoes={opcoes}
          podeEditar={podeLancar}
          onFechar={() => setAberto(null)}
        />
      )}
    </div>
  );
}
