import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { isoDe, brDeIso } from "../../lib/datas.js";
import { Button, Field } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { prepararFotoGaleria } from "../configuracoes/foto.js";


const MAX_ORIGINAL = 10 * 1024 * 1024;

function NovasFotosModal({ opcoesDePessoas, onCancel, onSalvar, onToast }) {
  const inputRef = useRef(null);
  const [previas, setPrevias] = useState([]);
  const [legenda, setLegenda] = useState("");
  const [dataISO, setDataISO] = useState(isoDe(new Date()));
  const [marcadas, setMarcadas] = useState([]);
  const [erro, setErro] = useState(false);
  const [lendo, setLendo] = useState(false);

  async function escolher(arquivos) {
    setLendo(true);
    const prontas = [];
    for (const a of arquivos) {
      if (!a.type.startsWith("image/")) { onToast("Só imagens são aceitas."); continue; }
      if (a.size > MAX_ORIGINAL) { onToast(`"${a.name}" passa de 10 MB.`); continue; }
      try { prontas.push(await prepararFotoGaleria(a)); } catch { onToast(`Não foi possível ler "${a.name}".`); }
    }
    setPrevias((p) => [...p, ...prontas]);
    setLendo(false);
    if (prontas.length) setErro(false);
  }
  const alternar = (chave) => setMarcadas((m) => (m.includes(chave) ? m.filter((x) => x !== chave) : [...m, chave]));
  function salvar() {
    if (!previas.length) { setErro(true); return; }
    onSalvar(previas.map((src) => ({ src, legenda: legenda.trim(), dataISO, pessoas: marcadas })));
  }

  return (
    <Modal title="Adicionar fotos ao projeto" onCancel={onCancel} onConfirm={salvar} confirmLabel={previas.length > 1 ? `Salvar ${previas.length} fotos` : "Salvar foto"} confirmDisabled={lendo} variant="primario" width={560}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Fotos" error={erro ? "Escolha ao menos uma foto." : undefined}>
          <input ref={inputRef} type="file" accept="image/*" multiple hidden aria-label="Escolher fotos" onChange={(e) => { escolher([...e.target.files]); e.target.value = ""; }} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: sp.s2 }}>
            {previas.map((src, i) => (
              <div key={i} style={{ position: "relative" }}>
                <img src={src} alt={`Prévia ${i + 1}`} style={{ width: 84, height: 84, objectFit: "cover", borderRadius: radius.r2, display: "block" }} />
                <button className="mdca-focus" aria-label={`Tirar prévia ${i + 1}`} onClick={() => setPrevias((p) => p.filter((_, j) => j !== i))} style={{ position: "absolute", top: 2, right: 2, background: col.n0, border: `1px solid ${col.n200}`, borderRadius: "50%", cursor: "pointer", width: 22, height: 22, lineHeight: 1 }}>×</button>
              </div>
            ))}
            <Button small variant="secundario" icon={ImagePlus} onClick={() => inputRef.current?.click()}>{lendo ? "Lendo…" : previas.length ? "Adicionar mais" : "Escolher fotos"}</Button>
          </div>
        </Field>
        <Field label="Legenda" optional>
          <input className="mdca-focus" style={inputStyle(false)} value={legenda} onChange={(e) => setLegenda(e.target.value)} placeholder="Ex.: Oficina de pintura" />
        </Field>
        <Field label="Data da foto">
          <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(false)} value={dataISO} onChange={(e) => setDataISO(e.target.value)} />
        </Field>
        {opcoesDePessoas.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
            <span style={{ ...type.destaque, color: col.n900 }}>Quem aparece <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span></span>
            <div role="group" aria-label="Quem aparece na foto" style={{ border: `1px solid ${col.n200}`, borderRadius: radius.r2, padding: sp.s3, maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: sp.s2 }}>
              {opcoesDePessoas.map((o) => (
                <label key={o.chave} style={{ display: "flex", alignItems: "center", gap: sp.s2, cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
                  <input type="checkbox" checked={marcadas.includes(o.chave)} onChange={() => alternar(o.chave)} style={{ accentColor: col.g600 }} />
                  {o.nome} <span style={{ color: col.n500 }}>({o.rotulo})</span>
                </label>
              ))}
            </div>
          </div>
        )}
        <span style={{ ...type.legenda, color: col.n500 }}>As fotos ficam guardadas só neste navegador, enquanto o sistema não tem armazenamento de arquivos.</span>
      </div>
    </Modal>
  );
}

function VerFotoModal({ foto, nomes, onCancel, onRemover }) {
  return (
    <Modal title={foto.legenda || "Foto do projeto"} onCancel={onCancel} onConfirm={onCancel} confirmLabel="Fechar" variant="primario" width={720}
      extraAction={onRemover ? { label: "Remover foto", onClick: () => onRemover(foto) } : undefined}>
      <img src={foto.src} alt={foto.legenda || "Foto do projeto"} style={{ width: "100%", maxHeight: "60vh", objectFit: "contain", borderRadius: radius.r2, background: col.n100 }} />
      <div style={{ ...type.corpoCompacto, color: col.n600 }}>
        <div>{brDeIso(foto.dataISO)}</div>
        {nomes.length > 0 && <div>Aparecem: {nomes.join(", ")}</div>}
      </div>
    </Modal>
  );
}

/** Aba "Fotos" do projeto. `opcoesDePessoas`: [{ chave, nome, rotulo }] (crianças e equipe do projeto). */
export function ProjetoFotos({ fotos, opcoesDePessoas, podeAdicionar, podeRemover, onAdicionar, onRemover, onToast }) {
  const [adicionando, setAdicionando] = useState(false);
  const [aberta, setAberta] = useState(null);
  const [filtro, setFiltro] = useState("");
  const nomeDe = (chave) => opcoesDePessoas.find((o) => o.chave === chave)?.nome;
  const visiveis = filtro ? fotos.filter((f) => (f.pessoas || []).includes(filtro)) : fotos;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <select className="mdca-focus" aria-label="Filtrar fotos por pessoa" style={{ ...inputStyle(false), maxWidth: 280 }} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todas as fotos</option>
          {opcoesDePessoas.map((o) => <option key={o.chave} value={o.chave}>{o.nome}</option>)}
        </select>
        {podeAdicionar && <Button variant="primario" icon={ImagePlus} onClick={() => setAdicionando(true)}>Adicionar fotos</Button>}
      </div>

      {visiveis.length === 0 ? (
        <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0 }}>{fotos.length === 0 ? "Este projeto ainda não tem fotos." : "Nenhuma foto com essa pessoa."}</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: sp.s3 }}>
          {visiveis.map((f) => (
            <button key={f.id} className="mdca-focus" onClick={() => setAberta(f)} aria-label={`Abrir foto ${f.legenda || brDeIso(f.dataISO)}`} style={{ padding: 0, border: `1px solid ${col.n100}`, borderRadius: radius.r2, overflow: "hidden", cursor: "pointer", background: col.sec, textAlign: "left" }}>
              <img src={f.src} alt={f.legenda || "Foto do projeto"} style={{ width: "100%", height: 130, objectFit: "cover", display: "block" }} />
              <div style={{ padding: "6px 10px" }}>
                <div style={{ ...type.corpoCompacto, color: col.n900, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.legenda || "Sem legenda"}</div>
                <div style={{ ...type.legenda, color: col.n500 }}>{brDeIso(f.dataISO)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {adicionando && <NovasFotosModal opcoesDePessoas={opcoesDePessoas} onToast={onToast} onCancel={() => setAdicionando(false)} onSalvar={(itens) => { if (onAdicionar(itens)) setAdicionando(false); }} />}
      {aberta && (
        <VerFotoModal
          foto={aberta} nomes={(aberta.pessoas || []).map(nomeDe).filter(Boolean)} onCancel={() => setAberta(null)}
          onRemover={podeRemover?.(aberta) ? (f) => { onRemover(f.id); setAberta(null); } : undefined}
        />
      )}
    </div>
  );
}


