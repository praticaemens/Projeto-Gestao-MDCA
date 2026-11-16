import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ATIVO_NA_TELA,
  Button,
  DataTable,
  ErrorBanner,
  IconButton,
  PageHeader,
  Tag,
  Toggle,
  type Coluna,
} from "@/components/ui";
import { useCriancas } from "@/api/criancas";
import { useProjetos } from "@/api/projetos";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import type { Crianca } from "@/types/crianca";
import { formatarData } from "@/types/formatar";
import { FormularioDeCrianca, ModalDeAcao, type AcaoEmCrianca } from "./CriancaModais";
import { SEM_PROJETO, idadeEmAnos, nomeDoProjeto } from "./util";

/** Lista de crianças (spec 016). Escrita só para quem tem `permissoes.gerir`; o backend confere de novo. */
export default function CriancasPage() {
  const [inativas, setInativas] = useState(false);
  const { data, isPending, error, refetch } = useCriancas(inativas);
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const { usuario } = useSessao();
  const navegar = useNavigate();
  const podeGerir = Boolean(usuario?.permissoes?.gerir);
  const [acao, setAcao] = useState<{ tipo: AcaoEmCrianca; crianca: Crianca } | null>(null);
  const [criando, setCriando] = useState(false);

  const listaProjetos = projetos.data?.itens ?? [];
  const nomeProjeto = (c: Crianca) => nomeDoProjeto(c, listaProjetos);

  const colunas: Coluna<Crianca>[] = [
    { key: "nome", label: "Nome" },
    {
      key: "nascimento",
      label: "Idade",
      render: (c) => {
        const idade = idadeEmAnos(c.nascimento);
        return `${idade === null ? "—" : `${idade} anos`} · ${formatarData(c.nascimento)}`;
      },
      searchValue: (c) => formatarData(c.nascimento),
      sortValue: (c) => c.nascimento,
    },
    { key: "responsavel", label: "Responsável" },
    { key: "projetoId", label: "Projeto", render: nomeProjeto, searchValue: nomeProjeto, sortValue: nomeProjeto },
    {
      key: "ativo",
      label: "Situação",
      render: (c) => <Tag {...ATIVO_NA_TELA[c.ativo ? "true" : "false"]} />,
      searchValue: (c) => ATIVO_NA_TELA[c.ativo ? "true" : "false"].label,
      sortValue: (c) => (c.ativo ? 0 : 1),
    },
    ...(podeGerir
      ? [
          {
            key: "acoes",
            label: "",
            acao: true,
            sortable: false,
            align: "right" as const,
            render: (c: Crianca) => (
              <div className="ds-acoes-linha">
                <IconButton
                  icon="pencil"
                  size={16}
                  label={`Editar ${c.nome}`}
                  onClick={() => setAcao({ tipo: "editar", crianca: c })}
                />
                {c.ativo ? (
                  <>
                    <IconButton
                      icon="folder"
                      size={16}
                      label={`Mudar projeto de ${c.nome}`}
                      onClick={() => setAcao({ tipo: "projeto", crianca: c })}
                    />
                    <IconButton
                      icon="power"
                      size={16}
                      label={`Desativar ${c.nome}`}
                      onClick={() => setAcao({ tipo: "desativar", crianca: c })}
                    />
                  </>
                ) : (
                  <IconButton
                    icon="undo"
                    size={16}
                    label={`Reativar ${c.nome}`}
                    onClick={() => setAcao({ tipo: "reativar", crianca: c })}
                  />
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Crianças" />
        <ErrorBanner
          message={
            semPermissao ? "Você não tem acesso à lista de crianças." : "Não foi possível carregar as crianças."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const nomesDeProjeto = [...listaProjetos.map((p) => p.nome), SEM_PROJETO];

  return (
    <div className="ds-page">
      <PageHeader title="Crianças" subtitle={data ? `${data.length} na lista` : "Carregando…"}>
        {podeGerir && (
          <Button icon="user-plus" onClick={() => setCriando(true)}>
            Nova criança
          </Button>
        )}
      </PageHeader>

      <DataTable
        urlNs="cri"
        rows={data ?? []}
        getId={(c) => c.id}
        loading={isPending}
        columns={colunas}
        onRowClick={(c) => navegar(`/criancas/${c.id}`)}
        searchPlaceholder="Buscar por nome, responsável ou projeto"
        filtro={{ label: "Projeto", opcoes: nomesDeProjeto, valor: nomeProjeto }}
        toolbarExtra={
          <div className="ds-inativas">
            <Toggle checked={inativas} onChange={setInativas} label="Mostrar inativas" />
            <span>Mostrar inativas</span>
          </div>
        }
        emptyPrimeiro="Nenhuma criança cadastrada ainda."
        emptyActionLabel={podeGerir ? "Nova criança" : undefined}
        onEmptyAction={podeGerir ? () => setCriando(true) : undefined}
        footerLabel="crianças"
      />

      {criando && <FormularioDeCrianca projetos={listaProjetos} onFechar={() => setCriando(false)} />}
      {acao && (
        <ModalDeAcao
          acao={acao.tipo}
          crianca={acao.crianca}
          projetos={listaProjetos}
          onFechar={() => setAcao(null)}
        />
      )}
    </div>
  );
}
