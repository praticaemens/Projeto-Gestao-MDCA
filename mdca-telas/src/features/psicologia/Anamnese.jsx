import { useMemo, useState } from "react";
import { FileText, Plus, Printer, Search } from "lucide-react";

import { Button, Card, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { col, radius, sp, type } from "../../design/tokens.js";
import { idadeDe } from "../../lib/idade.js";
import { prefillDaCrianca } from "./anamnese.js";
import { CampoFicha } from "./Fichas.jsx";
import { FICHAS } from "./fichas.js";
import "./anamnese.css";

const MODELO = FICHAS.find((f) => f.key === "anamnese");

/* ------------------------------------------------------------- impressão */
function DocumentoParaImpressao({ crianca, registro }) {
  const preenchidos = MODELO.secoes
    .map((secao) => ({
      titulo: secao.titulo,
      campos: secao.campos.filter((c) => {
        const v = registro.valores[c.k];
        return v !== undefined && v !== null && String(v).trim() !== "";
      }),
    }))
    // Seção sem nada preenchido não vira página em branco no PDF.
    .filter((s) => s.campos.length);

  return (
    <div className="anamnese-impressao">
      <h1>Anamnese infantil</h1>
      <p style={{ fontSize: "10pt", margin: 0 }}>
        {crianca.nome} · preenchida em {registro.data}
      </p>
      {preenchidos.map((secao) => (
        <section key={secao.titulo} className="anamnese-secao">
          <h2>{secao.titulo}</h2>
          <dl>
            {secao.campos.map((campo) => (
              <div key={campo.k}>
                <dt>{campo.label}</dt>
                <dd>{String(registro.valores[campo.k])}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------ escolha da criança */
function EscolherCrianca({ criancas, projetos, contagemDe, onEscolher }) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim().toLowerCase();
  const visiveis = criancas.filter((c) => c.nome.toLowerCase().includes(termo));

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4, maxWidth: 800 }}>
      <PageHeader title="Anamnese" subtitle="Escolha a criança para abrir ou preencher a anamnese." />
      <div style={{ position: "relative" }}>
        <Search size={16} color={col.n400} style={{ position: "absolute", left: 10, top: 11 }} />
        <input
          className="mdca-focus" aria-label="Buscar criança" placeholder="Buscar por nome"
          style={{ ...inputStyle(false), paddingLeft: 32 }}
          value={busca} onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      {!criancas.length && (
        <Card padding={sp.s5}>
          <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>
            Nenhuma criança nos seus projetos. A anamnese é aberta a partir do cadastro da criança.
          </p>
        </Card>
      )}
      {criancas.length > 0 && !visiveis.length && (
        <Card padding={sp.s5}>
          <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Nenhuma criança com esse nome.</p>
        </Card>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
        {visiveis.map((c) => {
          const quantas = contagemDe(c.id);
          const projeto = projetos.find((p) => p.id === c.projetoId);
          return (
            <button
              key={c.id} className="mdca-focus" onClick={() => onEscolher(c)}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "center", gap: sp.s3,
                padding: `${sp.s3}px ${sp.s4}px`, background: col.sec, border: `1px solid ${col.n100}`,
                borderRadius: radius.r2, cursor: "pointer", textAlign: "left",
              }}
            >
              <span>
                <span style={{ ...type.destaque, color: col.n900, display: "block" }}>{c.nome}</span>
                <span style={{ ...type.legenda, color: col.n500 }}>
                  {idadeDe(c.nascimento) != null ? `${idadeDe(c.nascimento)} anos` : "idade não informada"}
                  {projeto ? ` · ${projeto.nome}` : ""}
                </span>
              </span>
              <span style={{ ...type.legenda, color: quantas ? col.g700 : col.n400 }}>
                {quantas ? `${quantas} anamnese(s)` : "nenhuma ainda"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------------------------------- tela principal */
export function AnamneseScreen({ criancas, projetos, fichas, onSalvar, onToast }) {
  const [crianca, setCrianca] = useState(null);
  const [registroAberto, setRegistroAberto] = useState(null);
  const [preenchendo, setPreenchendo] = useState(false);
  const [valores, setValores] = useState({});

  const daCrianca = useMemo(() => {
    const porId = {};
    for (const f of fichas) {
      if (f.modelo !== "anamnese") continue;
      for (const alvo of f.alvos || []) (porId[alvo] ||= []).push(f);
    }
    return porId;
  }, [fichas]);

  const contagemDe = (id) => (daCrianca[id] || []).length;

  function comecar() {
    setValores(prefillDaCrianca(crianca, projetos));
    setPreenchendo(true);
  }

  function salvar() {
    onSalvar({ modelo: "anamnese", alvos: [crianca.id], valores, projetoId: crianca.projetoId ?? null });
    setPreenchendo(false);
    setValores({});
  }

  function voltarParaLista() {
    setCrianca(null);
    setRegistroAberto(null);
    setPreenchendo(false);
    setValores({});
  }

  if (!crianca) {
    return <EscolherCrianca criancas={criancas} projetos={projetos} contagemDe={contagemDe} onEscolher={setCrianca} />;
  }

  const registros = daCrianca[crianca.id] || [];
  const emLeitura = registroAberto && registros.find((r) => r.id === registroAberto);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1000 }}>
      <div className="anamnese-nao-imprime" style={{ display: "flex", flexDirection: "column", gap: sp.s5 }}>
        <button
          className="mdca-focus" onClick={voltarParaLista}
          style={{
            background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, cursor: "pointer",
            color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: "8px 14px",
          }}
        >
          ← Voltar para a lista de crianças
        </button>

        <PageHeader
          title={`Anamnese — ${crianca.nome}`}
          subtitle={
            preenchendo
              ? "Os dados do cadastro já vieram preenchidos. Nenhum campo é obrigatório: registre o que a conversa trouxe."
              : "Cada entrevista vira uma anamnese própria. As anteriores ficam guardadas e não mudam."
          }
        >
          {!preenchendo && !emLeitura && (
            <Button variant="primario" icon={Plus} onClick={comecar}>Nova anamnese</Button>
          )}
        </PageHeader>

        {!preenchendo && !emLeitura && (
          <Card padding={sp.s5}>
            {!registros.length ? (
              <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>
                Nenhuma anamnese para {crianca.nome} ainda.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
                {registros.map((r) => (
                  <button
                    key={r.id} className="mdca-focus" onClick={() => setRegistroAberto(r.id)}
                    style={{
                      display: "flex", alignItems: "center", gap: sp.s3, padding: `${sp.s3}px ${sp.s4}px`,
                      background: col.n0, border: `1px solid ${col.n100}`, borderRadius: radius.r2,
                      cursor: "pointer", textAlign: "left",
                    }}
                  >
                    <FileText size={16} color={col.g700} />
                    <span style={{ ...type.corpoCompacto, color: col.n900 }}>Anamnese de {r.data}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}

        {(preenchendo || emLeitura) && (
          <>
            {emLeitura && (
              <div style={{ display: "flex", gap: sp.s3 }}>
                <Button variant="secundario" onClick={() => setRegistroAberto(null)}>← Outras anamneses</Button>
                <Button variant="primario" icon={Printer} onClick={() => window.print()}>Baixar PDF</Button>
              </div>
            )}
            <fieldset
              disabled={!!emLeitura}
              style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: sp.s5 }}
            >
              {MODELO.secoes.map((secao) => (
                <Card key={secao.titulo} padding={sp.s5}>
                  <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s4}px` }}>{secao.titulo}</h3>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: sp.s4 }}>
                    {secao.campos.map((campo) => (
                      <CampoFicha
                        key={campo.k} campo={campo}
                        valor={(emLeitura ? emLeitura.valores : valores)[campo.k]}
                        onChange={(v) => setValores((x) => ({ ...x, [campo.k]: v }))}
                      />
                    ))}
                  </div>
                </Card>
              ))}
            </fieldset>
            {preenchendo && (
              <div style={{ display: "flex", gap: sp.s3 }}>
                <Button variant="primario" onClick={salvar}>Salvar anamnese</Button>
                <Button variant="secundario" onClick={() => { setPreenchendo(false); setValores({}); onToast?.("Anamnese descartada."); }}>
                  Cancelar
                </Button>
              </div>
            )}
          </>
        )}

        {emLeitura && (
          <p style={{ ...type.legenda, color: col.n500, margin: 0 }}>
            No diálogo de impressão, escolha <strong>Salvar como PDF</strong> em &quot;Destino&quot;.
          </p>
        )}
      </div>

      {emLeitura && <DocumentoParaImpressao crianca={crianca} registro={emLeitura} />}
    </div>
  );
}
