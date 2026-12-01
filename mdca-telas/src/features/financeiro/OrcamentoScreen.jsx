import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { cancelada, mensagemDeErro } from "../../api/cliente.js";
import { listarCategorias } from "../../api/financeiro.js";
import { buscarOrcamentos, criarOrcamento, editarOrcamento, listarLancamentosOrcamento } from "../../api/orcamento.js";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { col, sp, type } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";

const moeda = (valor) => valor == null ? "—" : fmtBRL(valor);
const estados = { normal: "Dentro do limite", excedido: "Limite excedido", sem_orcamento: "Sem orçamento", sem_movimento: "Sem movimento", legado: "Limite geral legado" };

function ModalLimite({ linha, projetoId, exercicio, categorias, onCancel, onSave, erro, gravando }) {
  const [categoriaId, setCategoriaId] = useState(linha?.categoriaId ? String(linha.categoriaId) : "");
  const [limite, setLimite] = useState(linha?.limite == null ? "" : String(linha.limite));
  const [validado, setValidado] = useState(false);
  const numero = Number(String(limite).replace(",", "."));
  const salvavel = categoriaId && Number.isFinite(numero) && numero >= 0;
  return <Modal title={linha ? "Editar limite anual" : "Novo limite anual"} onCancel={onCancel} onConfirm={() => { if (!salvavel) { setValidado(true); return; } onSave({ categoriaId: Number(categoriaId), valorPrevisto: numero, projetoId: Number(projetoId), exercicio: Number(exercicio) }, linha); }} confirmLabel={gravando ? "Salvando…" : "Salvar limite"} confirmDisabled={gravando} variant="primario">
    <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Projeto · exercício {exercicio}</p>
    <Field label="Categoria de saída" error={validado && !categoriaId ? "Selecione uma categoria." : undefined}>
      <select aria-label="Categoria de orçamento" className="mdca-focus" style={inputStyle(false)} disabled={!!linha} value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}><option value="">Selecione</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
    </Field>
    <Field label="Limite anual (R$)" error={validado && (!Number.isFinite(numero) || numero < 0) ? "Informe um limite igual ou maior que zero." : undefined}>
      <input aria-label="Valor do limite anual" inputMode="decimal" className="mdca-focus" style={inputStyle(false)} value={limite} onChange={(e) => setLimite(e.target.value)} />
    </Field>
    {erro && <p role="alert" style={{ ...type.corpoCompacto, color: col.danger, margin: 0 }}>{mensagemDeErro(erro)}</p>}
  </Modal>;
}

function ModalDetalhe({ linha, onClose }) {
  const [itens, setItens] = useState([]);
  const [estado, setEstado] = useState("carregando");
  useEffect(() => {
    let ativo = true;
    async function carregar() {
      try {
        const lancamentos = await listarLancamentosOrcamento({ projetoId: linha.projetoId, categoria: linha.categoria, exercicio: linha.exercicio });
        if (ativo) { setItens(lancamentos); setEstado("ok"); }
      } catch (e) { if (ativo) setEstado(e.status === 403 ? "restrito" : "erro"); }
    }
    carregar();
    return () => { ativo = false; };
  }, [linha]);
  const total = itens.reduce((s, i) => s + Math.abs(Number(i.valor)), 0);
  return <Modal title={`${linha.categoria || "Orçamento geral"} · ${linha.exercicio}`} onCancel={onClose} confirmLabel="Fechar" variant="secundario" onConfirm={onClose}>
    <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Lançamentos elegíveis: {moeda(total)} · consumo do orçamento: {moeda(linha.consumo)}</p>
    {estado === "carregando" && <p role="status">Carregando lançamentos…</p>}
    {estado === "restrito" && <RestrictedState texto="Acesso negado ao detalhe. Os dados não foram carregados." />}
    {estado === "erro" && <p role="alert">Não foi possível carregar o detalhe do orçamento.</p>}
    {estado === "ok" && <div style={{ maxHeight: 360, overflow: "auto" }}><table aria-label="Lançamentos do orçamento" style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr style={{ borderBottom: `1px solid ${col.n100}` }}>{["Data", "Descrição", "Situação", "Valor"].map((t) => <th key={t} style={{ textAlign: t === "Valor" ? "right" : "left", padding: "10px 12px", ...type.rotulo, color: col.n500 }}>{t}</th>)}</tr></thead><tbody>{itens.map((i) => <tr key={i.id} style={{ borderTop: `1px solid ${col.n100}` }}><td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{i.dataISO}</td><td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{i.descricao}</td><td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{i.status}</td><td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico }}>{moeda(Math.abs(i.valor))}</td></tr>)}</tbody></table></div>}
  </Modal>;
}

/** Visão anual e comparativa por projeto/categoria. */
export function OrcamentoScreen({ projetos = [], podeEditar = false, onToast = () => {} }) {
  const anoAtual = new Date().getFullYear();
  const [exercicio, setExercicio] = useState(String(anoAtual));
  const [projetoId, setProjetoId] = useState(projetos[0]?.id ? String(projetos[0].id) : "");
  const [categorias, setCategorias] = useState([]);
  const [linhas, setLinhas] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [restrito, setRestrito] = useState(false);
  const [form, setForm] = useState(null);
  const [detalhe, setDetalhe] = useState(null);
  const [gravando, setGravando] = useState(false);
  const seq = useRef(0);

  const consultar = useCallback(async () => {
    const atual = ++seq.current;
    setCarregando(true); setErro(null); setLinhas(null);
    try {
      const lista = await buscarOrcamentos({ exercicio: Number(exercicio), projeto: projetoId || undefined });
      if (atual === seq.current) { setLinhas(Array.isArray(lista) ? lista : (lista.itens || [])); setRestrito(false); }
    } catch (e) {
      if (atual !== seq.current || cancelada(e)) return;
      setLinhas(null); if (e.status === 403) setRestrito(true); else setErro(e);
    } finally { if (atual === seq.current) setCarregando(false); }
  }, [exercicio, projetoId]);
  useEffect(() => {
    let ativo = true;
    listarCategorias(true).then((lista) => { if (ativo) setCategorias(lista.filter((c) => c.tipo === "saida" && c.ativa)); }).catch(() => { if (ativo) setCategorias([]); });
    return () => { ativo = false; };
  }, []);
  useEffect(() => { consultar(); return () => { seq.current += 1; }; }, [consultar]);

  async function salvar(corpo, linha) {
    setGravando(true); setErro(null);
    try {
      if (linha?.id) await editarOrcamento(linha.id, { valorPrevisto: corpo.valorPrevisto });
      else await criarOrcamento(corpo);
      setForm(null); onToast("Limite orçamentário salvo."); await consultar();
    } catch (e) { if (e.status === 403) { setLinhas(null); setRestrito(true); setForm(null); } else setErro(e); }
    finally { setGravando(false); }
  }
  const totalLimites = useMemo(() => (linhas || []).reduce((s, i) => s + Number(i.limite || 0), 0), [linhas]);
  const totalConsumo = useMemo(() => (linhas || []).reduce((s, i) => s + Number(i.consumo || 0), 0), [linhas]);
  if (restrito) return <section style={{ padding: sp.s5 }}><PageHeader title="Orçamento anual" /><Card padding={sp.s4}><RestrictedState texto="Acesso negado ao orçamento deste projeto. Os dados anteriores foram removidos da tela." /></Card></section>;
  return <section style={{ display: "grid", gap: sp.s4, padding: sp.s5 }}>
    <PageHeader title="Orçamento anual" subtitle="Limites e consumo por projeto e categoria, no exercício civil.">
      {podeEditar && (
        <Button
          icon={Plus}
          disabled={!projetoId}
          title={!projetoId ? "Selecione um projeto específico para cadastrar um novo limite." : undefined}
          onClick={() => setForm({ linha: null })}
        >
          Novo limite
        </Button>
      )}
    </PageHeader>
    <Card padding={sp.s4}><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,260px))", gap: sp.s3 }}>
      <Field label="Projeto"><select aria-label="Projeto do orçamento" className="mdca-focus" style={inputStyle(false)} value={projetoId} onChange={(e) => setProjetoId(e.target.value)}><option value="">Todos os projetos autorizados</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Field>
      <Field label="Exercício civil"><select aria-label="Exercício do orçamento" className="mdca-focus" style={inputStyle(false)} value={exercicio} onChange={(e) => setExercicio(e.target.value)}>{Array.from({ length: 7 }, (_, i) => anoAtual - 3 + i).map((ano) => <option key={ano} value={ano}>{ano}</option>)}</select></Field>
    </div></Card>
    {carregando && <p role="status">Carregando orçamento…</p>}
    {erro && <ErrorBanner message={`Não foi possível carregar ou salvar o orçamento: ${mensagemDeErro(erro)}`} onRetry={consultar} />}
    {linhas && <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Limites do exercício" value={moeda(totalLimites)} />
        <IndicatorCard label="Consumo elegível" value={moeda(totalConsumo)} />
      </div>
      <Card><div style={{ overflowX: "auto" }}><table aria-label="Orçamento por categoria" style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}><thead><tr style={{ borderBottom: `1px solid ${col.n100}` }}>{["Projeto", "Categoria", "Limite", "Consumo", "Saldo", "Situação", "Ações"].map((t) => <th key={t} style={{ padding: "10px 12px", textAlign: ["Limite", "Consumo", "Saldo"].includes(t) ? "right" : "left", ...type.rotulo, color: col.n500 }}>{t}</th>)}</tr></thead><tbody>{linhas.map((linha, i) => <tr key={linha.id || `${linha.projetoId}-${linha.categoriaId}-${i}`} style={{ borderTop: `1px solid ${col.n100}` }}>
        <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{linha.projeto || projetos.find((p) => p.id === linha.projetoId)?.nome || "Projeto autorizado"}</td>
        <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{linha.categoria || (linha.legado ? "Total geral legado" : "Categoria")}</td>
        <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico }}>{moeda(linha.limite)}</td>
        <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico }}>{moeda(linha.consumo)}</td>
        <td style={{ padding: "10px 12px", textAlign: "right", ...type.numerico, color: linha.saldoDisponivel != null && linha.saldoDisponivel < 0 ? col.danger : col.n900 }}>{linha.saldoDisponivel == null ? "—" : moeda(linha.saldoDisponivel)}</td>
        <td style={{ padding: "10px 12px", ...type.corpoCompacto }}>{estados[linha.estado] || linha.estado}</td>
        <td style={{ padding: "10px 12px", display: "flex", gap: 8 }}>{linha.categoriaId && <Button small variant="secundario" icon={ExternalLink} onClick={() => setDetalhe(linha)}>Detalhar</Button>}{podeEditar && linha.categoriaId && <Button small variant="secundario" onClick={() => setForm({ linha })}>Editar limite</Button>}</td>
      </tr>)}</tbody></table></div>
      {!linhas.length && <p style={{ padding: sp.s4, ...type.corpoCompacto, color: col.n600 }}>Sem limites ou movimento para este exercício.</p>}
      </Card>
    </>}
    {form && <ModalLimite linha={form.linha} projetoId={projetoId} exercicio={exercicio} categorias={categorias} erro={erro} gravando={gravando} onCancel={() => !gravando && setForm(null)} onSave={salvar} />}
    {detalhe && <ModalDetalhe linha={detalhe} onClose={() => setDetalhe(null)} />}
  </section>;
}

export function AlertaExcessoOrcamento({ avaliacao, onCancel, onConfirm, gravando = false }) {
  if (!avaliacao?.excede || !avaliacao?.requerConfirmacao) return null;
  return <Modal title="Lançamento acima do orçamento" message={`O limite é ${moeda(avaliacao.limite)} e o consumo atual é ${moeda(avaliacao.consumoAtual)}. Este gasto excede o saldo em ${moeda(avaliacao.excedente)}. Confirme se deseja registrar o excedente.`} confirmLabel={gravando ? "Registrando…" : "Confirmar gasto excedente"} confirmDisabled={gravando} variant="primario" onCancel={onCancel} onConfirm={onConfirm} />;
}

