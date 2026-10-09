import { Link, useParams } from "react-router-dom";
import {
  ATIVO_NA_TELA,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  STATUS_DE_CICLO,
  Tag,
} from "@/components/ui";
import { useCiclos, useEixos, useProjeto } from "@/api/projetos";
import { ErroDaApi } from "@/types/api";
import { TIPO_NA_TELA, type Ciclo } from "@/types/projeto";

/**
 * Detalhe do projeto: os dados dele e os ciclos (spec 002, US-05 a US-07).
 *
 * É a primeira tela que mostra relação entre duas entidades. A coluna
 * "Renovação" não é enfeite: RN04 diz que renovar cria um ciclo novo no
 * MESMO projeto, e a continuidade é a referência `renovacaoDeCicloId` —
 * nunca o ano. Por isso a tela lê a referência, e não deduz pelo ano.
 *
 * Sem botão de criar ciclo nem de excluir: criar depende de tela própria
 * (ainda não feita), e projeto/ciclo nunca são excluídos (RN01/RN03).
 */
export default function ProjetoDetalhePage() {
  const { id } = useParams();
  const projetoId = Number(id);

  // `/projetos/abc` não chega a chamar a API: seria um 422 sem sentido.
  if (!Number.isInteger(projetoId) || projetoId <= 0) return <ProjetoNaoEncontrado />;
  return <Detalhe projetoId={projetoId} />;
}

function Detalhe({ projetoId }: { projetoId: number }) {
  const projeto = useProjeto(projetoId);
  const ciclos = useCiclos(projetoId);
  const eixos = useEixos();

  if (projeto.error) {
    const erro = projeto.error;
    if (erro instanceof ErroDaApi && erro.status === 404) return <ProjetoNaoEncontrado />;
    const semPermissao = erro instanceof ErroDaApi && erro.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Projeto" />
        <ErrorBanner
          message={
            semPermissao
              ? "Você não tem acesso a este projeto."
              : "Não foi possível carregar o projeto."
          }
          onRetry={semPermissao ? undefined : () => void projeto.refetch()}
        />
      </div>
    );
  }

  if (!projeto.data) {
    return <p className="ds-page ds-text-secondary">Carregando…</p>;
  }

  const p = projeto.data;
  const eixo = eixos.data?.itens.find((e) => e.id === p.eixoAtuacaoId)?.nome;

  return (
    <div className="ds-page">
      <p className="ds-compact">
        <Link to="/projetos">← Voltar para projetos</Link>
      </p>

      <PageHeader title={p.nome} subtitle={TIPO_NA_TELA[p.tipo]}>
        <Tag {...ATIVO_NA_TELA[p.ativo ? "true" : "false"]} />
      </PageHeader>

      <Card pad>
        <dl className="ds-dl">
          <dt>Tipo</dt>
          <dd>{TIPO_NA_TELA[p.tipo]}</dd>
          <dt>Eixo</dt>
          <dd>{eixo ?? "—"}</dd>
          <dt>Situação</dt>
          <dd>{ATIVO_NA_TELA[p.ativo ? "true" : "false"].label}</dd>
          <dt>Descrição</dt>
          <dd>{p.descricao ?? "—"}</dd>
        </dl>
      </Card>

      <section className="ds-datatable" aria-labelledby="titulo-ciclos">
        <h2 id="titulo-ciclos" className="ds-t2">
          Ciclos
        </h2>
        <ListaDeCiclos
          ciclos={ciclos.data?.itens}
          carregando={ciclos.isPending}
          falhou={Boolean(ciclos.error)}
          aoTentarDeNovo={() => void ciclos.refetch()}
        />
      </section>
    </div>
  );
}

function ListaDeCiclos({
  ciclos,
  carregando,
  falhou,
  aoTentarDeNovo,
}: {
  ciclos: Ciclo[] | undefined;
  carregando: boolean;
  falhou: boolean;
  aoTentarDeNovo: () => void;
}) {
  if (falhou) {
    return <ErrorBanner message="Não foi possível carregar os ciclos." onRetry={aoTentarDeNovo} />;
  }
  if (carregando || !ciclos) {
    return <p className="ds-body ds-text-secondary">Carregando ciclos…</p>;
  }
  if (ciclos.length === 0) {
    return (
      <Card>
        <EmptyState title="Este projeto ainda não tem ciclos." />
      </Card>
    );
  }

  const porId = new Map(ciclos.map((c) => [c.id, c]));

  return (
    <Card>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead>
            <tr>
              <th scope="col">Ano</th>
              <th scope="col">Período</th>
              <th scope="col">Vagas</th>
              <th scope="col">Situação</th>
              <th scope="col">Renovação</th>
            </tr>
          </thead>
          <tbody>
            {ciclos.map((c) => (
              <tr key={c.id}>
                <td>{c.ano}</td>
                <td>
                  {formatarData(c.dataInicio)} a {formatarData(c.dataFim)}
                </td>
                <td>{c.vagas}</td>
                <td>
                  <Tag {...STATUS_DE_CICLO[c.status]} />
                </td>
                <td>{textoDeRenovacao(c, porId)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** RN04: lê a referência. O ciclo anterior pode não estar nesta página da
 *  lista; aí a tela diz só que é renovação, sem inventar o ano. */
function textoDeRenovacao(ciclo: Ciclo, porId: Map<number, Ciclo>): string {
  if (ciclo.renovacaoDeCicloId === null) return "Primeiro ciclo";
  const anterior = porId.get(ciclo.renovacaoDeCicloId);
  return anterior ? `Renova o ciclo de ${anterior.ano}` : "Renova um ciclo anterior";
}

/** `dataInicio`/`dataFim` são datas sem hora (`2026-03-02`). `new Date()`
 *  as leria como meia-noite UTC e, em Porto Alegre, mostraria o dia
 *  anterior — por isso a conversão é só de texto. */
function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function ProjetoNaoEncontrado() {
  return (
    <div className="ds-page">
      <PageHeader title="Projeto não encontrado" />
      <Card pad>
        <p className="ds-body">
          Este projeto não existe. <Link to="/projetos">Voltar para a lista de projetos</Link>.
        </p>
      </Card>
    </div>
  );
}
