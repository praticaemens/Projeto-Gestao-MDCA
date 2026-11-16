import { useState, useMemo, useRef } from "react";
import { Folder, ImagePlus, Search, Plus } from "lucide-react";
import { col, fx, type, sp, radius } from "../../design/tokens.js";
import { Button, Card, Saudacao } from "../../components/ui.jsx";
import { SelectBox } from "../../components/controls.jsx";

function ProjectCard({ titulo, resumo, progresso, rotuloProgresso, atualizado, capa, imagem, icon: Icon = Folder, onClick, onAlterarImagem }) {
  const inputRef = useRef(null);
  return (
    <div
      role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} className="mdca-focus mdca-card-hover"
      onClick={onClick} onKeyDown={(e) => { if (onClick && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick(); } }}
      style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, overflow: "hidden", cursor: onClick ? "pointer" : "default", display: "flex", flexDirection: "column" }}
    >
      <div style={{ height: 96, background: imagem ? `${col.n800} center / cover no-repeat url("${imagem}")` : capa, position: "relative" }}>
        {!imagem && (
          <>
            <div style={{ position: "absolute", left: 16, top: 16, height: 36, width: 36, borderRadius: 10, background: "rgba(255,255,255,0.22)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon size={18} color={fx.branco} />
            </div>
            {onAlterarImagem && (
              <div style={{ position: "absolute", right: 12, top: 12 }} onClick={(e) => e.stopPropagation()}>
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onAlterarImagem(f); e.target.value = ""; }} />
                <button
                  type="button" className="mdca-focus" title="Adicionar imagem de capa" aria-label={`Adicionar imagem de capa de ${titulo}`}
                  onClick={() => inputRef.current?.click()}
                  style={{ height: 32, width: 32, borderRadius: radius.r2, border: "none", background: "rgba(20,23,21,0.55)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <ImagePlus size={16} color={fx.branco} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <div style={{ padding: sp.s4, display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontFamily: "'Instrument Sans'", fontWeight: 600, fontSize: 17, color: col.n900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{titulo}</span>
        <span style={{ ...type.legenda, color: col.n600 }}>{resumo}</span>
        {progresso != null && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ height: 6, borderRadius: 3, background: col.n200, overflow: "hidden" }}>
              <div style={{ height: 6, borderRadius: 3, background: col.g500, width: `${progresso}%` }} />
            </div>
            <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12, color: col.n600 }}>{rotuloProgresso ?? `${progresso}% concluído`}</span>
          </div>
        )}
        <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12, color: col.n600 }}>{atualizado}</span>
      </div>
    </div>
  );
}

function PainelProjetosAdm({ projetos, saudacao, onAbrir, onNovo, onAlterarCapa }) {
  const [status, setStatus] = useState("Em andamento");
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState("nome");
  const [visao, setVisao] = useState("cartao");

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return projetos
      .filter((p) => status === "Todos" || p.status === status)
      .filter((p) => !q || p.nome.toLowerCase().includes(q) || p.coordenador.toLowerCase().includes(q))
      .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR") : (b.criadoEm || "").localeCompare(a.criadoEm || "")));
  }, [projetos, status, busca, ordem]);

  const resumo = (p) => `Coordenação: ${p.coordenador || "A definir"}`;
  const desde = (p) => (p.inicio ? `Desde ${p.inicio}` : "");

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
        {saudacao}
        {onNovo && <Button variant="primario" icon={Plus} onClick={onNovo}>Novo Projeto</Button>}
      </div>

      <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap", alignItems: "center" }}>
        <SelectBox value={status} onChange={setStatus} options={["Em andamento", "Encerrado", "Todos"]} width={148} />
        <label style={{ position: "relative", width: 220 }}>
          <Search size={16} color={col.n600} style={{ position: "absolute", left: 14, top: 11 }} />
          <input
            className="mdca-focus" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar projeto" aria-label="Buscar projeto"
            style={{ height: 38, width: "100%", padding: "0 14px 0 38px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n0, ...type.corpoCompacto, color: col.n900 }}
          />
        </label>
        <SelectBox value={ordem} onChange={setOrdem} options={[{ value: "nome", label: "Ordenar por nome do projeto" }, { value: "recentes", label: "Mais recentes primeiro" }]} width={235} />
        <SelectBox value={visao} onChange={setVisao} options={[{ value: "cartao", label: "Cartão" }, { value: "lista", label: "Lista" }]} width={110} />
      </div>

      {visao === "cartao" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 320px))", gap: 20 }}>
          {lista.map((p) => (
            <ProjectCard
              key={p.id} titulo={p.nome} resumo={resumo(p)} progresso={p.progresso}
              atualizado={desde(p)} capa={p.capa ?? fx.g400} imagem={p.imagem} onClick={() => onAbrir(p)}
              onAlterarImagem={onAlterarCapa ? (arquivo) => onAlterarCapa(p, arquivo) : undefined}
            />
          ))}
        </div>
      ) : (
        <Card>
          {lista.map((p, i) => (
            <button
              key={p.id} className="mdca-focus" onClick={() => onAbrir(p)}
              style={{ display: "grid", gridTemplateColumns: "1fr 180px 120px", gap: sp.s4, alignItems: "center", width: "100%", textAlign: "left", background: "none", border: "none", borderTop: i ? `1px solid ${col.n100}` : "none", padding: `${sp.s3}px ${sp.s4}px`, cursor: "pointer", ...type.corpoCompacto }}
            >
              <span style={{ fontWeight: 500, color: col.n900 }}>{p.nome}</span>
              <span style={{ color: col.n600 }}>{resumo(p)}</span>
              <span style={{ color: col.n600 }}>{p.status}</span>
            </button>
          ))}
        </Card>
      )}

      {lista.length === 0 && <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0 }}>Nenhum projeto encontrado com esses filtros.</p>}
    </div>
  );
}

function PainelAdm({ nome, projetos, onAbrirProjeto, onNovoProjeto, onAlterarCapa }) {
  return (
    <div>
      <PainelProjetosAdm saudacao={<Saudacao nome={nome} />} projetos={projetos} onAbrir={onAbrirProjeto} onNovo={onNovoProjeto} onAlterarCapa={onAlterarCapa} />
    </div>
  );
}

export { ProjectCard, PainelProjetosAdm, PainelAdm };
