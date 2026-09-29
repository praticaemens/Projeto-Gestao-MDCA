import { useState } from "react";
import { SidePanel } from "../../design-system/SidePanel.jsx";
import { Button } from "../../design-system/Button.jsx";
import { Field, Input, Select } from "../../design-system/Field.jsx";
import { ErrorBanner } from "../../design-system/EmptyState.jsx";
import { RUBRICAS, STATUS_LANCAMENTO } from "../../data/seed.js";

/**
 * Painel lateral do lançamento (7.4).
 * Traz o "detalhe de registro sem perder a lista de contexto" que
 * o documento pede.
 */
export function LancamentoPanel({ record, projetos, podeEditar, onClose, onSave, onRequestDelete }) {
  const [f, setF] = useState({
    ...record,
    valorTexto: String(Math.abs(record.valor)).replace(".", ","),
  });
  const [tentativa, setTentativa] = useState(0);
  const [erro, setErro] = useState(false);

  function salvar() {
    // Simula falha na primeira tentativa para o protótipo mostrar o
    // banner de erro que preserva o que o usuário digitou (regra 9).
    if (tentativa === 0) {
      setTentativa(1);
      setErro(true);
      return;
    }
    setErro(false);
    const n = Number(String(f.valorTexto).replace(",", "."));
    onSave({
      ...record,
      descricao: f.descricao,
      rubrica: f.rubrica,
      status: f.status,
      projetoId: Number(f.projetoId),
      valor: record.valor < 0 ? -Math.abs(n) : Math.abs(n),
    });
  }

  return (
    <SidePanel
      title="Lançamento"
      onClose={onClose}
      footer={
        podeEditar && (
          <>
            <Button variant="destrutivo" icon="trash" onClick={() => onRequestDelete(record)}>
              Excluir
            </Button>
            <Button variant="primario" onClick={salvar}>Salvar alteração</Button>
          </>
        )
      }
    >
      {erro && <ErrorBanner message="Não foi possível salvar. Seus dados continuam aqui." onRetry={salvar} />}
      <Field label="Data">
        {({ id }) => (
          <Input id={id} disabled value={record.data} readOnly />
        )}
      </Field>
      <Field label="Projeto">
        {({ id, ...aria }) => (
          <Select id={id} disabled={!podeEditar} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })} {...aria}>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Descrição">
        {({ id, ...aria }) => (
          <Input id={id} disabled={!podeEditar} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} {...aria} />
        )}
      </Field>
      <Field label="Rubrica">
        {({ id, ...aria }) => (
          <Select id={id} disabled={!podeEditar} value={f.rubrica} onChange={(e) => setF({ ...f, rubrica: e.target.value })} {...aria}>
            {RUBRICAS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Status">
        {({ id, ...aria }) => (
          <Select id={id} disabled={!podeEditar} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} {...aria}>
            {STATUS_LANCAMENTO.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Valor (R$)">
        {({ id, ...aria }) => (
          <Input
            id={id}
            disabled={!podeEditar}
            mono
            value={f.valorTexto}
            onChange={(e) => setF({ ...f, valorTexto: e.target.value.replace(/[^0-9,]/g, "") })}
            inputMode="decimal"
            {...aria}
          />
        )}
      </Field>
    </SidePanel>
  );
}
