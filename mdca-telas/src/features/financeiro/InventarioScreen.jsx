import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Plus, Save } from "lucide-react";
import { cancelada, mensagemDeErro } from "../../api/cliente.js";
import { listarCategorias } from "../../api/financeiro.js";
import { baixarArquivoComprovanteItem, baixarItem, comprovanteDeItemValido, criarItem, editarItem, enviarComprovanteItem, listarItens, obterItem } from "../../api/itens.js";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { col, radius, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";

const STATUS = ["em_estoque", "em_uso", "em_manutencao", "baixado", "extraviado"];
const rotuloStatus = (status) => ({ em_estoque: "Em estoque", em_uso: "Em uso", em_manutencao: "Em manutenção", baixado: "Baixado", extraviado: "Extraviado" }[status] || status);
const formVazio = () => ({ tipo: "consumo", nome: "", descricao: "", categoriaId: "", projetoId: "", lancamentoId: "", quantidade: "1", valorUnitario: "", dataAquisicao: new Date().toISOString().slice(0, 10), status: "em_estoque", comprovante: null });

function FormItem({ item, projetos, lancamentos = [], categorias, gravando, erro, onCancel, onSave }) {
  const [form, setForm] = useState(() => item ? {
    tipo: item.tipo, nome: item.nome, descricao: item.descricao || "", categoriaId: String(item.categoriaId), projetoId: item.projetoId == null ? "" : String(item.projetoId),
    lancamentoId: item.lancamentoId == null ? "" : String(item.lancamentoId),
    quantidade: String(item.quantidade), valorUnitario: String(item.valorUnitario), dataAquisicao: item.dataAquisicao, status: item.status, comprovante: null,
  } : formVazio());
  const [erroArquivo, setErroArquivo] = useState("");
  const [erroForm, setErroForm] = useState(false);
  const valor = Number(String(form.valorUnitario).replace(",", "."));
  const quantidade = Number(form.quantidade);
  const total = Number.isFinite(valor) && Number.isFinite(quantidade) ? valor * quantidade : 0;
  const lancamentosDoEscopo = lancamentos.filter((l) => {
    if (!(Number(l.valor) < 0)) return false;
    return form.projetoId === "" ? l.projetoId == null : String(l.projetoId) === form.projetoId;
  });
  const set = (chave) => (e) => setForm((atual) => ({ ...atual, [chave]: e.target.value }));
  const mudarProjeto = (e) => {
    const projetoId = e.target.value;
    setForm((atual) => ({ ...atual, projetoId, lancamentoId: "" }));
  };
  const submit = () => {
    if (!form.nome.trim() || !form.categoriaId || !form.dataAquisicao || !Number.isInteger(quantidade) || quantidade < 1 || !Number.isFinite(valor) || valor < 0) { setErroForm(true); return; }
    onSave({
      tipo: form.tipo, nome: form.nome.trim(), descricao: form.descricao.trim(), categoriaId: Number(form.categoriaId),
      projetoId: form.projetoId ? Number(form.projetoId) : null,
      lancamentoId: form.lancamentoId ? Number(form.lancamentoId) : null,
      quantidade, valorUnitario: valor, dataAquisicao: form.dataAquisicao,
      status: form.status, comprovante: form.comprovante,
    });
  };
  return <Modal title={item ? "Editar item do inventário" : "Cadastrar item no inventário"} onCancel={onCancel} onConfirm={submit} confirmLabel={gravando ? "Salvando…" : "Salvar item"} confirmDisabled={gravando} variant="primario" width={700}>
    <div style={{ padding: `${sp.s2}px ${sp.s3}px`, borderRadius: radius.r2, background: col.secSoft, border: `1px solid ${col.n100}`, ...type.corpoCompacto, color: col.n700 }}>
      Este cadastro atualiza apenas o patrimônio e não altera o saldo das contas financeiras. Gastos de compra devem ser registrados na tela de Lançamentos e podem ser vinculados abaixo.
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: sp.s4 }}>
      <Field label="Tipo">
        <select aria-label="Tipo do item" className="mdca-focus" style={inputStyle(false)} value={form.tipo} onChange={set("tipo")}><option value="consumo">Consumo</option><option value="permanente">Bem permanente</option></select>
      </Field>
      <Field label="Nome" error={erroForm && !form.nome.trim() ? "Informe o nome do item." : undefined}>
        <input aria-label="Nome do item" className="mdca-focus" style={inputStyle(false)} value={form.nome} onChange={set("nome")} maxLength={200} />
      </Field>
      <Field label="Categoria" error={erroForm && !form.categoriaId ? "Selecione uma categoria." : undefined}>
        <select aria-label="Categoria do item" className="mdca-focus" style={inputStyle(false)} value={form.categoriaId} onChange={set("categoriaId")}><option value="">Selecione</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      </Field>
      <Field label="Projeto">
        <select aria-label="Projeto do item" className="mdca-focus" style={inputStyle(false)} value={form.projetoId} onChange={mudarProjeto}><option value="">Financeiro geral</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      </Field>
      <Field label="Lançamento vinculado" optional>
        <select aria-label="Lançamento vinculado" className="mdca-focus" style={inputStyle(false)} value={form.lancamentoId} onChange={set("lancamentoId")}>
          <option value="">Nenhum (doação ou acervo)</option>
          {lancamentosDoEscopo.map((l) => (
            <option key={l.id} value={l.id}>
              #{l.id} · {l.data || l.dataISO || "Sem data"} · {l.descricao} ({fmtBRL(Math.abs(l.valor))})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Quantidade" error={erroForm && (!Number.isInteger(quantidade) || quantidade < 1) ? "Use uma quantidade positiva." : undefined}>
        <input aria-label="Quantidade do item" type="number" min="1" step="1" className="mdca-focus" style={inputStyle(false)} value={form.quantidade} onChange={set("quantidade")} />
      </Field>
      <Field label="Valor unitário de aquisição (R$)" error={erroForm && (!Number.isFinite(valor) || valor < 0) ? "Informe um valor válido." : undefined}>
        <input aria-label="Valor unitário do item" inputMode="decimal" className="mdca-focus" style={inputStyle(false)} value={form.valorUnitario} onChange={set("valorUnitario")} />
      </Field>
      <Field label="Data de aquisição">
        <input aria-label="Data de aquisição" type="date" className="mdca-focus" style={inputStyle(false)} value={form.dataAquisicao} onChange={set("dataAquisicao")} />
      </Field>
      <Field label="Situação">
        <select aria-label="Situação do item" className="mdca-focus" style={inputStyle(false)} value={form.status} onChange={set("status")}>{STATUS.filter((s) => s !== "baixado").map((s) => <option key={s} value={s}>{rotuloStatus(s)}</option>)}</select>
      </Field>
      <Field label="Descrição" optional>
        <input aria-label="Descrição do item" className="mdca-focus" style={inputStyle(false)} value={form.descricao} onChange={set("descricao")} />
      </Field>
      {!item?.comprovante && <Field label="Comprovante" optional error={erroArquivo}>
        <input aria-label="Comprovante do item" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => {
          const arquivo = e.target.files?.[0]; if (!arquivo) return;
          if (!comprovanteDeItemValido(arquivo)) { setErroArquivo("Escolha PDF, JPG ou PNG de até 10 MB."); setForm((f) => ({ ...f, comprovante: null })); e.target.value = ""; return; }
          setErroArquivo(""); setForm((f) => ({ ...f, comprovante: arquivo }));
        }} />
      </Field>}
    </div>
    <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Valor total de aquisição: <strong>{fmtBRL(total)}</strong></p>
    {erro && <p role="alert" style={{ ...type.corpoCompacto, color: col.danger, margin: 0 }}>{mensagemDeErro(erro)}</p>}
  </Modal>;
}

function FormBaixa({ item, gravando, erro, onCancel, onSave }) {
  const [tipoBaixa, setTipoBaixa] = useState("descartado");
  const [motivoBaixa, setMotivoBaixa] = useState("");
  const [observacaoBaixa, setObservacaoBaixa] = useState("");
  const [validar, setValidar] = useState(false);
  const motivoLimpo = motivoBaixa.trim();
  const enviar = () => {
    setValidar(true);
    if (!motivoLimpo) return;
    onSave({ tipoBaixa, motivoBaixa: motivoLimpo, observacaoBaixa: observacaoBaixa.trim() || null });
  };
  return <Modal title={`Registrar baixa · ${item.nome}`} message="A baixa é permanente e mantém o item disponível no histórico." onCancel={onCancel} onConfirm={enviar} confirmLabel={gravando ? "Registrando…" : "Confirmar baixa"} confirmDisabled={gravando} variant="primario" width={560}>
    <Field label="Tipo da baixa">
      <select aria-label="Tipo da baixa" className="mdca-focus" style={inputStyle(false)} value={tipoBaixa} onChange={(e) => setTipoBaixa(e.target.value)}>
        <option value="descartado">Descartado</option><option value="doado">Doado</option><option value="perdido">Perdido</option><option value="quebrado">Quebrado</option><option value="outro">Outro</option>
      </select>
    </Field>
    <Field label="Motivo da baixa" error={validar && !motivoLimpo ? "Informe o motivo da baixa." : undefined}>
      <textarea aria-label="Motivo da baixa" className="mdca-focus" style={{ ...inputStyle(false), minHeight: 88, resize: "vertical" }} value={motivoBaixa} onChange={(e) => setMotivoBaixa(e.target.value)} maxLength={1000} />
    </Field>
    <Field label="Observação" optional>
      <textarea aria-label="Observação da baixa" className="mdca-focus" style={{ ...inputStyle(false), minHeight: 72, resize: "vertical" }} value={observacaoBaixa} onChange={(e) => setObservacaoBaixa(e.target.value)} maxLength={2000} />
    </Field>
    {erro && <p role="alert" style={{ ...type.corpoCompacto, color: col.danger, margin: 0 }}>{erro.status === 403 ? "Você não tem permissão para baixar este item." : mensagemDeErro(erro)}</p>}
  </Modal>;
}

/** Inventário de projeto, separado da lista de lançamentos. A API aplica o
 * escopo de autorização antes da paginação e do total filtrado. */
export function InventarioScreen({ projetos = [], lancamentos = [], podeLancar = false, podeAdministrar = false, onToast = () => {} }) {
  const [filtros, setFiltros] = useState({ categoriaId: "", projeto: "todos", status: "", busca: "" });
  const [categorias, setCategorias] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [restrito, setRestrito] = useState(false);
  const [form, setForm] = useState(null);
  const [itemBaixa, setItemBaixa] = useState(null);
  const [gravando, setGravando] = useState(false);
  const [gravandoBaixa, setGravandoBaixa] = useState(false);
  const consultaRef = useRef(0);

  const consultar = useCallback(async () => {
    const id = ++consultaRef.current; setCarregando(true); setErro(null); setDados(null);
    try {
      const resposta = await listarItens({ ...filtros, pagina, tamanho: 20 });
      if (id === consultaRef.current) { setDados(resposta); setRestrito(false); }
    } catch (e) {
      if (id !== consultaRef.current || cancelada(e)) return;
      setDados(null);
      if (e.status === 403) setRestrito(true); else setErro(e);
    } finally { if (id === consultaRef.current) setCarregando(false); }
  }, [filtros, pagina]);

  useEffect(() => {
    let ativo = true;
    listarCategorias(true).then((lista) => { if (ativo) setCategorias(lista.filter((c) => c.tipo === "item" && c.ativa)); }).catch(() => { if (ativo) setCategorias([]); });
    return () => { ativo = false; };
  }, []);
  useEffect(() => { consultar(); return () => { consultaRef.current += 1; }; }, [consultar]);

  const totalPaginas = dados ? Math.max(1, Math.ceil(dados.total / dados.tamanho)) : 1;
  async function salvarItem(dadosForm) {
    setGravando(true);
    try {
      const { comprovante, ...corpo } = dadosForm;
      let salvo = form.item ? await editarItem(form.item.id, corpo) : await criarItem(corpo);
      if (comprovante) salvo = await enviarComprovanteItem(salvo.id, comprovante);
      setForm(null); onToast("Item salvo."); await consultar();
    } catch (e) {
      if (e.status === 403) { setDados(null); setRestrito(true); setForm(null); }
      else setErro(e);
    } finally { setGravando(false); }
  }

  async function salvarBaixa(corpo) {
    setGravandoBaixa(true);
    try {
      await baixarItem(itemBaixa.id, corpo);
      setItemBaixa(null);
      onToast("Baixa registrada.");
      await consultar();
    } catch (e) {
      if (e.status === 403) setErro(e);
      else setErro(e);
    } finally { setGravandoBaixa(false); }
  }

  async function abrirComprovante(item) {
    try {
      // Busca novamente os metadados antes do arquivo: o comprovante continua
      // disponível depois de recarregar ou abrir a tela em outra sessão.
      const atual = await obterItem(item.id);
      if (!atual.comprovante) { onToast("Este item não tem comprovante."); return; }
      const blob = await baixarArquivoComprovanteItem(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = atual.comprovante.nome || `comprovante-item-${item.id}`; link.target = "_blank"; link.rel = "noopener"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (e.status === 403) { setDados(null); setRestrito(true); }
      else onToast(mensagemDeErro(e));
    }
  }

  if (restrito) return <section style={{ padding: sp.s5 }}><PageHeader title="Inventário" /><Card padding={sp.s4}><RestrictedState texto="Acesso negado ao inventário deste projeto. Os dados foram removidos da tela." /></Card></section>;
  return <section style={{ display: "grid", gap: sp.s4, padding: sp.s5 }}>
    <PageHeader title="Inventário" subtitle="Itens, quantidades e valores de aquisição por projeto.">
      {podeLancar && <Button icon={Plus} onClick={() => setForm({ item: null })}>Cadastrar item</Button>}
    </PageHeader>
    <Card padding={sp.s4}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: sp.s3 }}>
        <Field label="Buscar"><input aria-label="Buscar item" className="mdca-focus" style={inputStyle(false)} value={filtros.busca} onChange={(e) => { setPagina(1); setFiltros((f) => ({ ...f, busca: e.target.value })); }} placeholder="Nome, descrição ou patrimônio" /></Field>
        <Field label="Categoria"><select aria-label="Filtrar por categoria" className="mdca-focus" style={inputStyle(false)} value={filtros.categoriaId} onChange={(e) => { setPagina(1); setFiltros((f) => ({ ...f, categoriaId: e.target.value })); }}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Projeto"><select aria-label="Filtrar por projeto" className="mdca-focus" style={inputStyle(false)} value={filtros.projeto} onChange={(e) => { setPagina(1); setFiltros((f) => ({ ...f, projeto: e.target.value })); }}><option value="todos">Todos autorizados</option><option value="geral">Financeiro geral</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Field>
        <Field label="Situação"><select aria-label="Filtrar por situação" className="mdca-focus" style={inputStyle(false)} value={filtros.status} onChange={(e) => { setPagina(1); setFiltros((f) => ({ ...f, status: e.target.value })); }}><option value="">Todas</option>{STATUS.map((s) => <option key={s} value={s}>{rotuloStatus(s)}</option>)}</select></Field>
      </div>
    </Card>
    {carregando && <p role="status">Carregando itens…</p>}
    {erro && <ErrorBanner message={`Não foi possível carregar ou salvar o inventário: ${mensagemDeErro(erro)}`} onRetry={consultar} />}
    {dados && <Card>
      <div style={{ overflowX: "auto" }}><table aria-label="Itens do inventário" style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
        <thead><tr style={{ borderBottom: `1px solid ${col.n100}` }}>{["Item", "Categoria", "Projeto", "Situação", "Qtd.", "Valor de aquisição", "Lançamento", "Histórico da baixa", "Comprovante", "Ações"].map((h) => <th key={h} style={{ padding: "10px 12px", textAlign: "left", ...type.rotulo, color: col.n500 }}>{h}</th>)}</tr></thead>
        <tbody>{dados.itens.map((item) => <tr key={item.id} style={{ borderTop: `1px solid ${col.n100}` }}>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{item.nome}</td>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{item.categoria}</td>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{projetos.find((p) => p.id === item.projetoId)?.nome || (item.projetoId == null ? "Financeiro geral" : "Projeto autorizado")}</td>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{rotuloStatus(item.status)}</td>
          <td style={{ padding: "10px 12px", ...type.numerico }}>{item.quantidade}</td>
          <td style={{ padding: "10px 12px", ...type.numerico }}>{fmtBRL(item.valorTotal)}</td>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto, color: col.n600 }}>{item.lancamentoId ? `Lançamento #${item.lancamentoId}` : "—"}</td>
          <td style={{ padding: "10px 12px", ...type.corpoCompacto, minWidth: 220 }}>
            {item.status === "baixado" ? <div>
              <div><strong>{item.tipoBaixa || "Baixa"}</strong>{item.dataBaixa ? ` · ${item.dataBaixa.split("-").reverse().join("/")}` : ""}</div>
              <div>Motivo: {item.motivoBaixa || "—"}</div>
              <div>Observação: {item.observacaoBaixa || "—"}</div>
            </div> : "—"}
          </td>
          <td style={{ padding: "10px 12px" }}>{item.comprovante && <Button small variant="secundario" icon={Download} onClick={() => abrirComprovante(item)}>Abrir</Button>}</td>
          <td style={{ padding: "10px 12px", display: "flex", gap: 6 }}>{podeLancar && <Button small variant="secundario" icon={Save} onClick={() => setForm({ item })}>Editar</Button>}{podeAdministrar && item.status !== "baixado" && <Button small variant="secundario" onClick={() => { setErro(null); setItemBaixa(item); }}>Dar baixa</Button>}</td>
        </tr>)}</tbody>
      </table></div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3, padding: `${sp.s3}px ${sp.s4}px`, borderTop: `1px solid ${col.n100}` }}>
        <span style={{ ...type.corpoCompacto, color: col.n600 }}>{dados.total} itens · Total filtrado {fmtBRL(dados.valorTotalFiltrado)}</span>
        <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}><Button small variant="secundario" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button><span aria-label="Página atual" style={type.legenda}>{pagina} de {totalPaginas}</span><Button small variant="secundario" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>Próxima</Button></div>
      </div>
    </Card>}
    {form && <FormItem item={form.item} projetos={projetos} lancamentos={lancamentos} categorias={categorias} gravando={gravando} erro={erro} onCancel={() => !gravando && setForm(null)} onSave={salvarItem} />}
    {itemBaixa && <FormBaixa item={itemBaixa} gravando={gravandoBaixa} erro={erro} onCancel={() => !gravandoBaixa && setItemBaixa(null)} onSave={salvarBaixa} />}
  </section>;
}

