import { useState } from "react";
import { Field, Input, Modal, Select } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useCriarCrianca, useEditarCrianca } from "@/api/criancas";
import type { Crianca } from "@/types/crianca";
import type { Projeto } from "@/types/projeto";
import { hojeIso } from "./util";

function SeletorDeProjeto({
  projetos,
  valor,
  onChange,
  id,
}: {
  projetos: Projeto[];
  valor: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  return (
    <Select id={id} value={valor} onChange={(e) => onChange(e.target.value)}>
      <option value="">Sem projeto</option>
      {projetos
        .filter((p) => p.ativo)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
    </Select>
  );
}

/** Criar (sem `crianca`) ou editar os dados cadastrais. O projeto tem modal próprio ao editar. */
export function FormularioDeCrianca({
  crianca,
  projetos,
  onFechar,
}: {
  crianca?: Crianca;
  projetos: Projeto[];
  onFechar: () => void;
}) {
  const criar = useCriarCrianca();
  const editar = useEditarCrianca();
  const avisar = useAviso();
  const [nome, setNome] = useState(crianca?.nome ?? "");
  const [nascimento, setNascimento] = useState(crianca?.nascimento ?? "");
  const [responsavel, setResponsavel] = useState(crianca?.responsavel ?? "");
  const [projeto, setProjeto] = useState("");
  const [tentou, setTentou] = useState(false);

  const erroNome = nome.trim() ? undefined : "Informe o nome da criança.";
  const erroNasc = !nascimento
    ? "Informe a data de nascimento."
    : nascimento > hojeIso()
      ? "A data de nascimento não pode ser no futuro."
      : undefined;
  const erroResp = responsavel.trim() ? undefined : "Informe o responsável.";
  const pendente = criar.isPending || editar.isPending;

  function salvar() {
    setTentou(true);
    if (erroNome || erroNasc || erroResp) return;
    const dados = { nome: nome.trim(), nascimento, responsavel: responsavel.trim() };
    const opcoes = {
      onSuccess: () => {
        avisar(crianca ? "Dados atualizados." : `${dados.nome} cadastrada.`);
        onFechar();
      },
      onError: () => avisar("Não foi possível salvar. Tente de novo.", "erro" as const),
    };
    if (crianca) editar.mutate({ id: crianca.id, ...dados }, opcoes);
    else criar.mutate({ ...dados, projetoId: projeto ? Number(projeto) : null }, opcoes);
  }

  return (
    <Modal
      title={crianca ? "Editar criança" : "Nova criança"}
      variant="primario"
      confirmLabel="Salvar"
      confirmDisabled={pendente}
      onCancel={onFechar}
      onConfirm={salvar}
    >
      <div className="ds-stack ds-form-criancas">
        <Field label="Nome" error={tentou ? erroNome : undefined}>
          {(c) => (
            <Input {...c} value={nome} onChange={(e) => setNome(e.target.value)} error={Boolean(tentou && erroNome)} />
          )}
        </Field>
        <Field label="Data de nascimento" error={tentou ? erroNasc : undefined}>
          {(c) => (
            <Input
              {...c}
              type="date"
              max={hojeIso()}
              value={nascimento}
              onChange={(e) => setNascimento(e.target.value)}
              error={Boolean(tentou && erroNasc)}
            />
          )}
        </Field>
        <Field label="Responsável" error={tentou ? erroResp : undefined}>
          {(c) => (
            <Input
              {...c}
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
              error={Boolean(tentou && erroResp)}
            />
          )}
        </Field>
        {!crianca && (
          <Field label="Projeto" optional>
            {(c) => <SeletorDeProjeto id={c.id} projetos={projetos} valor={projeto} onChange={setProjeto} />}
          </Field>
        )}
      </div>
    </Modal>
  );
}

export function MudarProjetoModal({
  crianca,
  projetos,
  onFechar,
}: {
  crianca: Crianca;
  projetos: Projeto[];
  onFechar: () => void;
}) {
  const editar = useEditarCrianca();
  const avisar = useAviso();
  const [projeto, setProjeto] = useState(crianca.projetoId === null ? "" : String(crianca.projetoId));
  return (
    <Modal
      title={`Projeto de ${crianca.nome}`}
      variant="primario"
      confirmLabel="Salvar"
      confirmDisabled={editar.isPending}
      onCancel={onFechar}
      onConfirm={() =>
        editar.mutate(
          { id: crianca.id, projetoId: projeto ? Number(projeto) : null },
          {
            onSuccess: () => {
              avisar("Projeto atualizado.");
              onFechar();
            },
            onError: () => avisar("Não foi possível salvar. Tente de novo.", "erro"),
          },
        )
      }
    >
      <Field label="Projeto">
        {(c) => <SeletorDeProjeto id={c.id} projetos={projetos} valor={projeto} onChange={setProjeto} />}
      </Field>
    </Modal>
  );
}

/** RN01/RN13: não existe exclusão. Desativar exige o motivo, que o backend registra. */
export function DesativarModal({ crianca, onFechar }: { crianca: Crianca; onFechar: () => void }) {
  const editar = useEditarCrianca();
  const avisar = useAviso();
  const [motivo, setMotivo] = useState("");
  const [tentou, setTentou] = useState(false);
  const erro = motivo.trim() ? undefined : "Informe o motivo da desativação.";
  return (
    <Modal
      title={`Desativar ${crianca.nome}?`}
      message="A criança sai das listas de trabalho, mas o histórico é mantido. Nada é apagado."
      confirmLabel="Desativar"
      confirmDisabled={editar.isPending}
      onCancel={onFechar}
      onConfirm={() => {
        setTentou(true);
        if (erro) return;
        editar.mutate(
          { id: crianca.id, ativo: false, motivo: motivo.trim() },
          {
            onSuccess: () => {
              avisar(`${crianca.nome} desativada.`);
              onFechar();
            },
            onError: () => avisar("Não foi possível desativar. Tente de novo.", "erro"),
          },
        );
      }}
    >
      <Field label="Motivo" error={tentou ? erro : undefined}>
        {(c) => (
          <Input {...c} value={motivo} onChange={(e) => setMotivo(e.target.value)} error={Boolean(tentou && erro)} />
        )}
      </Field>
    </Modal>
  );
}

export function ReativarModal({ crianca, onFechar }: { crianca: Crianca; onFechar: () => void }) {
  const editar = useEditarCrianca();
  const avisar = useAviso();
  return (
    <Modal
      title={`Reativar ${crianca.nome}?`}
      message="A criança volta às listas de trabalho."
      variant="primario"
      confirmLabel="Reativar"
      confirmDisabled={editar.isPending}
      onCancel={onFechar}
      onConfirm={() =>
        editar.mutate(
          { id: crianca.id, ativo: true },
          {
            onSuccess: () => {
              avisar(`${crianca.nome} reativada.`);
              onFechar();
            },
            onError: () => avisar("Não foi possível reativar. Tente de novo.", "erro"),
          },
        )
      }
    />
  );
}

export type AcaoEmCrianca = "editar" | "projeto" | "desativar" | "reativar";

/** Renderiza o modal da ação escolhida. */
export function ModalDeAcao({
  acao,
  crianca,
  projetos,
  onFechar,
}: {
  acao: AcaoEmCrianca;
  crianca: Crianca;
  projetos: Projeto[];
  onFechar: () => void;
}) {
  if (acao === "editar") return <FormularioDeCrianca crianca={crianca} projetos={projetos} onFechar={onFechar} />;
  if (acao === "projeto") return <MudarProjetoModal crianca={crianca} projetos={projetos} onFechar={onFechar} />;
  if (acao === "desativar") return <DesativarModal crianca={crianca} onFechar={onFechar} />;
  return <ReativarModal crianca={crianca} onFechar={onFechar} />;
}
