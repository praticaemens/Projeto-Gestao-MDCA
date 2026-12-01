import { useEffect, useState } from "react";
import { X, Trash2 } from "lucide-react";
import { col, shadow, sp, type } from "../../design/tokens.js";
import { contasDoProjeto, CATEGORIAS_DEMO, STATUS_GASTO, STATUS_ENTRADA, FONTES_RECURSO, FORMAS_PAGAMENTO } from "../../demo/financeiro.js";
import { Button, Field } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { arquivoComprovanteValido } from "./modelo.js";

function SidePanelLancamento({ record, projetos, contasFinanceiras, categorias = CATEGORIAS_DEMO, podeEditar, onClose, onSave, onRequestDelete, onProjetoEscolhido, onBaixarComprovante }) {
  const [f, setF] = useState({ ...record, valorTexto: String(Math.abs(record.valor)).replace(".", ",") });
  const [error, setError] = useState(false);
  useEffect(() => { if (podeEditar) onProjetoEscolhido?.(f.projetoId); }, [f.projetoId, podeEditar, onProjetoEscolhido]);
  const [erroArquivo, setErroArquivo] = useState("");
  const [rubricaOriginal, setRubricaOriginal] = useState(record.rubrica);
  if (rubricaOriginal !== record.rubrica) {
    setRubricaOriginal(record.rubrica);
    if (f.rubrica === rubricaOriginal) setF({ ...f, rubrica: record.rubrica });
  }
  const precisaVencimento = ["A pagar", "A receber"].includes(f.status);
  const contasDisponiveis = contasDoProjeto(contasFinanceiras, f.projetoId);
  const contaValida = contasDisponiveis.some((conta) => String(conta.id) === String(f.contaFinanceiraId));
  const rotuloForma = record.valor < 0 ? (precisaVencimento ? "Forma de pagamento prevista" : "Forma de pagamento") : (precisaVencimento ? "Forma de recebimento prevista" : "Forma de recebimento");
  const atualizarData = (e) => { const valor = e.target.value; setF((atual) => ({ ...atual, [precisaVencimento ? "vencimentoISO" : "dataISO"]: valor })); };

  function salvar() {
    const n = Number(String(f.valorTexto).replace(",", "."));
    // O campo mostra o vencimento quando a conta está prevista, mas a data do
    // registro e o vencimento continuam separados: editar um não muda o outro.
    const dataVisivel = precisaVencimento ? f.vencimentoISO : f.dataISO;
    const dataISO = f.dataISO || dataVisivel;
    if (!Number.isFinite(n) || n <= 0 || !dataVisivel || !f.rubrica || !f.projetoId || (record.valor > 0 && !f.fonteRecurso) || !f.formaPagamento || !contaValida) { setError(true); return; }
    setError(false);
    onSave({ ...record, descricao: f.descricao.trim() || `${record.valor < 0 ? "Despesa" : "Entrada"} — ${f.rubrica}`,
      dataISO, data: `${dataISO.slice(8, 10)}/${dataISO.slice(5, 7)}`, rubrica: f.rubrica, status: f.status,
      projetoId: Number(f.projetoId), vencimentoISO: f.vencimentoISO || undefined,
      fonteRecurso: record.valor < 0 ? undefined : f.fonteRecurso, contaFinanceiraId: Number(f.contaFinanceiraId), contato: f.contato?.trim() || "", formaPagamento: f.formaPagamento,
      observacoes: f.observacoes?.trim() || "", comprovante: f.comprovante || null,
      valor: record.valor < 0 ? -Math.abs(n) : Math.abs(n) });
  }

  return (
    <div className="mdca-panel-in" style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 440, maxWidth: "94vw", background: col.sec, boxShadow: shadow.s3, zIndex: 70, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>Lançamento</h3>
        <button className="mdca-focus" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}><X size={18} color={col.n500} /></button>
      </div>

      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4, overflowY: "auto" }}>
        <Field label={precisaVencimento ? "Data prevista" : "Data efetiva"} error={error && !(precisaVencimento ? f.vencimentoISO : f.dataISO) ? "Informe a data." : undefined}>
          <input className="mdca-focus" aria-label="Data do lançamento" type="date" disabled={!podeEditar} style={{ ...inputStyle(error && !(precisaVencimento ? f.vencimentoISO : f.dataISO)), background: podeEditar ? col.n0 : col.n50 }} value={(precisaVencimento ? f.vencimentoISO : f.dataISO) || ""} onChange={atualizarData} onInput={atualizarData} />
        </Field>
        <Field label="Projeto" error={error && !f.projetoId ? "Selecione um projeto." : undefined}>
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(error && !f.projetoId), background: podeEditar ? col.n0 : col.n50 }} value={f.projetoId ?? ""} onChange={(e) => setF({ ...f, projetoId: e.target.value, contaFinanceiraId: "" })}>
            <option value="">Selecione um projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <Field label="Descrição" optional>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </Field>
        <Field label="Categoria" error={error && !f.rubrica ? "Selecione uma categoria." : undefined}>
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.rubrica} onChange={(e) => setF({ ...f, rubrica: e.target.value })}>
            {[...new Set([...(categorias[record.valor < 0 ? "saida" : "entrada"] ?? []), f.rubrica])].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {(record.valor < 0 ? STATUS_GASTO : STATUS_ENTRADA).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Valor (R$)" error={error && !(Number(String(f.valorTexto).replace(",", ".")) > 0) ? "Informe um valor maior que zero." : undefined}>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(error && !(Number(String(f.valorTexto).replace(",", ".")) > 0)), ...type.numerico, textAlign: "right", background: podeEditar ? col.n0 : col.n50 }} value={f.valorTexto} onChange={(e) => setF({ ...f, valorTexto: e.target.value.replace(/[^0-9,]/g, "") })} />
        </Field>
        {record.valor > 0 && <Field label="Fonte de recursos" error={error && !f.fonteRecurso ? "Selecione a fonte de recursos." : undefined}>
          <select className="mdca-focus" aria-label="Fonte de recursos" disabled={!podeEditar} style={{ ...inputStyle(error && !f.fonteRecurso), background: podeEditar ? col.n0 : col.n50 }} value={f.fonteRecurso || ""} onChange={(e) => setF({ ...f, fonteRecurso: e.target.value })}>
            <option value="">Selecione a fonte</option>
            {FONTES_RECURSO.map((fonte) => <option key={fonte}>{fonte}</option>)}
          </select>
        </Field>}
        <Field label={record.valor < 0 ? "Conta de saída" : "Conta de entrada"} error={error && !contaValida ? "Selecione uma conta vinculada ao projeto." : undefined}>
          <select className="mdca-focus" aria-label="Conta financeira do lançamento" disabled={!podeEditar} style={{ ...inputStyle(error && !contaValida), background: podeEditar ? col.n0 : col.n50 }} value={f.contaFinanceiraId || ""} onChange={(e) => setF({ ...f, contaFinanceiraId: e.target.value })}>
            <option value="">Selecione a conta</option>
            {contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
          </select>
        </Field>
        <Field label={record.valor < 0 ? "Fornecedor ou favorecido" : "Doador ou origem"} optional>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.contato || ""} onChange={(e) => setF({ ...f, contato: e.target.value })} />
        </Field>
        <Field label={rotuloForma} error={error && !f.formaPagamento ? "Selecione a forma de pagamento ou recebimento." : undefined}>
          <select className="mdca-focus" aria-label="Forma de pagamento ou recebimento" disabled={!podeEditar} style={{ ...inputStyle(error && !f.formaPagamento), background: podeEditar ? col.n0 : col.n50 }} value={f.formaPagamento || ""} onChange={(e) => setF({ ...f, formaPagamento: e.target.value })}>
            <option value="">Selecione a forma</option>
            {FORMAS_PAGAMENTO.map((forma) => <option key={forma}>{forma}</option>)}
          </select>
        </Field>
        <Field label="Observações" optional>
          <textarea className="mdca-focus" disabled={!podeEditar} rows={3} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical", background: podeEditar ? col.n0 : col.n50 }} value={f.observacoes || ""} onChange={(e) => setF({ ...f, observacoes: e.target.value })} />
        </Field>
        <Field label="Comprovante" optional error={erroArquivo}>
          {f.comprovante && <button type="button" className="financeiro-entry-attachment" onClick={() => {
            // Já gravado no servidor: chega só a descrição do arquivo, não os bytes.
            if (!(f.comprovante instanceof Blob)) { onBaixarComprovante?.(record); return; }
            const url = URL.createObjectURL(f.comprovante);
            const link = document.createElement("a"); link.href = url; link.download = f.comprovante.name; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>{f.comprovante.name ?? f.comprovante.nome} · baixar</button>}
          {podeEditar && f.comprovante && <button type="button" className="financeiro-entry-remove" onClick={() => setF({ ...f, comprovante: null })}>Remover comprovante</button>}
          {podeEditar && <input className="mdca-focus financeiro-entry-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => {
            const arquivo = e.target.files?.[0];
            if (!arquivo) return;
            if (!arquivoComprovanteValido(arquivo)) { setErroArquivo("Escolha PDF, JPG ou PNG de até 10 MB."); e.target.value = ""; return; }
            setErroArquivo(""); setF({ ...f, comprovante: arquivo });
          }} />}
        </Field>
      </div>

      {podeEditar && (
        <div style={{ padding: sp.s5, borderTop: `1px solid ${col.n100}`, display: "flex", justifyContent: "space-between", gap: sp.s3 }}>
          <Button variant="destrutivo" icon={Trash2} onClick={() => onRequestDelete(record)}>Excluir</Button>
          <Button variant="primario" onClick={salvar}>Salvar alteração</Button>
        </div>
      )}
    </div>
  );
}

export { SidePanelLancamento };
