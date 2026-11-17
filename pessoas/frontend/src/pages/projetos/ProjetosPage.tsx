import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ATIVO_NA_TELA,
  Button,
  DataTable,
  ErrorBanner,
  Modal,
  PageHeader,
  Tag,
  type Coluna,
} from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useDefinirProjetoAtivo, useProjetos } from "@/api/projetos";
import { useSessao } from "@/auth/useSessao";
import { FormularioDeProjeto } from "./FormularioDeProjeto";
import { ErroDaApi } from "@/types/api";
import { TIPO_NA_TELA, type Projeto } from "@/types/projeto";

export default function ProjetosPage() {
  const { data, isPending, error, refetch } = useProjetos({ pagina: 1, tamanho: 100 });
  const definirAtivo = useDefinirProjetoAtivo();
  const { temPapel, usuario } = useSessao();
  const avisar = useAviso();
  const navegar = useNavigate();
  const [confirmando, setConfirmando] = useState<Projeto | null>(null);
  const [criando, setCriando] = useState(false);

  const podeEditar = temPapel("admin", "coordenacao");
  const podeGerir = usuario?.permissoes?.gerir ?? false;

  const colunas: Coluna<Projeto>[] = [
    { key: "nome", label: "Projeto" },
    {
      key: "tipo",
      label: "Tipo",
      render: (p) => TIPO_NA_TELA[p.tipo],
      searchValue: (p) => TIPO_NA_TELA[p.tipo],
    },
    {
      key: "ativo",
      label: "Situação",
      render: (p) => <Tag {...ATIVO_NA_TELA[p.ativo ? "true" : "false"]} />,
      searchValue: (p) => ATIVO_NA_TELA[p.ativo ? "true" : "false"].label,
      sortValue: (p) => (p.ativo ? 0 : 1),
    },
    ...(podeEditar
      ? [
          {
            key: "acoes",
            label: "",
            acao: true,
            sortable: false,
            align: "right" as const,
            // RN01/RN03: projeto não se exclui. O rótulo diz o que
            // realmente acontece — o registro continua no banco e
            // continua referenciável pelo financeiro.
            render: (p: Projeto) => (
              <Button
                small
                variant={p.ativo ? "secundario" : "terciario"}
                onClick={() => setConfirmando(p)}
              >
                {p.ativo ? "Desativar" : "Reativar"}
              </Button>
            ),
          },
        ]
      : []),
  ];

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Projetos" />
        <ErrorBanner
          message={
            semPermissao
              ? "Você não tem acesso à lista de projetos."
              : "Não foi possível carregar os projetos."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const projetos = data?.itens ?? [];

  return (
    <div className="ds-page">
      <PageHeader title="Projetos" subtitle={data ? `${data.total} cadastrados` : "Carregando…"}>
        {podeGerir && (
          <Button icon="plus" onClick={() => setCriando(true)}>
            Novo projeto
          </Button>
        )}
      </PageHeader>

      <DataTable
        urlNs="proj"
        rows={projetos}
        getId={(p) => p.id}
        onRowClick={(p) => navegar(`/projetos/${p.id}`)}
        loading={isPending}
        columns={colunas}
        searchPlaceholder="Buscar por nome ou tipo"
        filtro={{
          label: "Tipo",
          opcoes: Object.values(TIPO_NA_TELA),
          valor: (p) => TIPO_NA_TELA[p.tipo],
        }}
        emptyPrimeiro="Nenhum projeto cadastrado ainda."
        footerLabel="projetos"
      />

      {criando && (
        <FormularioDeProjeto
          podeEscolherCoordenador={usuario?.permissoes?.verEquipe ?? false}
          onFechar={() => setCriando(false)}
        />
      )}

      {confirmando && (
        <Modal
          title={
            confirmando.ativo ? `Desativar ${confirmando.nome}?` : `Reativar ${confirmando.nome}?`
          }
          message={
            confirmando.ativo
              ? "O projeto sai das listas de seleção, mas continua no histórico e continua sendo referenciado pelos ciclos já criados. Nada é apagado."
              : "O projeto volta a aparecer nas listas de seleção."
          }
          variant={confirmando.ativo ? "destrutivo" : "primario"}
          confirmLabel={confirmando.ativo ? "Desativar" : "Reativar"}
          confirmDisabled={definirAtivo.isPending}
          onCancel={() => setConfirmando(null)}
          onConfirm={() =>
            definirAtivo.mutate(
              { id: confirmando.id, ativo: !confirmando.ativo },
              {
                onSuccess: () => {
                  avisar(`${confirmando.nome} ${confirmando.ativo ? "desativado" : "reativado"}.`);
                  setConfirmando(null);
                },
                onError: () => avisar("Não foi possível salvar. Tente de novo.", "erro"),
              },
            )
          }
        />
      )}
    </div>
  );
}
