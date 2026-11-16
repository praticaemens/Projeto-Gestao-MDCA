import { useState } from "react";
import { Button, DataTable, ErrorBanner, Field, Input, Modal, PageHeader, Select, Tag, type Coluna } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useAtendimentos, useAtualizarAtendimento, useCriarAtendimento } from "@/api/atendimentos";
import { useProjetos } from "@/api/projetos";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import {
  STATUS_DE_ATENDIMENTO,
  TIPOS_DE_ATENDIMENTO,
  type Atendimento,
  type StatusDeAtendimento,
  type TipoDeAtendimento,
} from "@/types/atendimento";
import { formatarData } from "@/types/formatar";

function NovoAtendimento({ onFechar }: { onFechar: () => void }) {
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const criar = useCriarAtendimento();
  const avisar = useAviso();
  const [crianca, setCrianca] = useState("");
  const [projetoId, setProjetoId] = useState("");
  const [tipo, setTipo] = useState<TipoDeAtendimento>("Individual");
  const [status, setStatus] = useState<StatusDeAtendimento>("Agendado");
  const [data, setData] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});

  function salvar() {
    const novos: Record<string, string> = {};
    if (!crianca.trim()) novos.crianca = "Informe a criança (primeiro nome e iniciais).";
    else if (crianca.trim().length > 80) novos.crianca = "Use no máximo 80 caracteres.";
    if (!projetoId) novos.projeto = "Escolha o projeto.";
    if (data && (Number.isNaN(Date.parse(data)) || !/^\d{4}-\d{2}-\d{2}$/.test(data))) novos.data = "Informe uma data válida.";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;

    criar.mutate(
      { crianca: crianca.trim(), projetoId: Number(projetoId), tipo, status, data: data || undefined },
      {
        onSuccess: () => {
          avisar("Atendimento registrado.");
          onFechar();
        },
        onError: (erro) =>
          avisar(
            erro instanceof ErroDaApi && erro.semPermissao
              ? "Você não tem acesso para registrar atendimentos."
              : "Não foi possível registrar o atendimento.",
            "erro",
          ),
      },
    );
  }

  return (
    <Modal
      title="Novo atendimento"
      variant="primario"
      confirmLabel="Registrar"
      confirmDisabled={criar.isPending}
      onCancel={onFechar}
      onConfirm={salvar}
    >
      <div className="atendimentos-form">
        <Field label="Criança" error={erros.crianca} help="Primeiro nome e iniciais, não o nome completo. Exemplo: Ana S.">
          {(p) => <Input value={crianca} maxLength={80} onChange={(e) => setCrianca(e.target.value)} error={!!erros.crianca} {...p} />}
        </Field>
        <Field label="Projeto" error={erros.projeto}>
          {(p) => (
            <Select value={projetoId} onChange={(e) => setProjetoId(e.target.value)} error={!!erros.projeto} {...p}>
              <option value="">Selecione</option>
              {(projetos.data?.itens ?? [])
                .filter((pr) => pr.ativo)
                .map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.nome}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Tipo">
          {(p) => (
            <Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoDeAtendimento)} {...p}>
              {TIPOS_DE_ATENDIMENTO.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Situação">
          {(p) => (
            <Select value={status} onChange={(e) => setStatus(e.target.value as StatusDeAtendimento)} {...p}>
              {STATUS_DE_ATENDIMENTO.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Data" optional error={erros.data} help="Sem data, vale hoje.">
          {(p) => <Input type="date" value={data} onChange={(e) => setData(e.target.value)} error={!!erros.data} {...p} />}
        </Field>
      </div>
    </Modal>
  );
}

export default function AtendimentosPage() {
  const { data, isPending, error, refetch } = useAtendimentos();
  const atualizar = useAtualizarAtendimento();
  const { usuario } = useSessao();
  const avisar = useAviso();
  const [criando, setCriando] = useState(false);
  const podeAtender = usuario?.permissoes?.atender === true;

  function concluir(a: Atendimento) {
    atualizar.mutate(
      { id: a.id, status: "Concluído" },
      {
        onSuccess: () => avisar("Atendimento concluído."),
        onError: () => avisar("Não foi possível concluir o atendimento.", "erro"),
      },
    );
  }

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Atendimentos" />
        <ErrorBanner
          message={
            semPermissao
              ? "Você não tem acesso aos atendimentos. Eles são restritos à psicologia e à gestão."
              : "Não foi possível carregar os atendimentos."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const colunas: Coluna<Atendimento>[] = [
    { key: "data", label: "Data", render: (a) => formatarData(a.data), sortValue: (a) => a.data, searchValue: (a) => formatarData(a.data) },
    { key: "crianca", label: "Criança" },
    { key: "tipo", label: "Tipo" },
    {
      key: "status",
      label: "Situação",
      render: (a) => <Tag tone={a.status === "Concluído" ? "success" : "warning"} label={a.status} />,
      searchValue: (a) => a.status,
    },
    { key: "psicologo", label: "Psicólogo" },
    ...(podeAtender
      ? [
          {
            key: "acoes",
            label: "",
            acao: true,
            sortable: false,
            align: "right" as const,
            render: (a: Atendimento) =>
              a.status === "Agendado" && a.psicologoId === usuario?.id ? (
                <Button small variant="secundario" icon="check" disabled={atualizar.isPending} onClick={() => concluir(a)}>
                  Marcar como concluído
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="ds-page">
      <PageHeader title="Atendimentos" subtitle="Só data, criança, tipo e situação. O conteúdo do atendimento não aparece aqui (RN08).">
        {podeAtender && (
          <Button icon="plus" onClick={() => setCriando(true)}>
            Novo atendimento
          </Button>
        )}
      </PageHeader>
      <DataTable
        urlNs="atend"
        rows={data ?? []}
        getId={(a) => a.id}
        loading={isPending}
        columns={colunas}
        searchPlaceholder="Buscar por criança ou psicólogo"
        filtro={{ label: "Situação", opcoes: [...STATUS_DE_ATENDIMENTO], valor: (a) => a.status }}
        emptyPrimeiro="Nenhum atendimento registrado."
        footerLabel="atendimentos"
      />
      {criando && <NovoAtendimento onFechar={() => setCriando(false)} />}
    </div>
  );
}
