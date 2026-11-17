import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, DataTable, ErrorBanner, Field, Modal, Select, type Coluna } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useCriancas, useEditarCrianca } from "@/api/criancas";
import { ErroDaApi } from "@/types/api";
import type { Crianca } from "@/types/crianca";
import type { Projeto } from "@/types/projeto";

function mensagemDeErro(e: Error): string {
  return e instanceof ErroDaApi && e.semPermissao
    ? "Você não tem permissão para esta ação."
    : e.message || "Não foi possível salvar. Tente de novo.";
}

/** Seção "Crianças do projeto". Mover e remover (`projetoId`) são de quem tem `gerir`. */
export function CriancasDoProjeto({
  projeto,
  projetos,
  podeGerir,
}: {
  projeto: Projeto;
  projetos: Projeto[];
  podeGerir: boolean;
}) {
  const criancas = useCriancas();
  const editar = useEditarCrianca();
  const avisar = useAviso();
  const [adicionando, setAdicionando] = useState(false);
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<Crianca | null>(null);

  const todas = criancas.data ?? [];
  const doProjeto = todas.filter((c) => c.projetoId === projeto.id);
  const candidatas = todas.filter((c) => c.ativo && c.projetoId !== projeto.id);
  const alvo = candidatas.find((c) => c.id === escolhida);
  const projetoAtual = projetos.find((p) => p.id === alvo?.projetoId)?.nome;

  function fechar() {
    setAdicionando(false);
    setEscolhida(null);
    setErro(null);
  }

  const colunas: Coluna<Crianca>[] = [
    {
      key: "nome",
      label: "Criança",
      render: (c) => <Link to={`/criancas/${c.id}`}>{c.nome}</Link>,
      searchValue: (c) => c.nome,
      sortValue: (c) => c.nome,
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
              <Button small variant="secundario" onClick={() => setRemovendo(c)}>
                Remover do projeto
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="ds-secao" aria-labelledby="projeto-criancas">
      <div className="ds-secao__cabecalho">
        <h2 id="projeto-criancas" className="ds-t3">
          Crianças do projeto
        </h2>
        {podeGerir && (
          <Button small icon="user-plus" onClick={() => setAdicionando(true)}>
            Adicionar criança
          </Button>
        )}
      </div>
      {criancas.error ? (
        <ErrorBanner
          message="Não foi possível carregar as crianças."
          onRetry={() => void criancas.refetch()}
        />
      ) : (
        <DataTable
          urlNs="criancas-projeto"
          rows={doProjeto}
          getId={(c) => c.id}
          loading={criancas.isPending}
          columns={colunas}
          searchPlaceholder="Buscar criança"
          emptyPrimeiro="Nenhuma criança neste projeto."
          footerLabel="crianças"
        />
      )}

      {adicionando && (
        <Modal
          title="Adicionar criança ao projeto"
          variant="primario"
          confirmLabel="Adicionar"
          confirmDisabled={editar.isPending}
          onCancel={fechar}
          onConfirm={() => {
            if (escolhida === null) {
              setErro("Escolha a criança.");
              return;
            }
            setErro(null);
            editar.mutate(
              { id: escolhida, projetoId: projeto.id },
              {
                onSuccess: () => {
                  avisar("Criança adicionada ao projeto.");
                  fechar();
                },
                onError: (e) => setErro(mensagemDeErro(e)),
              },
            );
          }}
        >
          <div className="ds-form-pilha">
            <Field label="Criança">
              {(campos) => (
                <Select
                  {...campos}
                  value={escolhida ?? ""}
                  onChange={(e) => setEscolhida(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">Escolher…</option>
                  {candidatas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <p className="ds-body ds-text-secondary">
              Hoje cada criança fica em um projeto por vez.
              {alvo?.projetoId != null &&
                ` ${alvo.nome} está em ${projetoAtual ?? "outro projeto"} e será movida para este.`}
            </p>
            {erro && (
              <p className="ds-field__error" role="alert">
                {erro}
              </p>
            )}
          </div>
        </Modal>
      )}

      {removendo && (
        <Modal
          title={`Remover ${removendo.nome} do projeto?`}
          message="A criança continua cadastrada, só deixa de estar neste projeto."
          variant="destrutivo"
          confirmLabel="Remover do projeto"
          confirmDisabled={editar.isPending}
          onCancel={() => setRemovendo(null)}
          onConfirm={() =>
            editar.mutate(
              { id: removendo.id, projetoId: null },
              {
                onSuccess: () => {
                  avisar(`${removendo.nome} saiu do projeto.`);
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
