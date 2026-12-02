import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Button,
  Card,
  DataTable,
  ErrorBanner,
  Icon,
  PageHeader,
  Tag,
  ATIVO_NA_TELA,
  STATUS_DE_CICLO,
  type Coluna,
} from "@/components/ui";
import { useCiclos, useEixos, useProjetos } from "@/api/projetos";
import { useSessao } from "@/auth/useSessao";
import { formatarData } from "@/types/formatar";
import { TIPO_NA_TELA, type Ciclo } from "@/types/projeto";
import { FichasDoDono } from "@/pages/fichas/FichasDoDono";
import { CriancasDoProjeto } from "./CriancasDoProjeto";
import { EquipeDoProjeto } from "./EquipeDoProjeto";
import { EventosDoProjeto } from "./EventosDoProjeto";
import { FinanceiroDoProjeto } from "./FinanceiroDoProjeto";
import { FormularioDeProjeto } from "./FormularioDeProjeto";

/**
 * Página de um projeto (specs 002 e 016): dados, ciclos, equipe, crianças e
 * próximos eventos. Escrever é de `permissoes.gerir`; o backend filtra o escopo.
 *
 * Não há `GET /projetos/{id}` ainda: o projeto sai da lista. Com mais de 100
 * projetos isto precisa virar uma rota própria (pergunta para o backend).
 */
export default function ProjetoDetalhePage() {
  const { id } = useParams();
  // Só dígitos: "abc" ou ausente é id inválido de propósito, não "não encontrado" por acaso.
  const idValido = id !== undefined && /^\d+$/.test(id);
  const projetoId = idValido ? Number(id) : undefined;
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const ciclos = useCiclos(projetoId);
  const eixos = useEixos();
  const { usuario } = useSessao();
  const [configurando, setConfigurando] = useState(false);
  const podeGerir = usuario?.permissoes?.gerir ?? false;
  const podeVerEquipe = usuario?.permissoes?.verEquipe ?? false;

  const projeto = projetos.data?.itens.find((p) => p.id === projetoId);
  const eixo = eixos.data?.itens.find((e) => e.id === projeto?.eixoAtuacaoId)?.nome;

  const voltar = (
    <Link to="/projetos" className="ds-link-btn">
      <Icon name="arrow-left" size={14} /> Voltar para projetos
    </Link>
  );

  if (projetos.error) {
    return (
      <div className="ds-page">
        {voltar}
        <ErrorBanner
          message="Não foi possível carregar o projeto."
          onRetry={() => void projetos.refetch()}
        />
      </div>
    );
  }
  if (projetos.isPending) return <p className="ds-page ds-text-secondary">Carregando…</p>;
  if (!idValido || !projeto) {
    return (
      <div className="ds-page">
        {voltar}
        <p>Projeto não encontrado.</p>
      </div>
    );
  }

  const colunas: Coluna<Ciclo>[] = [
    { key: "ano", label: "Ano", sortValue: (c) => c.ano },
    {
      key: "vigencia",
      label: "Vigência",
      render: (c) => `${formatarData(c.dataInicio)} a ${formatarData(c.dataFim)}`,
      sortValue: (c) => c.dataInicio,
      searchValue: (c) => `${c.dataInicio} ${c.dataFim}`,
    },
    { key: "vagas", label: "Vagas", align: "right", sortValue: (c) => c.vagas },
    {
      key: "status",
      label: "Situação",
      render: (c) => <Tag {...STATUS_DE_CICLO[c.status]} />,
      searchValue: (c) => STATUS_DE_CICLO[c.status].label,
    },
    {
      key: "renovacao",
      label: "Renova",
      render: (c) => (c.renovacaoDeCicloId ? `ciclo #${c.renovacaoDeCicloId}` : "—"),
      sortable: false,
    },
  ];

  return (
    <div className="ds-page">
      {voltar}
      <PageHeader title={projeto.nome} subtitle={projeto.descricao ?? undefined}>
        {podeGerir && (
          <Button variant="secundario" icon="settings" onClick={() => setConfigurando(true)}>
            Configurações do projeto
          </Button>
        )}
      </PageHeader>

      <Card pad>
        <dl className="ds-dl">
          <dt>Tipo</dt>
          <dd>{TIPO_NA_TELA[projeto.tipo]}</dd>
          <dt>Eixo de atuação</dt>
          <dd>{eixo ?? "—"}</dd>
          <dt>Coordenador</dt>
          <dd>{projeto.coordenador ?? "—"}</dd>
          <dt>Situação</dt>
          <dd>
            <Tag {...ATIVO_NA_TELA[projeto.ativo ? "true" : "false"]} />
          </dd>
        </dl>
      </Card>

      <section className="ds-secao" aria-labelledby="projeto-ciclos">
        <h2 id="projeto-ciclos" className="ds-t3">
          Ciclos
        </h2>
        {ciclos.error ? (
          <ErrorBanner
            message="Não foi possível carregar os ciclos."
            onRetry={() => void ciclos.refetch()}
          />
        ) : (
          <DataTable
            urlNs="ciclo"
            rows={ciclos.data?.itens ?? []}
            getId={(c) => c.id}
            loading={ciclos.isPending}
            columns={colunas}
            searchPlaceholder="Buscar ciclo"
            emptyPrimeiro="Este projeto ainda não tem ciclos."
            footerLabel="ciclos"
          />
        )}
      </section>

      <EquipeDoProjeto projetoId={projeto.id} podeGerir={podeGerir} podeVerEquipe={podeVerEquipe} />
      <CriancasDoProjeto
        projeto={projeto}
        projetos={projetos.data?.itens ?? []}
        podeGerir={podeGerir}
      />
      <EventosDoProjeto projetoId={projeto.id} podeGerir={podeGerir} />
      <FinanceiroDoProjeto projetoId={projeto.id} />
      {/* Ficha de Evolução é conteúdo psicossocial (RN08): só quem atende a vê e a preenche. */}
      {usuario?.permissoes?.atender && (
        <section className="ds-secao" aria-label="Fichas de evolução do projeto">
          <div className="ds-secao__cabecalho">
            <h2 className="ds-t3">Fichas de evolução</h2>
          </div>
          <FichasDoDono alvo="projeto" id={projeto.id} nome={projeto.nome} />
        </section>
      )}

      {configurando && (
        <FormularioDeProjeto
          projeto={projeto}
          podeEscolherCoordenador={podeVerEquipe}
          onFechar={() => setConfigurando(false)}
        />
      )}
    </div>
  );
}
