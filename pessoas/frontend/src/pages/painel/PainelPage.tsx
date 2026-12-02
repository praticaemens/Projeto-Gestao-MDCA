import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  EmptyState,
  ErrorBanner,
  IndicatorCard,
  PageHeader,
  SearchInput,
  Select,
} from "@/components/ui";
import { useEixos, useProjetos, useTodosOsCiclos } from "@/api/projetos";
import { useUsuarios } from "@/api/usuarios";
import { usePedidosVerba } from "@/api/pedidosVerba";
import { useSessao } from "@/auth/useSessao";
import type { Ciclo } from "@/types/projeto";
import { ProjetoCard } from "./ProjetoCard";
import { EventosFuturos } from "./EventosFuturos";

type Situacao = "ativos" | "inativos" | "todos";

/** Entre os ciclos de um projeto, mostra o que está em execução; senão o planejado; senão o mais recente. */
export function cicloEmDestaque(ciclos: Ciclo[]): Ciclo | undefined {
  return (
    ciclos.find((c) => c.status === "em_execucao") ??
    ciclos.find((c) => c.status === "planejado") ??
    // Mesmo ano: o de início mais recente, para não depender da ordem da API.
    [...ciclos].sort((a, b) => b.ano - a.ano || b.dataInicio.localeCompare(a.dataInicio))[0]
  );
}

export default function PainelPage() {
  const { usuario, temPapel } = useSessao();
  const navegar = useNavigate();
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const ciclos = useTodosOsCiclos();
  const eixos = useEixos();
  const podeVerPessoas = temPapel("admin", "coordenacao");
  const usuarios = useUsuarios({ pagina: 1, tamanho: 100 }, podeVerPessoas);
  // Elo com o financeiro: quem pede ve os pedidos dos seus projetos; quem
  // aprova, a fila inteira. Perfil sem pedido de verba nao consulta.
  const usaVerba = temPapel("admin", "coordenacao", "educador", "psicologo", "tesouraria", "diretoria");
  const verba = usePedidosVerba({ tamanho: 1 }, usaVerba);

  const [situacao, setSituacao] = useState<Situacao>("ativos");
  const [busca, setBusca] = useState("");
  const [visao, setVisao] = useState<"cartao" | "lista">("cartao");

  const nomeDoEixo = useMemo(
    () => new Map((eixos.data?.itens ?? []).map((e) => [e.id, e.nome])),
    [eixos.data],
  );

  const lista = useMemo(() => {
    const q = busca.trim().toLocaleLowerCase("pt-BR");
    return (projetos.data?.itens ?? [])
      .filter((p) => situacao === "todos" || p.ativo === (situacao === "ativos"))
      .filter((p) => !q || p.nome.toLocaleLowerCase("pt-BR").includes(q));
  }, [projetos.data, situacao, busca]);

  // Agrupa uma vez, em vez de varrer todos os ciclos para cada cartão.
  const ciclosPorProjeto = useMemo(() => {
    const mapa = new Map<number, Ciclo[]>();
    for (const c of ciclos.data?.itens ?? []) mapa.set(c.projetoId, [...(mapa.get(c.projetoId) ?? []), c]);
    return mapa;
  }, [ciclos.data]);

  const ativos = projetos.data?.itens.filter((p) => p.ativo).length;
  const emExecucao = ciclos.data?.itens.filter((c) => c.status === "em_execucao").length;

  return (
    <div className="ds-page">
      <PageHeader
        title={`Olá, ${usuario?.nome.split(" ")[0]}`}
        subtitle="Visão geral dos projetos da MDCA."
      />

      <div className="ds-indicator-row">
        <IndicatorCard label="Projetos ativos" value={ativos ?? "—"} />
        <IndicatorCard label="Ciclos em execução" value={emExecucao ?? "—"} />
        {podeVerPessoas && (
          <IndicatorCard
            label="Pessoas com acesso"
            value={usuarios.data?.itens.filter((u) => u.ativo).length ?? "—"}
          />
        )}
        {verba.isSuccess && (
          <IndicatorCard label="Pedidos de verba aguardando" value={verba.data.porStatus.pendente} />
        )}
      </div>

      <EventosFuturos habilitado={usuario?.permissoes?.verCriancas !== false} />

      <div className="ds-filtros">
        <Select
          aria-label="Filtrar por situação do projeto"
          value={situacao}
          onChange={(e) => setSituacao(e.target.value as Situacao)}
        >
          <option value="ativos">Ativos</option>
          <option value="inativos">Inativos</option>
          <option value="todos">Todos</option>
        </Select>
        <SearchInput value={busca} onChange={setBusca} placeholder="Buscar projeto" />
        <Select
          aria-label="Modo de exibição"
          value={visao}
          onChange={(e) => setVisao(e.target.value as "cartao" | "lista")}
        >
          <option value="cartao">Cartão</option>
          <option value="lista">Lista</option>
        </Select>
      </div>

      {projetos.error ? (
        <ErrorBanner
          message="Não foi possível carregar os projetos."
          onRetry={() => void projetos.refetch()}
        />
      ) : projetos.isPending ? (
        <p className="ds-text-secondary">Carregando…</p>
      ) : lista.length === 0 ? (
        <EmptyState
          title={
            projetos.data.itens.length === 0
              ? "Nenhum projeto cadastrado ainda."
              : "Nenhum projeto encontrado com esses filtros."
          }
          tone={projetos.data.itens.length === 0 ? "primeiro" : "filtro"}
        />
      ) : visao === "cartao" ? (
        <div className="ds-projeto-grid">
          {lista.map((p) => (
            <ProjetoCard
              key={p.id}
              projeto={p}
              ciclo={cicloEmDestaque(ciclosPorProjeto.get(p.id) ?? [])}
              eixo={nomeDoEixo.get(p.eixoAtuacaoId)}
              aoAbrir={() => navegar(`/projetos/${p.id}`)}
            />
          ))}
        </div>
      ) : (
        <Card>
          <ul className="ds-lista-projetos">
            {lista.map((p) => (
              <li key={p.id}>
                <button type="button" className="ds-link-btn" onClick={() => navegar(`/projetos/${p.id}`)}>
                  {p.nome}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
