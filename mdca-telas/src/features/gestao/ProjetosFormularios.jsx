import { useState, useRef } from "react";
import { Plus, AlertCircle, ImagePlus, Trash2 } from "lucide-react";
import { col, fx, type, sp, radius } from "../../design/tokens.js";
import { Button, Field } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";

function SelectCoordenacao({ pessoas, valor, onChange }) {
  return (
    <select className="mdca-focus" style={inputStyle(false)} value={valor ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">A definir</option>
      {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select>
  );
}

function NovoProjetoModal({ eixos = [], pessoas = [], onCancel, onCreate }) {
  const [nome, setNome] = useState("");
  const [eixoAtuacaoId, setEixo] = useState(eixos[0]?.id ?? "");
  const [coordenadorId, setCoordenador] = useState(null);
  const [erro, setErro] = useState(false);
  function criar() {
    if (!nome.trim() || !eixoAtuacaoId) { setErro(true); return; }
    onCreate({ nome: nome.trim(), eixoAtuacaoId, coordenadorId });
  }
  return (
    <Modal title="Novo projeto" onCancel={onCancel} onConfirm={criar} confirmLabel="Criar projeto" variant="primario">
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" autoFocus style={inputStyle(erro && !nome.trim())} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Eixo de atuação" error={erro && !eixoAtuacaoId ? "Escolha o eixo." : undefined}>
          <select className="mdca-focus" style={inputStyle(erro && !eixoAtuacaoId)} value={eixoAtuacaoId} onChange={(e) => setEixo(Number(e.target.value))}>
            {eixos.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </Field>
        <Field label="Coordenação" optional>
          <SelectCoordenacao pessoas={pessoas} valor={coordenadorId} onChange={setCoordenador} />
        </Field>
      </div>
    </Modal>
  );
}

function ConfigProjetoModal({ projeto, pessoas = [], onCancel, onSave, onToast }) {
  const [nome, setNome] = useState(projeto.nome);
  const [coordenadorId, setCoordenador] = useState(projeto.coordenadorId ?? null);
  const [status, setStatus] = useState(projeto.status || "Em andamento");
  const [imagem, setImagem] = useState(projeto.imagem);
  const [erro, setErro] = useState(false);
  const inputRef = useRef(null);

  function escolherImagem(arquivo) {
    if (!arquivo.type.startsWith("image/")) { onToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    if (arquivo.size > 3 * 1024 * 1024) { onToast("A imagem deve ter no máximo 3 MB."); return; }
    const leitor = new FileReader();
    leitor.onload = () => setImagem(leitor.result);
    leitor.onerror = () => onToast("Não foi possível ler a imagem.");
    leitor.readAsDataURL(arquivo);
  }
  function submit() {
    if (!nome.trim()) { setErro(true); return; }
    onSave({ ...projeto, nome: nome.trim(), coordenadorId, status, imagem });
  }

  return (
    <Modal title="Configurações do projeto" onCancel={onCancel} onConfirm={submit} confirmLabel="Salvar alterações" variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !nome.trim())} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Coordenação" optional>
          <SelectCoordenacao pessoas={pessoas} valor={coordenadorId} onChange={setCoordenador} />
        </Field>
        <Field label="Status">
          <select className="mdca-focus" style={inputStyle(false)} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>Em andamento</option>
            <option>Encerrado</option>
          </select>
        </Field>
        <Field label="Imagem de capa" optional>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s3 }}>
            <div style={{ height: 120, borderRadius: radius.r2, background: imagem ? `${col.n800} center / cover no-repeat url("${imagem}")` : (projeto.capa ?? fx.g400) }} />
            <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) escolherImagem(f); e.target.value = ""; }} />
            <div style={{ display: "flex", gap: sp.s2 }}>
              <Button small variant="secundario" icon={ImagePlus} onClick={() => inputRef.current?.click()}>{imagem ? "Trocar imagem" : "Adicionar imagem"}</Button>
              {imagem && <Button small variant="secundario" icon={Trash2} onClick={() => setImagem(undefined)}>Remover imagem</Button>}
            </div>
            <span style={{ ...type.legenda, color: col.n500 }}>A imagem fica guardada só neste navegador.</span>
          </div>
        </Field>
      </div>
    </Modal>
  );
}

// Seleciona cadastros existentes para vinculá-los a um projeto.
function AdicionarAoProjetoModal({ titulo, mensagem, itens, vazio, rotuloCriar, onCriarNovo, onCancel, onConfirm }) {
  const [sel, setSel] = useState([]);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState(false);
  const visiveis = itens.filter((i) => i.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  function confirmar() {
    if (sel.length === 0) { setErro(true); return; }
    onConfirm(sel);
  }
  return (
    <Modal title={titulo} message={mensagem} onCancel={onCancel} onConfirm={confirmar} confirmLabel={sel.length > 1 ? `Adicionar ${sel.length}` : "Adicionar"} variant="primario" width={520}>
      {itens.length > 0 ? (
        <>
          {itens.length > 6 && <input className="mdca-focus" aria-label="Buscar por nome" placeholder="Buscar por nome" style={inputStyle(false)} value={busca} onChange={(e) => setBusca(e.target.value)} />}
          <div role="group" aria-label={titulo} style={{ display: "flex", flexDirection: "column", border: `1px solid ${erro ? col.danger : col.n100}`, borderRadius: radius.r2, maxHeight: 260, overflowY: "auto", background: col.n0 }}>
            {visiveis.length === 0 && <div style={{ padding: sp.s4, ...type.corpoCompacto, color: col.n500 }}>Nenhum cadastro encontrado.</div>}
            {visiveis.map((i, idx) => (
              <label key={i.id} className="mdca-option" style={{ display: "flex", alignItems: "center", gap: sp.s3, padding: "10px 14px", cursor: "pointer", borderTop: idx ? `1px solid ${col.n100}` : "none", background: col.n0 }}>
                <input type="checkbox" checked={sel.includes(i.id)} onChange={() => { setErro(false); setSel((l) => (l.includes(i.id) ? l.filter((x) => x !== i.id) : [...l, i.id])); }} style={{ accentColor: col.g600 }} />
                <span style={{ ...type.corpoCompacto, color: col.n900 }}>{i.nome}</span>
                {i.sub && <span style={{ ...type.legenda, color: col.n500, marginLeft: "auto", textAlign: "right" }}>{i.sub}</span>}
              </label>
            ))}
          </div>
          {erro && <span style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4 }}><AlertCircle size={13} /> Selecione ao menos um cadastro.</span>}
        </>
      ) : (
        <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>{vazio}</p>
      )}
      {onCriarNovo && <div><Button small variant="terciario" icon={Plus} onClick={onCriarNovo}>{rotuloCriar}</Button></div>}
    </Modal>
  );
}

export { NovoProjetoModal, ConfigProjetoModal, AdicionarAoProjetoModal };
