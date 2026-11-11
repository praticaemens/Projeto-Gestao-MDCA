import { useState, useMemo, useEffect } from "react";
import { col, fx, type, sp, radius } from "../../design/tokens.js";
import { MESES, isoDe, brDeIso } from "../../lib/datas.js";
import { Button, Field, PageHeader, Card } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { eventosAniversario, chaveFiltro, FILTRO_ANIV_CRIANCAS, FILTRO_ANIV_FUNCIONARIOS } from "./modelo.js";
import { ChevronRight, Plus, Cake } from "lucide-react";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const COR_EVENTO = {
  evento: { bg: col.g100, text: col.g800, label: "Evento" },
  atendimento: { bg: col.infoBg, text: col.info, label: "Atendimento" },
  lancamento: { bg: col.warningBg, text: col.warning, label: "Lançamento" },
  aniversarioCrianca: { bg: col.rosaBg, text: col.rosa, label: "Aniversário de criança" },
  aniversarioFuncionario: { bg: col.violetaBg, text: col.violeta, label: "Aniversário de funcionário" },
};

export function MarcarCalendarioVisto({ assinatura, onVisto }) {
  useEffect(() => { if (assinatura) onVisto(assinatura); }, [assinatura]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ItemChecklist({ checked, onChange, label, cor }) {
  return (
    <label className="mdca-option" style={{ display: "flex", alignItems: "center", gap: sp.s2, cursor: "pointer", padding: "6px 8px", borderRadius: radius.r2, ...type.corpoCompacto, color: col.n700 }}>
      <input type="checkbox" checked={checked} onChange={onChange} style={{ accentColor: col.g600, width: 16, height: 16, flexShrink: 0, margin: 0 }} />
      {cor && <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: cor.bg, border: `1px solid ${cor.text}`, flexShrink: 0 }} />}
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    </label>
  );
}

export function CalendarioScreen({ eventos, projetos, criancas, pessoas, ocultos, onMudarOcultos, onNovo }) {
  const hojeIso = isoDe(new Date());
  const [ref, setRef] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selecionado, setSelecionado] = useState(hojeIso);
  const nomeProjeto = (id) => projetos.find((p) => p.id === id)?.nome || "—";

  const inicio = new Date(ref.getFullYear(), ref.getMonth(), 1 - ref.getDay());
  const celulas = Array.from({ length: 42 }, (_, i) => new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i));
  const anoPrimeiro = Number(isoDe(celulas[0]).slice(0, 4));
  const anoUltimo = Number(isoDe(celulas[41]).slice(0, 4));

  const porDia = useMemo(() => {
    const anos = anoPrimeiro === anoUltimo ? [anoPrimeiro] : [anoPrimeiro, anoUltimo];
    const todos = [...eventos, ...eventosAniversario(criancas, pessoas, anos)].filter((e) => !ocultos.includes(chaveFiltro(e)));
    const mapa = {};
    todos.forEach((e) => { (mapa[e.data] = mapa[e.data] || []).push(e); });
    return mapa;
  }, [eventos, criancas, pessoas, ocultos, anoPrimeiro, anoUltimo]);

  const mover = (n) => setRef((r) => new Date(r.getFullYear(), r.getMonth() + n, 1));
  const doDia = porDia[selecionado] || [];
  const setaStyle = { background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };

  const todasChaves = [...projetos.map((p) => `projeto:${p.id}`), FILTRO_ANIV_CRIANCAS, FILTRO_ANIV_FUNCIONARIOS];
  const alternar = (chave) => onMudarOcultos(ocultos.includes(chave) ? ocultos.filter((x) => x !== chave) : [...ocultos, chave]);
  const todosMarcados = todasChaves.every((k) => !ocultos.includes(k));
  const nenhumMarcado = todasChaves.every((k) => ocultos.includes(k));
  const ehAniversario = (e) => e.tipo === "aniversarioCrianca" || e.tipo === "aniversarioFuncionario";
  const complemento = (e) => e.detalhe || (e.projetoId != null ? nomeProjeto(e.projetoId) : null);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Calendário" />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
        <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
          <button className="mdca-focus" aria-label="Mês anterior" onClick={() => mover(-1)} style={setaStyle}><ChevronRight size={16} color={col.n700} style={{ transform: "rotate(180deg)" }} /></button>
          <button className="mdca-focus" aria-label="Próximo mês" onClick={() => mover(1)} style={setaStyle}><ChevronRight size={16} color={col.n700} /></button>
          <h2 style={{ ...type.t2, color: col.n900, margin: `0 ${sp.s3}px` }}>{MESES[ref.getMonth()]} {ref.getFullYear()}</h2>
          <Button small variant="secundario" onClick={() => { const d = new Date(); setRef(new Date(d.getFullYear(), d.getMonth(), 1)); setSelecionado(hojeIso); }}>Hoje</Button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: sp.s4, flexWrap: "wrap" }}>
          {Object.values(COR_EVENTO).map((c2) => (
            <span key={c2.label} style={{ display: "flex", alignItems: "center", gap: 6, ...type.legenda, color: col.n600 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: c2.bg, border: `1px solid ${c2.text}` }} /> {c2.label}
            </span>
          ))}
          {onNovo && <Button variant="primario" icon={Plus} onClick={onNovo}>Novo evento</Button>}
        </div>
      </div>

      <div style={{ display: "flex", gap: sp.s4, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <div style={{ border: `1px solid ${col.n100}`, borderRadius: radius.r3, overflow: "hidden", background: col.n0 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", background: col.sec }}>
              {DIAS_SEMANA.map((d) => <div key={d} style={{ padding: "8px 10px", ...type.rotulo, color: col.n600 }}>{d}</div>)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
              {celulas.map((d, i) => {
                const iso = isoDe(d);
                const dentro = d.getMonth() === ref.getMonth();
                const lista = porDia[iso] || [];
                const ativo = iso === selecionado;
                return (
                  <button
                    key={iso} className="mdca-focus" onClick={() => setSelecionado(iso)}
                    style={{ minHeight: 92, textAlign: "left", padding: 6, border: "none", borderTop: i >= 7 ? `1px solid ${col.n100}` : "none", borderLeft: i % 7 ? `1px solid ${col.n100}` : "none", cursor: "pointer", background: ativo ? col.g50 : dentro ? col.n0 : col.n25, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}
                  >
                    <span style={{ ...type.corpoCompacto, fontWeight: iso === hojeIso ? 700 : 400, color: iso === hojeIso ? fx.branco : dentro ? col.n900 : col.n400, background: iso === hojeIso ? col.g600 : "transparent", borderRadius: radius.pill, width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center" }}>{d.getDate()}</span>
                    {lista.slice(0, 2).map((e) => (
                      <span key={e.id} style={{ ...type.legenda, display: "flex", alignItems: "center", gap: 3, background: COR_EVENTO[e.tipo].bg, color: COR_EVENTO[e.tipo].text, borderRadius: radius.r1, padding: "1px 5px", overflow: "hidden", width: "100%" }}>
                        {ehAniversario(e) && <Cake size={11} style={{ flexShrink: 0 }} />}
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{e.rotulo ?? e.titulo}</span>
                      </span>
                    ))}
                    {lista.length > 2 && <span style={{ ...type.legenda, color: col.n500 }}>+{lista.length - 2} mais</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <Card padding={sp.s4}>
            <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>{brDeIso(selecionado)}</h3>
            {doDia.length === 0 ? (
              <span style={{ ...type.corpoCompacto, color: col.n500 }}>Nenhum evento neste dia.</span>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
                {doDia.map((e) => (
                  <div key={e.id} style={{ display: "flex", alignItems: "center", gap: sp.s3, flexWrap: "wrap" }}>
                    <span style={{ ...type.legenda, display: "inline-flex", alignItems: "center", gap: 4, background: COR_EVENTO[e.tipo].bg, color: COR_EVENTO[e.tipo].text, borderRadius: radius.pill, padding: "2px 10px" }}>
                      {ehAniversario(e) && <Cake size={12} />}{COR_EVENTO[e.tipo].label}
                    </span>
                    <span style={{ ...type.corpoCompacto, color: col.n900 }}>{e.titulo}</span>
                    {complemento(e) && <span style={{ ...type.legenda, color: col.n500 }}>· {complemento(e)}</span>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <aside aria-label="Filtros do calendário" style={{ flex: "0 0 260px", maxWidth: "100%" }}>
          <Card padding={sp.s4}>
            <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Exibir no calendário</h3>
            <div style={{ display: "flex", gap: sp.s2, marginBottom: sp.s3 }}>
              <Button small variant="terciario" onClick={() => onMudarOcultos([])} disabled={todosMarcados}>Marcar todos</Button>
              <Button small variant="secundario" onClick={() => onMudarOcultos(todasChaves)} disabled={nenhumMarcado}>Limpar</Button>
            </div>
            <div style={{ ...type.rotulo, color: col.n500, padding: "0 8px", margin: `${sp.s2}px 0 ${sp.s1}px` }}>Projetos</div>
            {projetos.length === 0 && <span style={{ ...type.legenda, color: col.n500, padding: "0 8px" }}>Nenhum projeto disponível.</span>}
            {projetos.map((p) => (
              <ItemChecklist key={p.id} label={p.nome} checked={!ocultos.includes(`projeto:${p.id}`)} onChange={() => alternar(`projeto:${p.id}`)} />
            ))}
            <div style={{ ...type.rotulo, color: col.n500, padding: "0 8px", margin: `${sp.s4}px 0 ${sp.s1}px` }}>Aniversários</div>
            <ItemChecklist label="Aniversário das crianças" cor={COR_EVENTO.aniversarioCrianca} checked={!ocultos.includes(FILTRO_ANIV_CRIANCAS)} onChange={() => alternar(FILTRO_ANIV_CRIANCAS)} />
            <ItemChecklist label="Aniversário dos funcionários" cor={COR_EVENTO.aniversarioFuncionario} checked={!ocultos.includes(FILTRO_ANIV_FUNCIONARIOS)} onChange={() => alternar(FILTRO_ANIV_FUNCIONARIOS)} />
            <p style={{ ...type.legenda, color: col.n500, margin: `${sp.s4}px 0 0` }}>Atendimentos e lançamentos aparecem junto com o projeto a que pertencem.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export function NovoEventoModal({ projetos, onCancel, onCreate }) {
  const [titulo, setTitulo] = useState("");
  const [dataEv, setDataEv] = useState(isoDe(new Date()));
  const [projetoId, setProjetoId] = useState(projetos[0] ? String(projetos[0].id) : "");
  const [erro, setErro] = useState(false);
  function submit() {
    if (!titulo.trim() || !dataEv || !projetoId) { setErro(true); return; }
    onCreate({ id: Date.now(), data: dataEv, titulo: titulo.trim(), projetoId: Number(projetoId), tipo: "evento" });
  }
  return (
    <Modal title="Novo evento" onCancel={onCancel} onConfirm={submit} confirmLabel="Criar evento" variant="primario">
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Título" error={erro && !titulo.trim() ? "Informe o título." : undefined}>
          <input className="mdca-focus" autoFocus style={inputStyle(erro && !titulo.trim())} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Data" error={erro && !dataEv ? "Informe a data." : undefined}>
            <input className="mdca-focus" type="date" style={inputStyle(erro && !dataEv)} value={dataEv} onChange={(e) => setDataEv(e.target.value)} />
          </Field>
          <Field label="Projeto" error={erro && !projetoId ? "Selecione o projeto." : undefined}>
            <select className="mdca-focus" style={inputStyle(erro && !projetoId)} value={projetoId} onChange={(e) => setProjetoId(e.target.value)}>
              {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}
