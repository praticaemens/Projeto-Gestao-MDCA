import { useRef } from "react";
import { ArrowLeft, Camera, Phone, Trash2, Pencil } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { brDeIso } from "../../lib/datas.js";
import { idadeDe } from "../../lib/idade.js";
import { Button, Card } from "../../components/ui.jsx";
import { Avatar } from "../../components/Avatar.jsx";
import { PerfilTag } from "../../components/status.jsx";
import { FICHAS } from "../psicologia/fichas.js";

const tituloDaFicha = (modelo) => FICHAS.find((f) => f.key === modelo)?.titulo || modelo;

function Dado({ rotulo, valor }) {
  return (
    <div style={{ minWidth: 160 }}>
      <div style={{ ...type.legenda, color: col.n500 }}>{rotulo}</div>
      <div style={{ ...type.corpo, color: col.n900 }}>{valor || "—"}</div>
    </div>
  );
}

/** O telefone do responsável fica em destaque: é o que o educador procura numa urgência. */
function TelefoneDoResponsavel({ responsavel, telefone }) {
  return (
    <div role="group" aria-label="Contato do responsável" style={{ background: col.g50, border: `2px solid ${col.g500}`, borderRadius: radius.r3, padding: sp.s4, display: "flex", alignItems: "center", gap: sp.s4, flexWrap: "wrap" }}>
      <Phone size={28} color={col.g700} aria-hidden="true" />
      <div>
        <div style={{ ...type.legenda, color: col.g700 }}>Responsável: {responsavel || "—"}</div>
        {telefone
          ? <a href={`tel:${telefone.replace(/[^\d+]/g, "")}`} style={{ ...type.t1, color: col.g700, textDecoration: "none" }}>{telefone}</a>
          : <div style={{ ...type.t3, color: col.n600 }}>Telefone não cadastrado</div>}
      </div>
    </div>
  );
}

/**
 * Tela de uma criança (`tipo="crianca"`) ou de uma pessoa da equipe (`tipo="pessoa"`):
 * informações gerais, fichas ligadas a ela e fotos em que aparece.
 */
export function PerfilScreen({ tipo, dono, projetosDoDono = [], fichas = [], fotos = [], foto, podeTrocarFoto, onTrocarFoto, onRemoverFoto, onEditar, onVoltar, voltarRotulo }) {
  const inputRef = useRef(null);
  const ehCrianca = tipo === "crianca";
  const idade = ehCrianca ? (idadeDe(dono.nascimento) ?? dono.idade) : null;
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <button className="mdca-focus" onClick={onVoltar} style={{ background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, cursor: "pointer", color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: "8px 14px", display: "flex", alignItems: "center", gap: 6 }}>
        <ArrowLeft size={14} /> {voltarRotulo}
      </button>

      <Card padding={sp.s5}>
        <div style={{ display: "flex", gap: sp.s5, flexWrap: "wrap", alignItems: "center" }}>
          <Avatar nome={dono.nome} src={foto} size={96} />
          <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: sp.s2 }}>
            <h2 style={{ ...type.t1, color: col.n900, margin: 0 }}>{dono.nome}</h2>
            {!ehCrianca && <div><PerfilTag perfil={dono.perfil} /></div>}
            <div style={{ display: "flex", gap: sp.s2, flexWrap: "wrap" }}>
              {podeTrocarFoto && (
                <>
                  <input ref={inputRef} type="file" accept="image/*" hidden aria-label="Escolher foto" onChange={(e) => { const f = e.target.files?.[0]; if (f) onTrocarFoto(f); e.target.value = ""; }} />
                  <Button small variant="secundario" icon={Camera} onClick={() => inputRef.current?.click()}>{foto ? "Trocar foto" : "Escolher foto"}</Button>
                  {foto && <Button small variant="secundario" icon={Trash2} onClick={onRemoverFoto}>Remover foto</Button>}
                </>
              )}
              {onEditar && <Button small variant="secundario" icon={Pencil} onClick={onEditar}>Editar cadastro</Button>}
            </div>
          </div>
        </div>
      </Card>

      {ehCrianca && <TelefoneDoResponsavel responsavel={dono.responsavel} telefone={dono.telefoneResponsavel} />}

      <Card padding={sp.s5}>
        <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Informações gerais</h3>
        <div style={{ display: "flex", gap: sp.s5, flexWrap: "wrap" }}>
          <Dado rotulo="Data de nascimento" valor={dono.nascimento ? brDeIso(dono.nascimento) : ""} />
          {ehCrianca ? (
            <>
              <Dado rotulo="Idade" valor={idade != null ? `${idade} anos` : ""} />
              <Dado rotulo="Projeto" valor={projetosDoDono[0]?.nome} />
            </>
          ) : (
            <>
              <Dado rotulo="E-mail" valor={dono.email} />
              <Dado rotulo="Projetos" valor={projetosDoDono.length ? `${projetosDoDono.length} — ${projetosDoDono.map((p) => p.nome).join(", ")}` : "Nenhum"} />
            </>
          )}
        </div>
      </Card>

      <Card padding={sp.s5}>
        <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Fichas ({fichas.length})</h3>
        {fichas.length === 0 ? (
          <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0 }}>Nenhuma ficha ligada a {dono.nome} ainda.</p>
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
            {fichas.map((f, i) => (
              <li key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: sp.s3, padding: "10px 0", borderTop: i ? `1px solid ${col.n100}` : "none", ...type.corpoCompacto }}>
                <span style={{ color: col.n900 }}>{tituloDaFicha(f.modelo)}</span>
                <span style={{ color: col.n500 }}>{f.data}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card padding={sp.s5}>
        <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Fotos ({fotos.length})</h3>
        {fotos.length === 0 ? (
          <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0 }}>Nenhuma foto de projeto com {dono.nome}. Para aparecer aqui, marque a pessoa ao adicionar fotos na aba Fotos do projeto.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: sp.s3 }}>
            {fotos.map((f) => (
              <figure key={f.id} style={{ margin: 0 }}>
                <img src={f.src} alt={f.legenda || `Foto com ${dono.nome}`} style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: radius.r2, display: "block" }} />
                <figcaption style={{ ...type.legenda, color: col.n500, paddingTop: 4 }}>{f.legenda || "Sem legenda"} · {brDeIso(f.dataISO)}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
