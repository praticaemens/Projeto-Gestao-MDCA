import { useState } from "react";
import { Button, DataTable, ErrorBanner, Field, Modal, Select, type Coluna } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useAdicionarMembro, useMembros, useRemoverMembro } from "@/api/projetos";
import { ErroDaApi } from "@/types/api";
import {
  PAPEIS_NO_PROJETO,
  PAPEL_NO_PROJETO_NA_TELA,
  type Membro,
  type PapelNoProjeto,
} from "@/types/projeto";
import { SeletorDePessoa } from "./SeletorDePessoa";

function rotuloDoPapel(codigo: string): string {
  return PAPEL_NO_PROJETO_NA_TELA[codigo as PapelNoProjeto] ?? codigo;
}

function mensagemDeErro(e: Error): string {
  return e instanceof ErroDaApi && e.semPermissao
    ? "Você não tem permissão para esta ação."
    : e.message || "Não foi possível salvar. Tente de novo.";
}

/** Seção "Equipe". Remover é de quem tem `gerir`; escolher pessoas para adicionar exige também `verEquipe`. */
export function EquipeDoProjeto({
  projetoId,
  podeGerir,
  podeVerEquipe,
}: {
  projetoId: number;
  podeGerir: boolean;
  podeVerEquipe: boolean;
}) {
  const membros = useMembros(projetoId);
  const remover = useRemoverMembro();
  const avisar = useAviso();
  const [adicionando, setAdicionando] = useState(false);
  const [removendo, setRemovendo] = useState<Membro | null>(null);

  const colunas: Coluna<Membro>[] = [
    { key: "nome", label: "Pessoa" },
    {
      key: "papel",
      label: "Papel no projeto",
      render: (m) => rotuloDoPapel(m.papelNoProjeto),
      searchValue: (m) => rotuloDoPapel(m.papelNoProjeto),
    },
    ...(podeGerir
      ? [
          {
            key: "acoes",
            label: "",
            acao: true,
            sortable: false,
            align: "right" as const,
            render: (m: Membro) => (
              <Button small variant="secundario" onClick={() => setRemovendo(m)}>
                Remover da equipe
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="ds-secao" aria-labelledby="projeto-equipe">
      <div className="ds-secao__cabecalho">
        <h2 id="projeto-equipe" className="ds-t3">
          Equipe
        </h2>
        {podeGerir && podeVerEquipe && (
          <Button small icon="user-plus" onClick={() => setAdicionando(true)}>
            Adicionar à equipe
          </Button>
        )}
      </div>
      {membros.error ? (
        <ErrorBanner
          message="Não foi possível carregar a equipe."
          onRetry={() => void membros.refetch()}
        />
      ) : (
        <DataTable
          urlNs="equipe"
          rows={membros.data ?? []}
          getId={(m) => m.usuarioId}
          loading={membros.isPending}
          columns={colunas}
          searchPlaceholder="Buscar na equipe"
          emptyPrimeiro="Este projeto ainda não tem equipe."
          footerLabel="pessoas"
        />
      )}

      {adicionando && (
        <FormularioDeMembro
          projetoId={projetoId}
          jaNaEquipe={(membros.data ?? []).map((m) => m.usuarioId)}
          onFechar={() => setAdicionando(false)}
        />
      )}

      {removendo && (
        <Modal
          title={`Remover ${removendo.nome} da equipe?`}
          message="A pessoa deixa de ver este projeto, mas continua cadastrada. Nada é apagado."
          variant="destrutivo"
          confirmLabel="Remover da equipe"
          confirmDisabled={remover.isPending}
          onCancel={() => setRemovendo(null)}
          onConfirm={() =>
            remover.mutate(
              { projetoId, usuarioId: removendo.usuarioId },
              {
                onSuccess: () => {
                  avisar(`${removendo.nome} saiu da equipe.`);
                  setRemovendo(null);
                },
                onError: (e) => {
                  avisar(mensagemDeErro(e), "erro");
                  setRemovendo(null);
                },
              },
            )
          }
        />
      )}
    </section>
  );
}

function FormularioDeMembro({
  projetoId,
  jaNaEquipe,
  onFechar,
}: {
  projetoId: number;
  jaNaEquipe: number[];
  onFechar: () => void;
}) {
  const adicionar = useAdicionarMembro();
  const avisar = useAviso();
  const [usuarioId, setUsuarioId] = useState<number | null>(null);
  const [papel, setPapel] = useState<PapelNoProjeto>("membro");
  const [erro, setErro] = useState<string | null>(null);

  function enviar() {
    if (usuarioId === null) {
      setErro("Escolha a pessoa.");
      return;
    }
    setErro(null);
    adicionar.mutate(
      { projetoId, usuarioId, papel },
      {
        onSuccess: () => {
          avisar("Pessoa adicionada à equipe.");
          onFechar();
        },
        onError: (e) => setErro(mensagemDeErro(e)),
      },
    );
  }

  return (
    <Modal
      title="Adicionar à equipe"
      variant="primario"
      confirmLabel="Adicionar"
      confirmDisabled={adicionar.isPending}
      onCancel={onFechar}
      onConfirm={enviar}
    >
      <div className="ds-form-pilha">
        <SeletorDePessoa
          label="Pessoa"
          vazio="Escolher…"
          valor={usuarioId}
          onChange={setUsuarioId}
          ocultarIds={jaNaEquipe}
        />
        <Field label="Papel no projeto">
          {(campos) => (
            <Select
              {...campos}
              value={papel}
              onChange={(e) => setPapel(e.target.value as PapelNoProjeto)}
            >
              {PAPEIS_NO_PROJETO.map((p) => (
                <option key={p} value={p}>
                  {PAPEL_NO_PROJETO_NA_TELA[p]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {erro && (
          <p className="ds-field__error" role="alert">
            {erro}
          </p>
        )}
      </div>
    </Modal>
  );
}
