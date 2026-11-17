import { useState } from "react";
import { Field, Input, Modal, Select } from "@/components/ui";
import type { Projeto } from "@/types/projeto";
import type { NovoEvento } from "@/types/evento";

/** Evento pertence a exatamente um projeto, e o backend só aceita projeto ativo. */
export function NovoEventoModal({
  projetos,
  dataInicial,
  projetoInicial,
  enviando,
  erro,
  aoCancelar,
  aoCriar,
}: {
  projetos: Projeto[];
  dataInicial: string;
  projetoInicial?: number;
  enviando: boolean;
  erro?: string;
  aoCancelar: () => void;
  aoCriar: (dados: NovoEvento) => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState(dataInicial);
  const [projetoId, setProjetoId] = useState(() => {
    const pre = projetos.find((p) => p.id === projetoInicial) ?? projetos[0];
    return pre ? String(pre.id) : "";
  });
  const [tentou, setTentou] = useState(false);

  function enviar() {
    setTentou(true);
    if (!titulo.trim() || !data || !projetoId) return;
    aoCriar({ data, titulo: titulo.trim(), projetoId: Number(projetoId) });
  }

  return (
    <Modal
      title="Novo evento"
      onCancel={aoCancelar}
      onConfirm={enviar}
      confirmLabel="Criar evento"
      variant="primario"
      confirmDisabled={enviando}
    >
      <div className="ds-cal-form">
        <Field label="Título" error={tentou && !titulo.trim() ? "Informe o título." : undefined}>
          {(campos) => <Input {...campos} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} />}
        </Field>
        <Field label="Data" error={tentou && !data ? "Informe a data." : undefined}>
          {(campos) => <Input {...campos} type="date" value={data} onChange={(e) => setData(e.target.value)} />}
        </Field>
        <Field
          label="Projeto"
          error={tentou && !projetoId ? "Selecione o projeto." : undefined}
          help={projetos.length === 0 ? "Nenhum projeto ativo disponível." : undefined}
        >
          {(campos) => (
            <Select {...campos} value={projetoId} onChange={(e) => setProjetoId(e.target.value)}>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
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
