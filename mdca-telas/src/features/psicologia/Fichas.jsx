import { useState } from "react";
import { FICHAS } from "./fichas.js";

/* Fichas com tela propria nao aparecem no catalogo generico: abrir a mesma
   ficha por dois caminhos diferentes, com fluxos diferentes, confunde mais do
   que ajuda. `FICHAS` continua inteira para resolver o modelo de um registro
   ja salvo. */
const COM_TELA_PROPRIA = new Set(["anamnese"]);
const CATALOGO = FICHAS.filter((m) => !COM_TELA_PROPRIA.has(m.key));
import { col, type, sp, radius } from "../../design/tokens.js";
import { idadeDe } from "../../lib/idade.js";
import { Button, Field, PageHeader, Card } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { PERFIS } from "../../components/status.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { FileText, Plus, AlertCircle, CheckCircle2 } from "lucide-react";

const LARGURA_CAMPO = {
  inteira: "1 1 100%",
  metade: "1 1 calc(50% - 8px)",
  terco: "1 1 calc(33% - 11px)",
};

export function CampoFicha({ campo, valor, onChange }) {
  const flex = LARGURA_CAMPO[campo.w] || LARGURA_CAMPO.metade;
  /* `aria-label` repetindo o rotulo visivel nao e redundancia a toa: o
     `Field` desenha o `<label>` como IRMAO do controle, sem `htmlFor`, entao
     nao ha associacao nenhuma — leitor de tela anuncia "campo de texto, em
     branco" em formulario de sessenta campos. O conserto de raiz e no
     `Field`, que e compartilhado; aqui resolve onde mais pesa. */
  const envolver = (conteudo) => (
    <div style={{ flex, minWidth: 180, display: "flex" }}>
      <Field label={campo.label}>{conteudo}</Field>
    </div>
  );
  if (campo.tipo === "area") {
    return envolver(<textarea className="mdca-focus" aria-label={campo.label} rows={campo.linhas} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical", fontFamily: "inherit" }} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />);
  }
  if (campo.tipo === "selecao") {
    return envolver(
      <select className="mdca-focus" aria-label={campo.label} style={inputStyle(false)} value={valor ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecione</option>
        {campo.opcoes.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  }
  if (campo.tipo === "opcao") {
    return envolver(
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", paddingTop: 4 }}>
        {campo.opcoes.map((o) => (
          <label key={o} style={{ display: "flex", alignItems: "center", gap: 6, ...type.corpoCompacto, color: col.n800, cursor: "pointer" }}>
            <input type="radio" name={campo.k} checked={valor === o} onChange={() => onChange(o)} style={{ accentColor: col.g600 }} /> {o}
          </label>
        ))}
      </div>
    );
  }
  if (campo.tipo === "multi") {
    const atual = valor || [];
    const alternar = (o) => onChange(atual.includes(o) ? atual.filter((x) => x !== o) : [...atual, o]);
    return envolver(
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", paddingTop: 4 }}>
        {campo.opcoes.map((o) => (
          <label key={o} style={{ display: "flex", alignItems: "center", gap: 6, ...type.corpoCompacto, color: col.n800, cursor: "pointer" }}>
            <input type="checkbox" checked={atual.includes(o)} onChange={() => alternar(o)} style={{ accentColor: col.g600 }} /> {o}
          </label>
        ))}
      </div>
    );
  }
  if (campo.tipo === "grade") {
    const atual = valor || {};
    return envolver(
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", ...type.corpoCompacto }}>
          <thead>
            <tr>
              <th />
              {campo.colunas.map((c2) => <th key={c2} style={{ padding: 6, color: col.n600, fontWeight: 500, textAlign: "left" }}>{c2}</th>)}
            </tr>
          </thead>
          <tbody>
            {campo.linhas.map((l) => (
              <tr key={l}>
                <td style={{ padding: 6, color: col.n600 }}>{l}</td>
                {campo.colunas.map((c2) => (
                  <td key={c2} style={{ padding: 4 }}>
                    <input className="mdca-focus" aria-label={`${l} ${c2}`} style={{ ...inputStyle(false), height: 34, minWidth: 90 }} value={atual[`${l}|${c2}`] ?? ""} onChange={(e) => onChange({ ...atual, [`${l}|${c2}`]: e.target.value })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const tipoInput = campo.tipo === "data" ? "date" : campo.tipo === "numero" ? "number" : "text";
  return envolver(<input className="mdca-focus" aria-label={campo.label} type={tipoInput} style={inputStyle(false)} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />);
}

function FichaFormulario({ modelo, inicial, alvos, onVoltar, onSalvar }) {
  const somenteLeitura = !!inicial; // ficha já preenchida é imutável
  const [valores, setValores] = useState(inicial?.valores || {});
  const [alvosSel, setAlvosSel] = useState(inicial?.alvos || []);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState(false);
  const rotuloAlvo = modelo.alvo === "crianca" ? "criança ou adolescente" : "pessoa";
  const visiveis = alvos.filter((a) => a.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  // Ao marcar uma criança/pessoa, preenche nome, idade e nascimento da ficha (só os campos vazios que existirem neste modelo)
  function alternarAlvo(a) {
    setErro(false);
    const marcando = !alvosSel.includes(a.id);
    setAlvosSel((l) => (marcando ? [...l, a.id] : l.filter((x) => x !== a.id)));
    if (!marcando || !a.dados) return;
    const campos = modelo.secoes.flatMap((sc) => sc.campos.map((c2) => c2.k));
    setValores((v) => {
      const novo = { ...v };
      ["nome", "idade", "nascimento"].forEach((k) => {
        if (campos.includes(k) && (novo[k] === undefined || novo[k] === "") && a.dados[k] !== undefined && a.dados[k] !== null) novo[k] = a.dados[k];
      });
      return novo;
    });
  }

  function salvar() {
    if (somenteLeitura) return;
    if (alvosSel.length === 0) { setErro(true); return; }
    onSalvar({ id: inicial?.id || Date.now(), modelo: modelo.key, valores, alvos: alvosSel, data: inicial?.data || new Date().toLocaleDateString("pt-BR") });
  }

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1000 }}>
      <button className="mdca-focus" onClick={onVoltar} style={{ background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, cursor: "pointer", color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: "8px 14px" }}>← Voltar para fichas</button>
      <PageHeader title={modelo.titulo} subtitle={somenteLeitura ? `Ficha preenchida em ${inicial.data} · somente leitura, não pode ser alterada.` : modelo.descricao} />

      <fieldset disabled={somenteLeitura} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      {modelo.secoes.map((secao) => (
        <Card key={secao.titulo} padding={sp.s5}>
          <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s4}px` }}>{secao.titulo}</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: sp.s4 }}>
            {secao.campos.map((campo) => (
              <CampoFicha key={campo.k} campo={campo} valor={valores[campo.k]} onChange={(v) => setValores((x) => ({ ...x, [campo.k]: v }))} />
            ))}
          </div>
        </Card>
      ))}

      <Card padding={sp.s5}>
        <h3 style={{ ...type.t3, color: col.n900, margin: "0 0 4px" }}>Associar a {rotuloAlvo}</h3>
        <p style={{ ...type.legenda, color: col.n500, margin: `0 0 ${sp.s4}px` }}>Escolha um ou mais alvos desta ficha.</p>
        <input className="mdca-focus" aria-label="Buscar alvo" placeholder="Buscar por nome" style={{ ...inputStyle(false), marginBottom: sp.s3 }} value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div style={{ display: "flex", flexDirection: "column", border: `1px solid ${erro ? col.danger : col.n100}`, borderRadius: radius.r2, maxHeight: 240, overflowY: "auto", background: col.n0 }}>
          {visiveis.length === 0 && <div style={{ padding: sp.s4, ...type.corpoCompacto, color: col.n500 }}>Nenhum cadastro encontrado.</div>}
          {visiveis.map((a, i) => (
            <label key={a.id} className="mdca-option" style={{ display: "flex", alignItems: "center", gap: sp.s3, padding: "10px 14px", cursor: "pointer", borderTop: i ? `1px solid ${col.n100}` : "none", background: col.n0 }}>
              <input type="checkbox" checked={alvosSel.includes(a.id)} onChange={() => alternarAlvo(a)} style={{ accentColor: col.g600 }} />
              <span style={{ ...type.corpoCompacto, color: col.n900 }}>{a.nome}</span>
              {a.sub && <span style={{ ...type.legenda, color: col.n500 }}>{a.sub}</span>}
            </label>
          ))}
        </div>
        {erro && <span style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4, marginTop: sp.s2 }}><AlertCircle size={13} /> Selecione ao menos um alvo.</span>}
      </Card>
      </fieldset>

      <div style={{ display: "flex", gap: sp.s3, justifyContent: "flex-end" }}>
        {somenteLeitura ? (
          <Button variant="secundario" onClick={onVoltar}>Voltar</Button>
        ) : (
          <>
            <Button variant="secundario" onClick={onVoltar}>Cancelar</Button>
            <Button variant="primario" icon={CheckCircle2} onClick={salvar}>Salvar ficha</Button>
          </>
        )}
      </div>
    </div>
  );
}

export function FichasScreen({ fichas, criancas, pessoas, onSalvar, onToast }) {
  const [aberta, setAberta] = useState(null); // { modelo, registro? }
  const alvosDe = (modelo) => (modelo.alvo === "crianca"
    ? criancas.map((c2) => ({ id: c2.id, nome: c2.nome, sub: `${idadeDe(c2.nascimento) ?? c2.idade} anos`, dados: { nome: c2.nome, idade: idadeDe(c2.nascimento) ?? c2.idade, nascimento: c2.nascimento } }))
    : pessoas.map((p) => ({ id: p.id, nome: p.nome, sub: PERFIS[p.perfil]?.label, dados: { nome: p.nome, nascimento: p.nascimento } })));

  if (aberta) {
    return (
      <FichaFormulario
        key={aberta.registro?.id || aberta.modelo.key} modelo={aberta.modelo} inicial={aberta.registro} alvos={alvosDe(aberta.modelo)}
        onVoltar={() => setAberta(null)}
        onSalvar={(f) => { onSalvar(f); setAberta(null); }}
      />
    );
  }

  const rows = fichas.map((f) => {
    const modelo = FICHAS.find((m) => m.key === f.modelo);
    const lista = alvosDe(modelo);
    return { ...f, ficha: modelo.titulo, alvosNomes: f.alvos.map((id) => lista.find((a) => a.id === id)?.nome).filter(Boolean).join(", ") || "—" };
  });

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <PageHeader title="Fichas" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: sp.s4 }}>
        {CATALOGO.map((m) => (
          <div key={m.key} style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4, display: "flex", flexDirection: "column", gap: sp.s3 }}>
            <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
              <FileText size={18} color={col.g600} />
              <span style={{ fontFamily: "'Instrument Sans'", fontWeight: 600, fontSize: 16, color: col.n900 }}>{m.titulo}</span>
            </div>
            <span style={{ ...type.legenda, color: col.n600, flex: 1 }}>{m.descricao}</span>
            <span style={{ ...type.legenda, color: col.n500 }}>Alvo: {m.alvo === "crianca" ? "criança/adolescente" : "pessoa"} · {fichas.filter((f) => f.modelo === m.key).length} preenchida(s)</span>
            <div><Button small variant="primario" icon={Plus} onClick={() => setAberta({ modelo: m })}>Preencher</Button></div>
          </div>
        ))}
      </div>

      <h3 style={{ ...type.t3, color: col.n900, margin: 0 }}>Fichas preenchidas</h3>
      <DataTable
        rows={rows} loading={false} onRowClick={(r) => setAberta({ modelo: FICHAS.find((m) => m.key === r.modelo), registro: fichas.find((f) => f.id === r.id) })}
        searchPlaceholder="Buscar por ficha ou alvo" searchKeys={["ficha", "alvosNomes"]}
        filtro={{ label: "Ficha", opcoes: CATALOGO.map((m) => m.titulo), valor: (r) => r.ficha }}
        emptyPrimeiro="Nenhuma ficha preenchida ainda."
        exportName="fichas.csv" onToast={onToast} footerLabel="fichas"
        columns={[
          { key: "data", label: "Data" },
          { key: "ficha", label: "Ficha" },
          { key: "alvosNomes", label: "Associada a", render: (r) => <span style={{ color: col.n600 }}>{r.alvosNomes}</span> },
        ]}
      />
    </div>
  );
}
