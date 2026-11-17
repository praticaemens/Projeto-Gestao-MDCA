import { useState } from "react";
import {
  ATIVO_NA_TELA,
  Button,
  DataTable,
  ErrorBanner,
  Modal,
  PAPEL_NA_TELA,
  papelNaTela,
  PageHeader,
  Tag,
  type Coluna,
} from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useDefinirUsuarioAtivo, useUsuarios } from "@/api/usuarios";
import { useSessao } from "@/auth/useSessao";
import { PessoaModal } from "./PessoaModal";
import { ErroDaApi } from "@/types/api";
import type { Usuario } from "@/types/usuario";

/**
 * Pessoas e acessos. Equivale ao `PessoasScreen` do protótipo, com uma
 * diferença que não é estética: lá o botão era "Excluir", com modal
 * "Remover Fulano?". Aqui é **desativar** — RN01 e RN13: ninguém é
 * excluído deste sistema.
 */
export default function PessoasPage() {
  const { data, isPending, error, refetch } = useUsuarios({ pagina: 1, tamanho: 100 });
  const definirAtivo = useDefinirUsuarioAtivo();
  const { usuario: eu, temPapel } = useSessao();
  const avisar = useAviso();
  const [confirmando, setConfirmando] = useState<Usuario | null>(null);
  const [criando, setCriando] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  // Só decide o que mostrar; quem autoriza é o backend (403).
  const podeAdministrar = eu?.permissoes?.administrar ?? temPapel("admin");

  const colunas: Coluna<Usuario>[] = [
    { key: "nome", label: "Nome" },
    { key: "email", label: "E-mail", mono: true },
    {
      key: "papeis",
      label: "Papéis",
      sortable: false,
      searchValue: (u) => u.papeis.map((p) => papelNaTela(p).label).join(" "),
      render: (u) => (
        <span className="ds-tag-lista">
          {u.papeis.map((papel) => (
            <Tag key={papel} {...papelNaTela(papel)} />
          ))}
        </span>
      ),
    },
    {
      key: "ativo",
      label: "Acesso",
      render: (u) => <Tag {...ATIVO_NA_TELA[u.ativo ? "true" : "false"]} />,
      searchValue: (u) => ATIVO_NA_TELA[u.ativo ? "true" : "false"].label,
      sortValue: (u) => (u.ativo ? 0 : 1),
    },
    // A tabela da spec 001 diz `admin: CRUD, coordenacao: leitura`. A
    // coordenação enxerga a lista mas não muda acesso — o backend devolve
    // 403, e mostrar um botão que sempre falha é pior que não mostrar.
    ...(podeAdministrar
      ? [{
      key: "acoes",
      label: "",
      acao: true,
      sortable: false,
      align: "right" as const,
      render: (u: Usuario) => (
        <span className="ds-page__actions pessoas-acoes">
        <Button small variant="secundario" onClick={() => setEditandoId(u.id)}>
          Editar pessoa
        </Button>
        <Button
          small
          variant={u.ativo ? "secundario" : "terciario"}
          // Tirar o próprio acesso é um jeito garantido de se trancar do
          // lado de fora. Isto é só conveniência de tela: o backend não tem
          // essa regra (só a trava de último admin ativo, que é a que
          // importa). Se virar regra de negócio, entra na spec primeiro.
          disabled={u.id === eu?.id}
          title={u.id === eu?.id ? "Você não pode revogar o próprio acesso." : undefined}
          onClick={() => setConfirmando(u)}
        >
          {u.ativo ? "Revogar acesso" : "Reativar"}
        </Button>
        </span>
      ),
        }]
      : []),
  ];

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Pessoas e acessos" />
        <ErrorBanner
          message={
            semPermissao
              ? "Só a administração e a coordenação veem a lista de pessoas."
              : "Não foi possível carregar as pessoas."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const usuarios = data?.itens ?? [];
  const editando = usuarios.find((u) => u.id === editandoId);

  return (
    <div className="ds-page">
      <PageHeader
        title="Pessoas e acessos"
        subtitle={
          data
            ? `${data.total} cadastradas · ${usuarios.filter((u) => u.ativo).length} com acesso ativo`
            : "Carregando…"
        }
      >
        {podeAdministrar && (
          <Button icon="plus" onClick={() => setCriando(true)}>
            Nova pessoa
          </Button>
        )}
      </PageHeader>

      {criando && (
        <PessoaModal
          onFechar={() => setCriando(false)}
          onSalvo={(m) => {
            avisar(m);
            setCriando(false);
          }}
        />
      )}
      {editando && (
        <PessoaModal
          key={editando.id}
          pessoa={editando}
          onFechar={() => setEditandoId(null)}
          onSalvo={(m) => {
            avisar(m);
            setEditandoId(null);
          }}
        />
      )}

      <DataTable
        urlNs="pes"
        rows={usuarios}
        getId={(u) => u.id}
        loading={isPending}
        columns={colunas}
        searchPlaceholder="Buscar por nome, e-mail ou papel"
        filtro={{
          label: "Papel",
          opcoes: Object.values(PAPEL_NA_TELA).map((p) => p.label),
          valor: (u) => (u.papeis[0] ? papelNaTela(u.papeis[0]).label : "—"),
        }}
        emptyPrimeiro="Nenhuma pessoa cadastrada ainda."
        footerLabel="pessoas"
      />

      {confirmando && (
        <Modal
          title={
            confirmando.ativo
              ? `Revogar o acesso de ${confirmando.nome}?`
              : `Reativar o acesso de ${confirmando.nome}?`
          }
          message={
            confirmando.ativo
              ? "A pessoa perde o acesso no próximo clique, mesmo já estando logada. O cadastro e o histórico dela continuam — ninguém é excluído deste sistema."
              : "A pessoa volta a conseguir entrar, com os mesmos papéis de antes."
          }
          variant={confirmando.ativo ? "destrutivo" : "primario"}
          confirmLabel={confirmando.ativo ? "Revogar acesso" : "Reativar"}
          confirmDisabled={definirAtivo.isPending}
          onCancel={() => setConfirmando(null)}
          onConfirm={() =>
            definirAtivo.mutate(
              { id: confirmando.id, ativo: !confirmando.ativo },
              {
                onSuccess: () => {
                  avisar(
                    confirmando.ativo
                      ? `Acesso de ${confirmando.nome} revogado.`
                      : `Acesso de ${confirmando.nome} reativado.`,
                  );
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
