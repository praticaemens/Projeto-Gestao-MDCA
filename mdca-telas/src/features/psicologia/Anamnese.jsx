import { useMemo, useState } from "react";
import { FileText, Plus, Printer, Search } from "lucide-react";

import { Button, Card, PageHeader } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { col, radius, sp, type } from "../../design/tokens.js";
import { idadeDe } from "../../lib/idade.js";
import { hojeISO, prefillDaCrianca } from "./anamnese.js";
import { CampoFicha } from "./Fichas.jsx";
import { FICHAS } from "./fichas.js";
import "./anamnese.css";

const MODELO = FICHAS.find((f) => f.key === "anamnese");

/* ------------------------------------------------- documento para ler/imprimir

   O MESMO bloco serve para a tela e para o papel. Antes a leitura era o
   formulario dentro de um `<fieldset disabled>`: quarenta e cinco campos, os
   vazios inclusive, texto longo cortado em caixas de tres linhas e nada
   selecionavel. Para reler antes de um atendimento isso nao servia. */
function DocumentoDaAnamnese({ crianca, registro }) {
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

  if (!preenchidos.length) {
    return (
      <div className="anamnese-documento">
        <p style={{ ...type.corpoCompacto, color: col.n600 }}>Esta anamnese foi salva sem nenhum campo preenchido.</p>
      </div>
    );
  }

  return (
    <div className="anamnese-documento">
      <h1 style={{ ...type.t2, color: col.n900, margin: 0 }}>Anamnese infantil</h1>
      <p style={{ ...type.legenda, color: col.n500, margin: `4px 0 ${sp.s4}px` }}>
        {crianca.nome} · entrevista de {registro.valores?.dataEntrevista || registro.data}
      </p>
      {preenchidos.map((secao) => (
        <section key={secao.titulo} className="anamnese-secao" style={{ marginBottom: sp.s5 }}>
          <h2 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s2}px`, borderBottom: `1px solid ${col.n100}`, paddingBottom: 4 }}>
            {secao.titulo}
          </h2>
          <dl style={{ margin: 0 }}>
            {secao.campos.map((campo) => (
              <div key={campo.k} className="anamnese-par" style={{ marginBottom: sp.s3 }}>
                <dt style={{ ...type.legenda, color: col.n500 }}>{campo.label}</dt>
                <dd style={{ ...type.corpoCompacto, color: col.n900, margin: 0, whiteSpace: "pre-wrap" }}>
                  {String(registro.valores[campo.k])}
                </dd>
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
  // Sem acento dos dois lados: quem digita "jose" tem de achar "José".
  const semAcento = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termo = semAcento(busca.trim());
  const visiveis = criancas.filter((c) => semAcento(c.nome).includes(termo));

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4, maxWidth: 800 }}>
      <PageHeader title="Anamnese" subtitle="Escolha a criança para abrir ou preencher a anamnese." />
      {criancas.length > 0 && (
      <div style={{ position: "relative" }}>
        <Search size={16} color={col.n400} style={{ position: "absolute", left: 10, top: 11 }} />
        <input
          className="mdca-focus" aria-label="Buscar criança" placeholder="Buscar por nome"
          style={{ ...inputStyle(false), paddingLeft: 32 }}
          value={busca} onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      )}
      {!criancas.length && (
        <Card padding={sp.s5}>
          <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>
            Você ainda não tem crianças nos seus projetos. Peça à coordenação para incluir você no projeto.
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
                  {idadeDe(c.nascimento) != null
                    ? `${idadeDe(c.nascimento)} ${idadeDe(c.nascimento) === 1 ? "ano" : "anos"}`
                    : "idade não informada"}
                  {projeto ? ` · ${projeto.nome}` : ""}
                  {/* Homônimos existem: o responsável distingue. */}
                  {c.responsavel ? ` · resp. ${c.responsavel}` : ""}
                </span>
              </span>
              <span style={{ ...type.legenda, color: quantas ? col.g700 : col.n400 }}>
                {quantas ? `${quantas} ${quantas === 1 ? "anamnese" : "anamneses"}` : "nenhuma ainda"}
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
  const [gravando, setGravando] = useState(false);

  const daCrianca = useMemo(() => {
    const porId = {};
    for (const f of fichas) {
      if (f.modelo !== "anamnese") continue;
      for (const alvo of f.alvos || []) (porId[alvo] ||= []).push(f);
    }
    return porId;
  }, [fichas]);

  const contagemDe = (id) => (daCrianca[id] || []).length;

  /* O navegador usa o `document.title` como nome do arquivo ao salvar em PDF.
     Sem isto todo arquivo sairia chamado "MDCA — Gestão". */
  function imprimir() {
    const titulo = document.title;
    const quando = (emLeitura?.valores?.dataEntrevista || emLeitura?.data || "").replace(/\//g, "-");
    document.title = `Anamnese - ${crianca.nome}${quando ? ` - ${quando}` : ""}`;
    window.print();
    document.title = titulo;
  }

  /** Ficha salva e imutavel. Em vez de obrigar a redigitar 45 campos por um
      erro de digitacao, comeca uma nova JA com o conteudo da anterior. */
  function duplicar() {
    setValores({ ...emLeitura.valores, dataEntrevista: hojeISO() });
    setRegistroAberto(null);
    setPreenchendo(true);
  }

  function comecar() {
    setValores(prefillDaCrianca(crianca, projetos));
    setPreenchendo(true);
  }

  /* So fecha e limpa se o servidor aceitou. Antes fechava na hora: uma
     sessao expirada (o token dura 10 h) ou qualquer erro de rede apagavam
     uma entrevista de quarenta minutos, e sobrava um toast. */
  async function salvar() {
    if (gravando) return;
    setGravando(true);
    const gravou = await onSalvar({
      modelo: "anamnese", alvos: [crianca.id], valores, projetoId: crianca.projetoId ?? null,
    });
    setGravando(false);
    if (gravou === false) return; // o texto continua na tela
    setPreenchendo(false);
    setValores({});
  }

  /** Comecou a escrever algo alem do que veio do cadastro? */
  function temRascunho() {
    const doCadastro = prefillDaCrianca(crianca, projetos);
    return Object.entries(valores).some(([k, v]) => String(v ?? "") !== String(doCadastro[k] ?? ""));
  }

  function descartar(aviso) {
    if (temRascunho() && !window.confirm("Descartar esta anamnese? O que você escreveu será perdido.")) return false;
    setPreenchendo(false);
    setValores({});
    if (aviso) onToast?.(aviso);
    return true;
  }

  function voltarParaLista() {
    if (preenchendo && !descartar()) return;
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
                    <span style={{ ...type.corpoCompacto, color: col.n900 }}>
                      Anamnese de {r.valores?.dataEntrevista || r.data}
                      {/* `r.data` e quando foi DIGITADA; quem registra no dia
                          seguinte veria duas datas diferentes sem esta legenda. */}
                      <span style={{ ...type.legenda, color: col.n500 }}> · registrada em {r.data}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}

        {emLeitura && (
          <>
            <div className="anamnese-nao-imprime" style={{ display: "flex", gap: sp.s3, flexWrap: "wrap", alignItems: "center" }}>
              <Button variant="secundario" onClick={() => setRegistroAberto(null)}>← Outras anamneses</Button>
              <Button variant="primario" icon={Printer} onClick={imprimir}>Imprimir / salvar em PDF</Button>
              {/* Ficha salva e imutavel. Sem isto, um erro de digitacao
                  percebido depois obrigaria a refazer os 45 campos. */}
              <Button variant="secundario" onClick={duplicar}>Nova a partir desta</Button>
              <span style={{ ...type.legenda, color: col.n500 }}>
                No diálogo, escolha <strong>Salvar como PDF</strong> em &quot;Destino&quot;.
              </span>
            </div>
            <Card padding={sp.s5}>
              <DocumentoDaAnamnese crianca={crianca} registro={emLeitura} />
            </Card>
          </>
        )}

        {preenchendo && (
          <>
            <fieldset
              style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: sp.s5 }}
            >
              {MODELO.secoes.map((secao) => (
                <Card key={secao.titulo} padding={sp.s5}>
                  <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s4}px` }}>{secao.titulo}</h3>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: sp.s4 }}>
                    {secao.campos.map((campo) => (
                      <CampoFicha
                        key={campo.k} campo={campo}
                        valor={valores[campo.k]}
                        onChange={(v) => setValores((x) => ({ ...x, [campo.k]: v }))}
                      />
                    ))}
                  </div>
                </Card>
              ))}
            </fieldset>
            <div style={{ display: "flex", gap: sp.s3 }}>
                <Button variant="primario" onClick={salvar} disabled={gravando}>
                  {gravando ? "Salvando…" : "Salvar anamnese"}
                </Button>
                <Button variant="secundario" disabled={gravando} onClick={() => descartar("Anamnese descartada.")}>
                  Cancelar
                </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
