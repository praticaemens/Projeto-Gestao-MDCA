import { useEffect, useState } from "react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { type } from "../../design/tokens.js";
import { dataLocalISO } from "../../lib/datas.js";
import { CATEGORIAS_DEMO, STATUS_CADASTRO, FONTES_RECURSO, FORMAS_PAGAMENTO, contasDoProjeto } from "../../demo/financeiro.js";
import { Field } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { arquivoComprovanteValido } from "./modelo.js";

function NovoLancamentoModal({ projetos, contasFinanceiras, categorias: categoriasPorTipo = CATEGORIAS_DEMO, projetoInicial, onProjetoEscolhido, onCancel, onCreate }) {
  const [f, setF] = useState({
    tipo: "saida", status: "Pago", descricao: "", valor: "", rubrica: "",
    dataISO: dataLocalISO(), vencimentoISO: "", projetoId: projetoInicial ? String(projetoInicial.id) : "",
    fonteRecurso: "", contaFinanceiraId: "", contato: "", formaPagamento: "", observacoes: "", comprovante: null,
  });
  const [erro, setErro] = useState(false);
  useEffect(() => { onProjetoEscolhido?.(f.projetoId); }, [f.projetoId, onProjetoEscolhido]);
  const [erroArquivo, setErroArquivo] = useState("");
  const valorNum = Number(String(f.valor).replace(",", "."));
  const pendente = ["A pagar", "A receber"].includes(f.status);
  const categorias = categoriasPorTipo[f.tipo] ?? [];
  const dataLancamento = pendente ? f.vencimentoISO : f.dataISO;
  const contasDisponiveis = contasDoProjeto(contasFinanceiras, f.projetoId);
  const contaValida = contasDisponiveis.some((conta) => String(conta.id) === String(f.contaFinanceiraId));
  const rotuloForma = f.tipo === "saida" ? (pendente ? "Forma de pagamento prevista" : "Forma de pagamento") : (pendente ? "Forma de recebimento prevista" : "Forma de recebimento");

  function submit() {
    if (!Number.isFinite(valorNum) || valorNum <= 0 || !f.rubrica || !dataLancamento || !f.projetoId || (f.tipo === "entrada" && !f.fonteRecurso) || !f.formaPagamento || !contaValida) { setErro(true); return; }
    onCreate({
      id: Date.now(), data: `${dataLancamento.slice(8, 10)}/${dataLancamento.slice(5, 7)}`,
      dataISO: dataLancamento, descricao: f.descricao.trim() || `${f.tipo === "saida" ? "Despesa" : "Entrada"} — ${f.rubrica}`,
      rubrica: f.rubrica, status: f.status, valor: f.tipo === "saida" ? -valorNum : valorNum,
      projetoId: Number(f.projetoId),
      vencimentoISO: pendente ? f.vencimentoISO : undefined,
      fonteRecurso: f.tipo === "entrada" ? f.fonteRecurso : null, contaFinanceiraId: Number(f.contaFinanceiraId), contato: f.contato.trim(),
      formaPagamento: f.formaPagamento,
      observacoes: f.observacoes.trim(), comprovante: f.comprovante,
    });
  }
  const set = (k) => (e) => { const value = e.target.value; setF((atual) => ({ ...atual, [k]: value })); };
  const mudarTipo = (tipo) => setF((atual) => ({ ...atual, tipo, status: tipo === "saida" ? "Pago" : "Recebido", rubrica: "", vencimentoISO: "", formaPagamento: "", fonteRecurso: "" }));

  return (
    <Modal title="Novo lançamento financeiro" onCancel={onCancel} onConfirm={submit} confirmLabel="Registrar lançamento" variant="primario" width={700}>
      <div className="financeiro-entry-form">
        <p className="financeiro-entry-intro">Registre uma movimentação realizada ou uma conta prevista para acompanhar o financeiro do MDCA.</p>
        <div className="financeiro-entry-type" role="group" aria-label="Tipo de lançamento">
          <button type="button" className={f.tipo === "saida" ? "active" : ""} aria-pressed={f.tipo === "saida"} onClick={() => mudarTipo("saida")}><ArrowUpRight size={17} /> Saída</button>
          <button type="button" className={f.tipo === "entrada" ? "active" : ""} aria-pressed={f.tipo === "entrada"} onClick={() => mudarTipo("entrada")}><ArrowDownRight size={17} /> Entrada</button>
        </div>

        <section className="financeiro-entry-section">
          <h4>Dados do lançamento</h4>
          <div className="financeiro-entry-grid">
            <Field label="Descrição" optional>
              <input className="mdca-focus" aria-label="Descrição do lançamento" style={inputStyle(false)} value={f.descricao} onChange={set("descricao")} placeholder={f.tipo === "saida" ? "Ex.: Materiais para oficina" : "Ex.: Doação para o projeto"} />
            </Field>
            <Field label="Valor (R$)" error={erro && !(valorNum > 0) ? "Informe um valor maior que zero." : undefined}>
              <input className="mdca-focus" aria-label="Valor do lançamento" inputMode="decimal" style={{ ...inputStyle(erro && !(valorNum > 0)), ...type.numerico }} value={f.valor} onChange={(e) => setF((atual) => ({ ...atual, valor: e.target.value.replace(/[^0-9,]/g, "") }))} placeholder="0,00" />
            </Field>
            <Field label="Categoria" error={erro && !f.rubrica ? "Selecione uma categoria." : undefined}>
              <select className="mdca-focus" aria-label="Categoria do lançamento" style={inputStyle(erro && !f.rubrica)} value={f.rubrica} onChange={set("rubrica")}>
                <option value="">Selecione a categoria</option>
                {categorias.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
              </select>
            </Field>
            <Field label="Projeto" error={erro && !f.projetoId ? "Selecione um projeto." : undefined}>
              <select className="mdca-focus" aria-label="Projeto do lançamento" style={inputStyle(erro && !f.projetoId)} value={f.projetoId} onChange={(e) => { const projetoId = e.target.value; setF((atual) => ({ ...atual, projetoId, contaFinanceiraId: "" })); }}>
                <option value="">Selecione um projeto</option>
                {projetos.filter((p) => (p.ativo !== false && p.status !== "Encerrado") || (projetoInicial && p.id === projetoInicial.id)).map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="financeiro-entry-section">
          <h4>Situação e datas</h4>
          <div className="financeiro-entry-status" role="group" aria-label="Situação do lançamento">
            {STATUS_CADASTRO[f.tipo].map((status) => <button key={status} type="button" className={f.status === status ? "active" : ""} aria-pressed={f.status === status} onClick={() => setF((atual) => ({ ...atual, status }))}>{status}</button>)}
          </div>
          <div className="financeiro-entry-grid">
            <Field label={pendente ? (f.tipo === "saida" ? "Data de vencimento" : "Data prevista de recebimento") : (f.tipo === "saida" ? "Data do pagamento" : "Data do recebimento")} error={erro && !dataLancamento ? "Informe a data." : undefined}>
              <input className="mdca-focus" aria-label={pendente ? "Data prevista do lançamento" : "Data efetiva do lançamento"} type="date" style={inputStyle(erro && !dataLancamento)} value={dataLancamento} onChange={set(pendente ? "vencimentoISO" : "dataISO")} onInput={set(pendente ? "vencimentoISO" : "dataISO")} />
            </Field>
            {f.tipo === "entrada" && <Field label="Fonte de recursos" error={erro && !f.fonteRecurso ? "Selecione a fonte de recursos." : undefined}>
              <select className="mdca-focus" aria-label="Fonte de recursos" style={inputStyle(erro && !f.fonteRecurso)} value={f.fonteRecurso} onChange={set("fonteRecurso")}>
                <option value="">Selecione a fonte</option>
                {FONTES_RECURSO.map((fonte) => <option key={fonte} value={fonte}>{fonte}</option>)}
              </select>
            </Field>}
            <Field label={f.tipo === "saida" ? "Conta de saída" : "Conta de entrada"} error={erro && !contaValida ? "Selecione uma conta vinculada ao projeto." : undefined}>
              <select className="mdca-focus" aria-label="Conta financeira do lançamento" style={inputStyle(erro && !contaValida)} value={f.contaFinanceiraId} onChange={set("contaFinanceiraId")}>
                <option value="">Selecione a conta</option>
                {contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
              </select>
            </Field>
            <Field label={rotuloForma} error={erro && !f.formaPagamento ? "Selecione a forma de pagamento ou recebimento." : undefined}>
              <select className="mdca-focus" aria-label="Forma de pagamento ou recebimento" style={inputStyle(erro && !f.formaPagamento)} value={f.formaPagamento} onChange={set("formaPagamento")}>
                <option value="">Selecione a forma</option>
                {FORMAS_PAGAMENTO.map((forma) => <option key={forma} value={forma}>{forma}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="financeiro-entry-section">
          <h4>Informações complementares</h4>
          <div className="financeiro-entry-grid">
            <Field label={f.tipo === "saida" ? "Fornecedor ou favorecido" : "Doador ou origem"} optional>
              <input className="mdca-focus" aria-label="Contato do lançamento" style={inputStyle(false)} value={f.contato} onChange={set("contato")} placeholder={f.tipo === "saida" ? "Nome de quem recebeu" : "Nome de quem contribuiu"} />
            </Field>
          </div>
          <Field label="Observações" optional>
            <textarea className="mdca-focus" aria-label="Observações do lançamento" rows={3} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical" }} value={f.observacoes} onChange={set("observacoes")} placeholder="Detalhes úteis para a prestação de contas" />
          </Field>
          <Field label="Comprovante" optional error={erroArquivo}>
            <input className="mdca-focus financeiro-entry-file" aria-label="Comprovante do lançamento" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (!arquivo) return;
              if (!arquivoComprovanteValido(arquivo)) { setErroArquivo("Escolha PDF, JPG ou PNG de até 10 MB."); setF((atual) => ({ ...atual, comprovante: null })); e.target.value = ""; return; }
              setErroArquivo(""); setF((atual) => ({ ...atual, comprovante: arquivo }));
            }} />
            <span className="financeiro-entry-help">PDF, JPG ou PNG, até 10 MB.</span>
          </Field>
        </section>
      </div>
    </Modal>
  );
}

export { NovoLancamentoModal };
