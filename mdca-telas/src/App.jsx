import { useState, useEffect, useMemo, useRef, createContext, useContext, Children } from "react";
import logoMdca from "./assets/logo.svg";
import logo2 from "./assets/logo2.jpeg";
import { FICHAS } from "./fichas.js";
import "./financeiro-home.css";
import "./financeiro-lancamento.css";
import "./financeiro-filtros.css";
import {
  Home, Receipt, FileText, FolderKanban, ClipboardList, Users, ShieldCheck,
  Search, Bell, ChevronRight, ChevronUp, ChevronDown, X, Trash2, Filter, Download,
  Plus, Lock, ArrowUpRight, ArrowDownRight, PanelLeftClose, PanelLeftOpen,
  CheckCircle2, AlertCircle, Undo2, LogOut, User, Settings, KeyRound, HeartHandshake,
  Rows3, Rows2, Folder, Calendar, Info, ArrowLeft, Briefcase, Baby, ImagePlus,
  Moon, Sun, Camera, Cake,
} from "lucide-react";

const DensityContext = createContext({ density: "padrao" });

/* =================================================================
   TOKENS — documento "Identidade visual e sistema de design" MDCA 1.0
==================================================================*/
/* Paletas — a interface usa variáveis CSS (var(--c-*)) para que o modo escuro
   troque todas as cores sem mexer nos estilos inline de cada tela. */
const PALETA_CLARA = {
  g50: "#EAF5EC", g100: "#CDE8D3", g200: "#A3D5AE", g300: "#6FBC81",
  g400: "#45A65D", g500: "#2E7D32", g600: "#256B2A", g700: "#1C5220",
  g800: "#123816", g900: "#0A2210",
  sec: "#F3E4CA", secSoft: "#FAF3E6",
  n0: "#FFFFFF", n25: "#FAFAF9", n50: "#F4F5F4", n100: "#E8EAE9",
  n200: "#D5D8D6", n300: "#B4B9B6", n400: "#8A918D", n500: "#6A716D",
  n600: "#4F5551", n700: "#3A3F3C", n800: "#232725", n900: "#141715",
  danger: "#C0271B", dangerBg: "#FDF0EF", dangerBorder: "#F7DBD8",
  warning: "#B25E00", warningBg: "#FDF3D0", warningBorder: "#F0E0A8",
  info: "#1257A5", infoBg: "#E8F1FC", infoBorder: "#CFE1F5",
  success: "#256B2A", successBg: "#EAF5EC", successBorder: "#CDE8D3",
  rosa: "#A0285F", rosaBg: "#FDEBF3", violeta: "#5B3DB0", violetaBg: "#EFEBFB",
};

// Tema escuro: neutros invertidos, verdes claros viram texto/realce e superfícies ficam levemente esverdeadas.
const PALETA_ESCURA = {
  g50: "#17301C", g100: "#1F4026", g200: "#2C5A35", g300: "#4C9A5F",
  g400: "#5DBB74", g500: "#3A9442", g600: "#2E7D32", g700: "#8FD19D",
  g800: "#BFE6C7", g900: "#0A2210",
  sec: "#1D211F", secSoft: "#131614",
  n0: "#1A1D1B", n25: "#171A18", n50: "#222624", n100: "#2C312E",
  n200: "#3C423E", n300: "#59615C", n400: "#7C847F", n500: "#98A09B",
  n600: "#B2B8B4", n700: "#C9CEC9", n800: "#E0E3E0", n900: "#F1F3F1",
  danger: "#F07167", dangerBg: "#3A1816", dangerBorder: "#5A2622",
  warning: "#E8A24C", warningBg: "#3A2C10", warningBorder: "#5A4418",
  info: "#6AAAEE", infoBg: "#14263F", infoBorder: "#1F3C63",
  success: "#6FBC81", successBg: "#17301C", successBorder: "#24472B",
  rosa: "#F08CB8", rosaBg: "#3A1A2A", violeta: "#B6A2F2", violetaBg: "#231C3D",
};

const col = Object.fromEntries(Object.keys(PALETA_CLARA).map((k) => [k, `var(--c-${k})`]));

// Cores que NÃO mudam com o tema: barra superior, capas de projeto e texto sobre fundo verde.
const fx = {
  g100: "#CDE8D3", g200: "#A3D5AE", g300: "#6FBC81", g400: "#45A65D", g500: "#2E7D32",
  g700: "#1C5220", g800: "#123816", g900: "#0A2210", branco: "#FFFFFF",
};

const cssVars = (paleta) => Object.entries(paleta).map(([k, v]) => `--c-${k}: ${v};`).join(" ");

/* =================================================================
   TEMA (claro / escuro) — a escolha fica salva no navegador
==================================================================*/
const TEMA_KEY = "mdca-tema";
function temaInicial() {
  try {
    const salvo = localStorage.getItem(TEMA_KEY);
    if (salvo === "dark" || salvo === "light") return salvo;
  } catch { /* armazenamento indisponível: segue a preferência do sistema */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const type = {
  display: { fontFamily: "'Instrument Sans'", fontSize: 36, lineHeight: "40px", letterSpacing: "-0.025em", fontWeight: 600 },
  t1: { fontFamily: "'Instrument Sans'", fontSize: 28, lineHeight: "34px", letterSpacing: "-0.02em", fontWeight: 600 },
  t2: { fontFamily: "'Instrument Sans'", fontSize: 22, lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: 600 },
  t3: { fontFamily: "'IBM Plex Sans'", fontSize: 18, lineHeight: "24px", fontWeight: 600 },
  destaque: { fontFamily: "'IBM Plex Sans'", fontSize: 16, lineHeight: "22px", fontWeight: 500 },
  corpo: { fontFamily: "'IBM Plex Sans'", fontSize: 15, lineHeight: "22px", fontWeight: 400 },
  corpoCompacto: { fontFamily: "'IBM Plex Sans'", fontSize: 14, lineHeight: "20px", fontWeight: 400 },
  legenda: { fontFamily: "'IBM Plex Sans'", fontSize: 13, lineHeight: "18px", fontWeight: 400 },
  rotulo: { fontFamily: "'IBM Plex Sans'", fontSize: 11, lineHeight: "14px", letterSpacing: "0.06em", fontWeight: 600, textTransform: "uppercase" },
  numerico: { fontFamily: "'IBM Plex Mono'", fontSize: 14, lineHeight: "20px", fontWeight: 500, fontVariantNumeric: "tabular-nums" },
};

const sp = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s7: 48, s8: 64 };
const radius = { r1: 4, r2: 8, r3: 12, pill: 999 };
const shadow = {
  s1: "0 1px 2px rgba(20,23,21,.06)",
  s2: "0 4px 12px rgba(20,23,21,.10)",
  s3: "0 16px 40px rgba(20,23,21,.16)",
};

const fmtBRL = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataLocalISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const periodoInicial = (tipo = "mes") => ({ tipo, dia: dataLocalISO(), mes: dataLocalISO().slice(0, 7), ano: new Date().getFullYear(), inicio: `${dataLocalISO().slice(0, 7)}-01`, fim: dataLocalISO() });
const intervaloPeriodo = (periodo) => {
  if (periodo.tipo === "dia") return [periodo.dia, periodo.dia];
  if (periodo.tipo === "mes") {
    const [ano, mes] = periodo.mes.split("-").map(Number);
    return [`${periodo.mes}-01`, dataLocalISO(new Date(ano, mes, 0))];
  }
  if (periodo.tipo === "ano") return [`${periodo.ano}-01-01`, `${periodo.ano}-12-31`];
  if (periodo.tipo === "personalizado") return [periodo.inicio, periodo.fim];
  return ["", ""];
};
const dataBR = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
const resumoPeriodo = (periodo) => {
  const [inicio, fim] = intervaloPeriodo(periodo);
  if (periodo.tipo === "todos") return "Todo o período";
  if (periodo.tipo === "dia") return dataBR(inicio);
  if (periodo.tipo === "mes") {
    const [ano, mes] = periodo.mes.split("-").map(Number);
    return `${MESES[mes - 1]} de ${ano}`;
  }
  if (periodo.tipo === "ano") return `Ano de ${periodo.ano}`;
  return `${dataBR(inicio) || "início"} a ${dataBR(fim) || "hoje"}`;
};

function SeletorPeriodo({ periodo, onChange, id, permitirTodos = false, permitirPersonalizado = false }) {
  const opcoes = [
    ...(permitirTodos ? [["todos", "Todos"]] : []),
    ["dia", "Dia"], ["mes", "Mês"], ["ano", "Ano"],
    ...(permitirPersonalizado ? [["personalizado", "Intervalo"]] : []),
  ];
  const atualizar = (campo, valor) => {
    if (["dia", "mes", "ano"].includes(campo) && !valor) return;
    onChange({ ...periodo, [campo]: valor });
  };
  return <div className="financeiro-period-picker">
    <div className="financeiro-period-modes" role="group" aria-label="Tipo de período">
      {opcoes.map(([valor, rotulo]) => <button key={valor} type="button" className={periodo.tipo === valor ? "active" : ""} aria-pressed={periodo.tipo === valor} onClick={() => atualizar("tipo", valor)}>{rotulo}</button>)}
    </div>
    {periodo.tipo === "dia" && <label htmlFor={`${id}-dia`}>Escolha o dia<input id={`${id}-dia`} type="date" value={periodo.dia} onChange={(e) => atualizar("dia", e.target.value)} /></label>}
    {periodo.tipo === "mes" && <label htmlFor={`${id}-mes`}>Escolha o mês<input id={`${id}-mes`} type="month" value={periodo.mes} onChange={(e) => atualizar("mes", e.target.value)} /></label>}
    {periodo.tipo === "ano" && <label htmlFor={`${id}-ano`}>Ano<input id={`${id}-ano`} type="number" min="2000" max="2100" value={periodo.ano} onChange={(e) => atualizar("ano", Number(e.target.value))} /></label>}
    {periodo.tipo === "personalizado" && <div className="financeiro-period-range">
      <label htmlFor={`${id}-inicio`}>De<input id={`${id}-inicio`} type="date" value={periodo.inicio} max={periodo.fim || undefined} onChange={(e) => atualizar("inicio", e.target.value)} /></label>
      <label htmlFor={`${id}-fim`}>Até<input id={`${id}-fim`} type="date" value={periodo.fim} min={periodo.inicio || undefined} onChange={(e) => atualizar("fim", e.target.value)} /></label>
    </div>}
  </div>;
}
const hoje = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function exportCSV(rows, columns, filename) {
  const head = columns.map((c) => c.label).join(";");
  const body = rows.map((r) => columns.map((c) => `"${String(c.csv ? c.csv(r) : r[c.key] ?? "").replace(/"/g, '""')}"`).join(";"));
  const blob = new Blob(["\uFEFF" + [head, ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* =================================================================
   DADOS INICIAIS
==================================================================*/
const PERFIS = {
  financeiro: { label: "Financeiro", cor: col.g600 },
  administrativo: { label: "Administrativo", cor: col.info },
  psicologo: { label: "Psicólogo", cor: col.warning },
};

// Datas de nascimento de exemplo, calculadas a partir de hoje para os aniversários
// sempre aparecerem perto da data atual no calendário (idade atual, dias até o aniversário).
const nascimentoEm = (idadeAtual, diasAteAniversario) => {
  const d = new Date();
  d.setDate(d.getDate() + diasAteAniversario);
  return `${d.getFullYear() - idadeAtual - 1}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const CONTAS_INICIAIS = [
  { id: 1, nome: "Camila Moraes", email: "financeiro@mdca.org.br", senha: "mdca", acessos: ["financeiro"], perfil: "financeiro", projetos: [1, 2], nascimento: nascimentoEm(34, 12) },
  { id: 2, nome: "Rui Albuquerque", email: "adm@mdca.org.br", senha: "mdca", acessos: ["administrativo"], perfil: "administrativo", superior: true, projetos: [1, 2, 3], nascimento: nascimentoEm(41, 27) },
  { id: 3, nome: "Marina Prado", email: "psicologia@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [1, 3], nascimento: nascimentoEm(29, 1) },
  { id: 4, nome: "Tiago Nunes", email: "tiago@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [2], nascimento: nascimentoEm(37, 45) },
];

const PROJETOS_INICIAIS = [
  { id: 1, nome: "Reforço escolar — Mathias Velho", coordenador: "Camila Moraes", status: "Em andamento", inicio: "02/02", tarefas: 12, anotacoes: 5, progresso: 65, atualizado: "Atualizado há 1 dia", capa: fx.g400 },
  { id: 2, nome: "Oficina de música — Guajuviras", coordenador: "Rui Albuquerque", status: "Em andamento", inicio: "15/03", tarefas: 8, anotacoes: 3, progresso: 30, atualizado: "Atualizado há 3 dias", capa: fx.g500 },
  { id: 3, nome: "Acolhimento psicossocial", coordenador: "Marina Prado", status: "Em andamento", inicio: "08/04", tarefas: 4, anotacoes: 1, progresso: 10, atualizado: "Atualizado hoje", capa: fx.g700 },
];

const CONTAS_FINANCEIRAS_INICIAIS = [
  { id: 1, projetoId: 1, nome: "Conta corrente — Reforço escolar" },
  { id: 2, projetoId: 1, nome: "Poupança — Reforço escolar" },
  { id: 3, projetoId: 1, nome: "Caixa — Reforço escolar" },
  { id: 4, projetoId: 2, nome: "Conta corrente — Oficina de música" },
  { id: 5, projetoId: 2, nome: "Poupança — Oficina de música" },
  { id: 6, projetoId: 2, nome: "Caixa — Oficina de música" },
  { id: 7, projetoId: 3, nome: "Conta corrente — Acolhimento" },
  { id: 8, projetoId: 3, nome: "Caixa — Acolhimento" },
  { id: 9, projetoId: null, nome: "Conta corrente — Financeiro geral" },
  { id: 10, projetoId: null, nome: "Caixa — Financeiro geral" },
];
const contasDoProjeto = (contas, projetoId) => contas.filter((conta) => conta.projetoId === (projetoId ? Number(projetoId) : null));

const CRIANCAS_INICIAIS = [
  { id: 1, nome: "Ana Clara Souza", idade: 9, nascimento: nascimentoEm(9, 5), responsavel: "Maria Souza", projetoId: 1 },
  { id: 2, nome: "Bruno M. R.", idade: 11, nascimento: nascimentoEm(11, 20), responsavel: "José Ribeiro", projetoId: 1 },
  { id: 3, nome: "Carla T. P.", idade: 8, nascimento: nascimentoEm(8, 34), responsavel: "Patrícia Pires", projetoId: 2 },
  { id: 4, nome: "Diego A. L.", idade: 13, nascimento: nascimentoEm(13, 62), responsavel: "Ana Lima", projetoId: 3 },
];

// Listas fixas do banco de dados usadas nos campos "pílula" da Ficha de Evolução
const PROGRAMAS = ["Reforço Escolar", "Oficina de Música", "Acolhimento Psicossocial", "Esporte e Lazer"];
const TECNICOS = ["Luana Pacheco da Silva", "Marina Prado", "Tiago Nunes", "Rui Albuquerque"];

const ANO_ATUAL_DEMO = new Date().getFullYear();
const MES_ATUAL_DEMO = new Date().getMonth() + 1;
const RUBRICAS_DESPESA_DEMO = ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"];
const DESCRICOES_DESPESA_DEMO = ["Materiais para oficinas", "Transporte de participantes", "Atividades do projeto", "Manutenção do espaço", "Serviços de apoio"];
// Lançamentos da própria lista alimentam os gráficos; cada mês tem datas, projetos e rubricas diferentes.
const LANCAMENTOS_HISTORICOS_DEMO = [ANO_ATUAL_DEMO - 2, ANO_ATUAL_DEMO - 1, ANO_ATUAL_DEMO].flatMap((ano, indiceAno) =>
  Array.from({ length: ano === ANO_ATUAL_DEMO ? MES_ATUAL_DEMO : 12 }, (_, indiceMes) => {
    const mes = indiceMes + 1;
    const mm = String(mes).padStart(2, "0");
    const atual = ano === ANO_ATUAL_DEMO && mes === MES_ATUAL_DEMO;
    const dias = atual ? [1, 2, 3, 5, 6, 7] : [2, 5, 8, 13, 21, 25];
    const modelos = [
      { descricao: "Doação mensal — Instituto Aurora", rubrica: "Doação PJ", valor: 5200 + indiceAno * 700 + indiceMes * 180, projetoId: 1 },
      { descricao: DESCRICOES_DESPESA_DEMO[indiceMes % 5], rubrica: RUBRICAS_DESPESA_DEMO[indiceMes % 5], valor: -(1700 + indiceAno * 160 + indiceMes * 85), projetoId: 1 },
      { descricao: "Doações da comunidade", rubrica: "Doação PF", valor: 2600 + indiceAno * 350 + ((indiceMes * 290) % 1500), projetoId: 2 },
      { descricao: DESCRICOES_DESPESA_DEMO[(indiceMes + 1) % 5], rubrica: RUBRICAS_DESPESA_DEMO[(indiceMes + 1) % 5], valor: -(1200 + indiceAno * 130 + ((indiceMes * 175) % 950)), projetoId: 2 },
      { descricao: "Apoio institucional ao projeto", rubrica: "Doação PJ", valor: 1900 + indiceAno * 260 + ((indiceMes * 235) % 1100), projetoId: 3 },
      { descricao: DESCRICOES_DESPESA_DEMO[(indiceMes + 2) % 5], rubrica: RUBRICAS_DESPESA_DEMO[(indiceMes + 2) % 5], valor: -(900 + indiceAno * 110 + ((indiceMes * 145) % 800)), projetoId: 3 },
    ];
    return modelos.flatMap((modelo, indice) => {
      if (atual && dias[indice] > new Date().getDate()) return [];
      const dd = String(dias[indice]).padStart(2, "0");
      return [{ ...modelo, id: 2000 + indiceAno * 1000 + mes * 10 + indice, data: `${dd}/${mm}`, dataISO: `${ano}-${mm}-${dd}`, status: modelo.valor > 0 ? "Recebido" : "Pago" }];
    });
  }).flat()
);

const PENDENCIAS_DEMO = [
  { id: 1301, dias: 2, descricao: "Material para oficinas", rubrica: "Material didático", valor: -1450, projetoId: 1, status: "A pagar" },
  { id: 1302, dias: 5, descricao: "Doação — campanha do mês", rubrica: "Doação PF", valor: 2800, projetoId: 2, status: "A receber" },
  { id: 1303, dias: 9, descricao: "Transporte das atividades", rubrica: "Logística", valor: -690, projetoId: 3, status: "A pagar" },
].map((p) => {
  const vencimento = new Date();
  vencimento.setDate(vencimento.getDate() + p.dias);
  return { ...p, data: hoje(), dataISO: dataLocalISO(), vencimentoISO: dataLocalISO(vencimento) };
});

const LANCAMENTOS_INICIAIS = [
  { id: 1, data: "03/07", dataISO: "2026-07-03", descricao: "Kit escolar — 120 unidades", rubrica: "Material didático", status: "Pago", valor: -4320, projetoId: 1 },
  { id: 2, data: "08/07", dataISO: "2026-07-08", descricao: "Doação recorrente — Instituto Aurora", rubrica: "Doação PJ", status: "Recebido", valor: 12000, projetoId: 1 },
  { id: 3, data: "15/07", dataISO: "2026-07-15", descricao: "Transporte — visita de campo", rubrica: "Logística", status: "Aguardando NF", valor: -860, projetoId: 3 },
  { id: 4, data: "22/07", dataISO: "2026-07-22", descricao: "Reembolso — oficina de música", rubrica: "Atividades", status: "Vencido", valor: -1175.4, projetoId: 2 },
  { id: 5, data: "25/07", dataISO: "2026-07-25", descricao: "Doação — campanha de inverno", rubrica: "Doação PF", status: "Recebido", valor: 3200, projetoId: 2 },
  { id: 6, data: "27/07", dataISO: "2026-07-27", descricao: "Manutenção — sede administrativa", rubrica: "Manutenção", status: "Pago", valor: -980, projetoId: 2 },
  { id: 7, data: "29/07", dataISO: "2026-07-29", descricao: "Kit de higiene — 80 unidades", rubrica: "Material didático", status: "Aguardando NF", valor: -1540, projetoId: 3 },
  { id: 8, data: "31/07", dataISO: "2026-07-31", descricao: "Consultoria contábil", rubrica: "Serviços", status: "Pago", valor: -2100, projetoId: 1 },
  ...LANCAMENTOS_HISTORICOS_DEMO,
  ...PENDENCIAS_DEMO,
].map((lancamento) => {
  const contas = contasDoProjeto(CONTAS_FINANCEIRAS_INICIAIS, lancamento.projetoId);
  return {
    ...lancamento,
    contaFinanceiraId: contas[lancamento.id % contas.length]?.id,
    fonteRecurso: lancamento.valor > 0 ? "Doações" : "Recursos próprios",
    formaPagamento: lancamento.valor > 0 ? "PIX" : "Transferência",
  };
});

const ATENDIMENTOS_INICIAIS = [
  { id: 1, data: "10/07", crianca: "Ana L. S.", psicologo: "Marina Prado", projetoId: 3, tipo: "Individual", status: "Concluído" },
  { id: 2, data: "17/07", crianca: "Bruno M. R.", psicologo: "Marina Prado", projetoId: 1, tipo: "Familiar", status: "Concluído" },
  { id: 3, data: "05/08", crianca: "Carla T. P.", psicologo: "Tiago Nunes", projetoId: 2, tipo: "Individual", status: "Agendado" },
];

const STATUS_META = {
  "Pago": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recebido": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Aguardando NF": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Vencido": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
  "A pagar": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "A receber": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Em andamento": { bg: col.g50, text: col.g700, border: col.g100 },
  "Encerrado": { bg: col.n50, text: col.n600, border: col.n200 },
  "Concluído": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Agendado": { bg: col.infoBg, text: col.info, border: col.infoBorder },
  "Pendente": { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  "Aprovado": { bg: col.successBg, text: col.success, border: col.successBorder },
  "Recusado": { bg: col.dangerBg, text: col.danger, border: col.dangerBorder },
};
const STATUS_GASTO = ["Pago", "A pagar", "Aguardando NF", "Vencido"];
const STATUS_ENTRADA = ["Recebido", "A receber", "Vencido"];
const STATUS_LANCAMENTO = [...new Set([...STATUS_GASTO, ...STATUS_ENTRADA])];
const CATEGORIAS_SAIDA = ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"];
const CATEGORIAS_ENTRADA = ["Doação PJ", "Doação PF", "Eventos", "Editais e convênios", "Outras entradas"];
const RUBRICAS = [...CATEGORIAS_SAIDA, ...CATEGORIAS_ENTRADA];
const FONTES_RECURSO = ["Doações", "Edital ou convênio", "Recursos próprios", "Outra fonte"];
const FORMAS_PAGAMENTO = ["PIX", "Boleto", "Transferência", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Cheque", "Outra"];
const STATUS_CADASTRO = { saida: ["Pago", "A pagar"], entrada: ["Recebido", "A receber"] };
const arquivoComprovanteValido = (arquivo) => ["application/pdf", "image/jpeg", "image/png"].includes(arquivo?.type) && arquivo.size <= 10 * 1024 * 1024;

const NAV = {
  financeiro: {
    label: "Financeiro", icon: Receipt,
    items: [
      { key: "painel", label: "Home", icon: Home },
      { key: "lancamentos", label: "Lançamentos", icon: Receipt },
      { key: "projetos", label: "Projetos", icon: FolderKanban },
      { key: "prestacao", label: "Prestação de contas", icon: FileText },
      { key: "calendario", label: "Calendário", icon: Calendar },
    ],
  },
  administrativo: {
    label: "Administrativo", icon: ShieldCheck,
    items: [
      { key: "painel", label: "Home", icon: Home },
      { key: "pessoas", label: "Pessoas e acessos", icon: Users },
      { key: "funcionarios", label: "Funcionários", icon: Briefcase },
      { key: "psicologos", label: "Psicólogos", icon: HeartHandshake },
      { key: "criancas", label: "Crianças", icon: Baby },
      { key: "solicitacoes", label: "Solicitações de acesso", icon: KeyRound },
      { key: "calendario", label: "Calendário", icon: Calendar },
      { key: "fichas", label: "Fichas", icon: FileText },
    ],
  },
  psicologia: {
    label: "Psicologia", icon: HeartHandshake,
    items: [
      { key: "atendimentos", label: "Atendimentos", icon: ClipboardList },
      { key: "meusprojetos", label: "Meus projetos", icon: FolderKanban },
      { key: "calendario", label: "Calendário", icon: Calendar },
      { key: "fichas", label: "Fichas", icon: FileText },
      { key: "acesso", label: "Solicitar acesso", icon: KeyRound },
    ],
  },
};

/* =================================================================
   HOOKS E PRIMITIVOS
==================================================================*/
function usePopoverClose(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);
  return ref;
}

function Logo({ variant = "full" }) {
  const mono = (
    <div style={{ width: 32, height: 32, borderRadius: radius.r2, background: col.g500, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ ...type.t3, color: fx.branco, fontFamily: "'Instrument Sans'" }}>M</span>
    </div>
  );
  if (variant === "mono") return mono;
  return <img src={logoMdca} alt="MDCA" width={137} height={50} style={{ display: "block" }} />;
}

function Tag({ label, tone }) {
  const m = STATUS_META[label] || tone || { bg: col.n50, text: col.n600, border: col.n200 };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", height: 20, padding: "0 10px", borderRadius: radius.pill, background: m.bg, color: m.text, border: `1px solid ${m.border}`, ...type.legenda, fontWeight: 500, whiteSpace: "nowrap" }}>
      {label}
    </span>
  );
}

function PerfilTag({ perfil }) {
  const map = {
    financeiro: { bg: col.g50, text: col.g700, border: col.g100 },
    administrativo: { bg: col.infoBg, text: col.info, border: col.infoBorder },
    psicologo: { bg: col.warningBg, text: col.warning, border: col.warningBorder },
    psicologia: { bg: col.warningBg, text: col.warning, border: col.warningBorder },
  };
  return <Tag label={PERFIS[perfil]?.label || perfil} tone={map[perfil]} />;
}

function Button({ variant = "primario", icon: Icon, children, onClick, disabled, type: tipoBotao = "button", full, small, aria }) {
  const variants = {
    primario: { background: col.g600, color: fx.branco },
    secundario: { background: col.secSoft, color: col.n900, border: `1px solid ${col.n200}` },
    terciario: { background: col.g50, color: col.g700 },
    destrutivo: { background: col.dangerBg, color: col.danger, border: `1px solid ${col.dangerBorder}` },
  };
  return (
    <button
      type={tipoBotao} disabled={disabled} onClick={onClick} className="mdca-focus" {...aria}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: sp.s2,
        height: small ? 32 : 40, padding: small ? "0 12px" : "0 16px", borderRadius: radius.r2,
        border: "1px solid transparent", cursor: disabled ? "not-allowed" : "pointer",
        ...(small ? type.corpoCompacto : type.destaque), fontWeight: 500,
        width: full ? "100%" : undefined, opacity: disabled ? 0.5 : 1, whiteSpace: "nowrap",
        transition: "filter 140ms cubic-bezier(.4,0,.2,1)", ...variants[variant],
      }}
      onMouseDown={(e) => { if (!disabled) e.currentTarget.style.filter = "brightness(0.94)"; }}
      onMouseUp={(e) => { e.currentTarget.style.filter = "none"; }}
      onMouseLeave={(e) => { e.currentTarget.style.filter = "none"; }}
    >
      {Icon && <Icon size={small ? 14 : 16} />}
      {children}
    </button>
  );
}

function Field({ label, optional, error, children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s1, flex: 1, minWidth: 0 }}>
      <label style={{ ...type.destaque, color: col.n900 }}>
        {label} {optional && <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span>}
      </label>
      {children}
      {error && (
        <span style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4 }}>
          <AlertCircle size={13} /> {error}
        </span>
      )}
    </div>
  );
}

const inputStyle = (err) => ({
  height: 40, borderRadius: radius.r2, border: `1px solid ${err ? col.danger : col.n200}`,
  padding: "0 12px", ...type.corpo, color: col.n900, background: col.n0, outline: "none", width: "100%",
});

function PageHeader({ title, subtitle, children }) {
  const temAcoes = Children.toArray(children).length > 0;
  if (!title && !temAcoes) return null;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
      {title && (
        <div>
          <h1 style={{ ...type.t1, color: col.n900, margin: 0 }}>{title}</h1>
          {subtitle && <p style={{ ...type.corpoCompacto, color: col.n500, margin: "4px 0 0" }}>{subtitle}</p>}
        </div>
      )}
      {temAcoes && <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap", marginLeft: "auto" }}>{children}</div>}
    </div>
  );
}

function Avatar({ nome, foto, size = 32, borda = 2 }) {
  const iniciais = nome.split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const base = { width: size, height: size, borderRadius: radius.pill, border: `${borda}px solid ${col.g400}`, flexShrink: 0, display: "block" };
  if (foto) return <img src={foto} alt={`Foto de ${nome}`} style={{ ...base, objectFit: "cover" }} />;
  return (
    <div aria-hidden="true" style={{ ...base, background: col.g100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <span style={{ ...type.legenda, fontSize: Math.max(11, Math.round(size * 0.36)), fontWeight: 600, color: col.g700 }}>{iniciais}</span>
    </div>
  );
}

// Recorta a foto no centro (quadrada) e reduz para 256 px, para não pesar na memória.
function prepararFotoPerfil(arquivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const T = 256;
      const canvas = document.createElement("canvas");
      canvas.width = T; canvas.height = T;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, T, T);
      const lado = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, T, T);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("imagem inválida")); };
    img.src = url;
  });
}

function Saudacao({ nome }) {
  const primeiroNome = nome.trim().split(/\s+/)[0];
  const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <div>
      <h1 style={{ ...type.t1, color: col.n900, margin: 0 }}>Olá, {primeiroNome}</h1>
      <p style={{ ...type.corpoCompacto, color: col.n500, margin: "4px 0 0" }}>{data.charAt(0).toUpperCase() + data.slice(1)}</p>
    </div>
  );
}

function Card({ children, padding = 0 }) {
  return (
    <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s1, overflow: "hidden", padding }}>
      {children}
    </div>
  );
}

function EmptyState({ title, action, onAction, tone = "primeiro" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 440 }}>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{title}</p>
      {action && (
        <Button variant={tone === "filtro" ? "secundario" : "primario"} icon={tone === "filtro" ? Filter : Plus} onClick={onAction}>{action}</Button>
      )}
    </div>
  );
}

function RestrictedState({ texto, onRequestAccess, requested }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 480 }}>
      <div style={{ width: 40, height: 40, borderRadius: radius.r2, background: col.secSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Lock size={18} color={col.n500} />
      </div>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{texto}</p>
      {onRequestAccess && (
        <Button variant="secundario" onClick={onRequestAccess} disabled={requested}>
          {requested ? "Solicitação enviada" : "Solicitar acesso"}
        </Button>
      )}
    </div>
  );
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, background: col.dangerBg, border: `1px solid ${col.dangerBorder}`, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
        <AlertCircle size={16} color={col.danger} />
        <span style={{ ...type.corpoCompacto, color: col.n900 }}>{message}</span>
      </div>
      <button className="mdca-focus" onClick={onRetry} style={{ ...type.destaque, color: col.danger, background: "none", border: "none", cursor: "pointer" }}>Tentar novamente</button>
    </div>
  );
}

function Toast({ toast, onUndo }) {
  if (!toast) return null;
  return (
    <div className="mdca-toast-in" style={{ position: "fixed", right: 24, bottom: 24, background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 95 }}>
      <CheckCircle2 size={16} color={col.g300} />
      <span style={{ ...type.corpoCompacto }}>{toast.message}</span>
      {toast.undo && (
        <button className="mdca-focus" onClick={onUndo} style={{ background: "none", border: "none", color: col.g300, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, ...type.destaque }}>
          <Undo2 size={14} /> Desfazer
        </button>
      )}
    </div>
  );
}

function Modal({ title, message, confirmLabel = "Confirmar", variant = "destrutivo", onCancel, onConfirm, confirmDisabled = false, children, width = 460, stickyActions = false, extraAction }) {
  useEffect(() => {
    const aoTeclar = (e) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onCancel]);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(20,23,21,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: sp.s4 }} onClick={onCancel}>
      <div className="mdca-modal-in" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ background: col.sec, borderRadius: radius.r3, boxShadow: shadow.s3, width, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>{title}</h3>
          <button className="mdca-focus" aria-label="Fechar" onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}><X size={18} color={col.n500} /></button>
        </div>
        {message && <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{message}</p>}
        {children}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: sp.s3, marginTop: sp.s2, ...(stickyActions ? { position: "sticky", bottom: -sp.s5, background: col.sec, padding: "12px 0 0", zIndex: 1 } : {}) }}>
          <Button variant="secundario" onClick={onCancel}>Cancelar</Button>
          {extraAction && <Button variant="secundario" onClick={extraAction.onClick} disabled={extraAction.disabled}>{extraAction.label}</Button>}
          <Button variant={variant} icon={variant === "destrutivo" ? Trash2 : undefined} onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

/* =================================================================
   TABELA DE DADOS — ordenação por qualquer coluna + busca + filtro
==================================================================*/
function FilterPopover({ opcoes, selecionados, onToggle, onLimpar, titulo }) {
  return (
    <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 40, padding: sp.s3 }}>
      <div style={{ ...type.rotulo, color: col.n500, padding: "4px 8px" }}>{titulo}</div>
      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {opcoes.map((o) => (
          <label key={o} style={{ display: "flex", alignItems: "center", gap: sp.s2, padding: "6px 8px", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
            <input type="checkbox" checked={selecionados.includes(o)} onChange={() => onToggle(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
      {selecionados.length > 0 && (
        <button className="mdca-focus" onClick={onLimpar} style={{ width: "100%", background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.legenda, fontWeight: 500, textAlign: "left", padding: "6px 8px" }}>Limpar filtro</button>
      )}
    </div>
  );
}

function DataTable({
  columns, rows, getId = (r) => r.id, onRowClick, selectable, loading,
  searchPlaceholder = "Buscar", searchKeys, filtro, emptyPrimeiro, onEmptyAction, emptyActionLabel,
  toolbarExtra, exportName, onExport, onToast, footerLabel = "registros", pageSize,
}) {
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState([]);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const [filtroValores, setFiltroValores] = useState([]);
  const [pagina, setPagina] = useState(1);
  const filtroRef = usePopoverClose(filtroAberto, () => setFiltroAberto(false));
  const { density } = useContext(DensityContext);
  const cellPad = density === "compacta" ? "6px 12px" : "10px 12px";

  const filtradas = useMemo(() => {
    let out = rows;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      out = out.filter((r) => (searchKeys || columns.map((c) => c.key)).some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
    }
    if (filtro && filtroValores.length) out = out.filter((r) => filtroValores.includes(filtro.valor(r)));
    if (sort.key) {
      const cdef = columns.find((c) => c.key === sort.key);
      out = [...out].sort((a, b) => {
        const va = cdef.sortValue ? cdef.sortValue(a) : a[sort.key];
        const vb = cdef.sortValue ? cdef.sortValue(b) : b[sort.key];
        if (typeof va === "number" && typeof vb === "number") return sort.dir === "asc" ? va - vb : vb - va;
        return sort.dir === "asc"
          ? String(va).localeCompare(String(vb), "pt-BR")
          : String(vb).localeCompare(String(va), "pt-BR");
      });
    }
    return out;
  }, [rows, busca, sort, filtroValores, columns, filtro, searchKeys]);

  const temFiltro = busca || filtroValores.length > 0;
  const paginas = pageSize ? Math.max(1, Math.ceil(filtradas.length / pageSize)) : 1;
  const paginaAtual = Math.min(pagina, paginas);
  const visiveis = pageSize ? filtradas.slice((paginaAtual - 1) * pageSize, paginaAtual * pageSize) : filtradas;

  function ordenar(key) {
    setPagina(1);
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  function toggleSel(id) {
    setSelecionados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sp.s3 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, flexWrap: "wrap" }}>
        <div style={{ position: "relative", width: 280, maxWidth: "100%" }}>
          <Search size={15} color={col.n400} style={{ position: "absolute", left: 10, top: 10 }} />
          <input className="mdca-focus" placeholder={searchPlaceholder} value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} style={{ ...inputStyle(false), paddingLeft: 32, height: 36 }} />
        </div>
        <div style={{ display: "flex", gap: sp.s3, alignItems: "center", flexWrap: "wrap" }}>
          {filtro && (
            <div ref={filtroRef} style={{ position: "relative" }}>
              <Button variant={filtroValores.length ? "terciario" : "secundario"} icon={Filter} onClick={() => setFiltroAberto((o) => !o)}>
                {filtro.label}{filtroValores.length ? ` (${filtroValores.length})` : ""}
              </Button>
              {filtroAberto && (
                <FilterPopover
                  titulo={filtro.label}
                  opcoes={filtro.opcoes}
                  selecionados={filtroValores}
                  onToggle={(o) => { setFiltroValores((f) => (f.includes(o) ? f.filter((x) => x !== o) : [...f, o])); setPagina(1); }}
                  onLimpar={() => { setFiltroValores([]); setFiltroAberto(false); setPagina(1); }}
                />
              )}
            </div>
          )}
          {exportName && (
            <Button variant="secundario" icon={Download} onClick={() => { if (onExport) onExport(); else { exportCSV(filtradas, columns.filter((c) => !c.acao), exportName); if (onToast) onToast("Exportação iniciada."); } }}>Exportar</Button>
          )}
          {toolbarExtra}
        </div>
      </div>

      <Card>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${col.n100}` }}>
                {selectable && <th style={{ width: 40, padding: "10px 12px" }}>
                  <input type="checkbox" checked={visiveis.length > 0 && visiveis.every((r) => selecionados.includes(getId(r)))} onChange={() => setSelecionados((atual) => {
                    const ids = visiveis.map(getId);
                    return ids.every((id) => atual.includes(id)) ? atual.filter((id) => !ids.includes(id)) : [...new Set([...atual, ...ids])];
                  })} />
                </th>}
                {columns.map((c) => (
                  <th key={c.key} style={{ textAlign: c.align || "left", padding: "10px 12px" }}>
                    {c.sortable === false ? (
                      <span style={{ ...type.rotulo, color: col.n500 }}>{c.label}</span>
                    ) : (
                      <button
                        className="mdca-focus" onClick={() => ordenar(c.key)}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 4, ...type.rotulo, color: sort.key === c.key ? col.g700 : col.n500 }}
                      >
                        {c.label}
                        {sort.key === c.key ? (sort.dir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : <ChevronDown size={13} color={col.n300} />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, r) => (
                    <tr key={r} style={{ borderBottom: `1px solid ${col.n100}` }}>
                      {Array.from({ length: columns.length + (selectable ? 1 : 0) }).map((__, i) => (
                        <td key={i} style={{ padding: "10px 12px" }}>
                          <div className="mdca-skeleton" style={{ height: 14, borderRadius: 4, width: "80%" }} />
                        </td>
                      ))}
                    </tr>
                  ))
                : visiveis.map((r, i) => {
                    const id = getId(r);
                    const sel = selecionados.includes(id);
                    const bg = sel ? col.g50 : i % 2 === 1 ? col.secSoft : col.sec;
                    return (
                      <tr
                        key={id}
                        onClick={onRowClick ? () => onRowClick(r) : undefined}
                        style={{ borderBottom: `1px solid ${col.n100}`, background: bg, cursor: onRowClick ? "pointer" : "default" }}
                        onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = col.n50; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = bg; }}
                      >
                        {selectable && (
                          <td style={{ padding: cellPad }} onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={sel} onChange={() => toggleSel(id)} />
                          </td>
                        )}
                        {columns.map((c) => (
                          <td key={c.key} style={{ padding: cellPad, textAlign: c.align || "left", ...(c.mono ? type.numerico : type.corpoCompacto), color: col.n900 }}
                            onClick={c.acao ? (e) => e.stopPropagation() : undefined}>
                            {c.render ? c.render(r) : r[c.key]}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
          </table>

          {!loading && filtradas.length === 0 && (
            temFiltro ? (
              <EmptyState tone="filtro" title="Nada corresponde a estes filtros." action="Limpar filtros" onAction={() => { setBusca(""); setFiltroValores([]); setPagina(1); }} />
            ) : (
              <EmptyState title={emptyPrimeiro || "Nada por aqui ainda."} action={emptyActionLabel} onAction={onEmptyAction} />
            )
          )}
        </div>

        {!loading && filtradas.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, flexWrap: "wrap", padding: `${sp.s3}px ${sp.s5}px`, borderTop: `1px solid ${col.n100}` }}>
            <span style={{ ...type.legenda, color: col.n500 }}>{pageSize ? (paginaAtual - 1) * pageSize + 1 : 1}–{pageSize ? Math.min(paginaAtual * pageSize, filtradas.length) : filtradas.length} de {filtradas.length} {footerLabel}</span>
            {pageSize && paginas > 1 && <div style={{ display: "flex", gap: sp.s2, alignItems: "center" }}>
              <Button small variant="secundario" disabled={paginaAtual === 1} onClick={() => setPagina(paginaAtual - 1)}>Anterior</Button>
              <span style={{ ...type.legenda, color: col.n600 }}>{paginaAtual} de {paginas}</span>
              <Button small variant="secundario" disabled={paginaAtual === paginas} onClick={() => setPagina(paginaAtual + 1)}>Próxima</Button>
            </div>}
            {sort.key && <span style={{ ...type.legenda, color: col.n400 }}>Ordenado por {columns.find((c) => c.key === sort.key)?.label.toLowerCase()} ({sort.dir === "asc" ? "crescente" : "decrescente"})</span>}
          </div>
        )}
      </Card>

      {selectable && selecionados.length > 0 && (
        <div className="mdca-panel-in" style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s5}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 60 }}>
          <span style={{ ...type.corpoCompacto }}>{selecionados.length} selecionado{selecionados.length > 1 ? "s" : ""}</span>
          <Button small variant="secundario" icon={Download} onClick={() => { exportCSV(rows.filter((r) => selecionados.includes(getId(r))), columns.filter((c) => !c.acao), exportName || "selecao.csv"); if (onToast) onToast("Exportação iniciada."); }}>Exportar</Button>
          <Button small variant="secundario" onClick={() => setSelecionados([])}>Limpar seleção</Button>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   MODAIS DE CRIAÇÃO
==================================================================*/
function NovoLancamentoModal({ projetos, contasFinanceiras, projetoInicial, onCancel, onCreate }) {
  const [f, setF] = useState({
    tipo: "saida", status: "Pago", descricao: "", valor: "", rubrica: "",
    dataISO: dataLocalISO(), vencimentoISO: "", projetoId: projetoInicial ? String(projetoInicial.id) : "",
    fonteRecurso: "", contaFinanceiraId: "", contato: "", formaPagamento: "", observacoes: "", comprovante: null,
  });
  const [erro, setErro] = useState(false);
  const [erroArquivo, setErroArquivo] = useState("");
  const valorNum = Number(String(f.valor).replace(",", "."));
  const pendente = ["A pagar", "A receber"].includes(f.status);
  const categorias = f.tipo === "saida" ? CATEGORIAS_SAIDA : CATEGORIAS_ENTRADA;
  const dataLancamento = pendente ? f.vencimentoISO : f.dataISO;
  const contasDisponiveis = contasDoProjeto(contasFinanceiras, f.projetoId);
  const contaValida = contasDisponiveis.some((conta) => String(conta.id) === String(f.contaFinanceiraId));
  const rotuloForma = f.tipo === "saida" ? (pendente ? "Forma de pagamento prevista" : "Forma de pagamento") : (pendente ? "Forma de recebimento prevista" : "Forma de recebimento");

  function submit() {
    if (!Number.isFinite(valorNum) || valorNum <= 0 || !f.rubrica || !dataLancamento || !f.fonteRecurso || !f.formaPagamento || !contaValida) { setErro(true); return; }
    onCreate({
      id: Date.now(), data: `${dataLancamento.slice(8, 10)}/${dataLancamento.slice(5, 7)}`,
      dataISO: dataLancamento, descricao: f.descricao.trim() || `${f.tipo === "saida" ? "Despesa" : "Entrada"} — ${f.rubrica}`,
      rubrica: f.rubrica, status: f.status, valor: f.tipo === "saida" ? -valorNum : valorNum,
      projetoId: f.projetoId ? Number(f.projetoId) : null,
      vencimentoISO: pendente ? f.vencimentoISO : undefined,
      fonteRecurso: f.fonteRecurso, contaFinanceiraId: Number(f.contaFinanceiraId), contato: f.contato.trim(),
      formaPagamento: f.formaPagamento,
      observacoes: f.observacoes.trim(), comprovante: f.comprovante,
    });
  }
  const set = (k) => (e) => { const value = e.target.value; setF((atual) => ({ ...atual, [k]: value })); };
  const mudarTipo = (tipo) => setF((atual) => ({ ...atual, tipo, status: tipo === "saida" ? "Pago" : "Recebido", rubrica: "", vencimentoISO: "", formaPagamento: "" }));

  return (
    <Modal title="Novo lançamento financeiro" onCancel={onCancel} onConfirm={submit} confirmLabel="Registrar lançamento" variant="primario" width={700}>
      <div className="financeiro-entry-form">
        <p className="financeiro-entry-intro">Registre uma movimentação realizada ou uma conta prevista para acompanhar o financeiro do MDCA.</p>
        <div className="financeiro-entry-type" role="group" aria-label="Tipo de lançamento">
          <button type="button" className={f.tipo === "saida" ? "active" : ""} aria-pressed={f.tipo === "saida"} onClick={() => mudarTipo("saida")}><ArrowUpRight size={17} /> Saída</button>
          <button type="button" className={f.tipo === "entrada" ? "active" : ""} aria-pressed={f.tipo === "entrada"} onClick={() => mudarTipo("entrada")}><ArrowDownRight size={17} /> Entrada</button>
        </div>

        <section className="financeiro-entry-section">
          <h4>Dados do lançamento</h4>
          <div className="financeiro-entry-grid">
            <Field label="Descrição" optional>
              <input className="mdca-focus" aria-label="Descrição do lançamento" style={inputStyle(false)} value={f.descricao} onChange={set("descricao")} placeholder={f.tipo === "saida" ? "Ex.: Materiais para oficina" : "Ex.: Doação para o projeto"} />
            </Field>
            <Field label="Valor (R$)" error={erro && !(valorNum > 0) ? "Informe um valor maior que zero." : undefined}>
              <input className="mdca-focus" aria-label="Valor do lançamento" inputMode="decimal" style={{ ...inputStyle(erro && !(valorNum > 0)), ...type.numerico }} value={f.valor} onChange={(e) => setF((atual) => ({ ...atual, valor: e.target.value.replace(/[^0-9,]/g, "") }))} placeholder="0,00" />
            </Field>
            <Field label="Categoria" error={erro && !f.rubrica ? "Selecione uma categoria." : undefined}>
              <select className="mdca-focus" aria-label="Categoria do lançamento" style={inputStyle(erro && !f.rubrica)} value={f.rubrica} onChange={set("rubrica")}>
                <option value="">Selecione a categoria</option>
                {categorias.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
              </select>
            </Field>
            <Field label="Projeto" optional>
              <select className="mdca-focus" aria-label="Projeto do lançamento" style={inputStyle(false)} value={f.projetoId} onChange={(e) => { const projetoId = e.target.value; setF((atual) => ({ ...atual, projetoId, contaFinanceiraId: "" })); }}>
                <option value="">Financeiro geral (sem projeto)</option>
                {projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="financeiro-entry-section">
          <h4>Situação e datas</h4>
          <div className="financeiro-entry-status" role="group" aria-label="Situação do lançamento">
            {STATUS_CADASTRO[f.tipo].map((status) => <button key={status} type="button" className={f.status === status ? "active" : ""} aria-pressed={f.status === status} onClick={() => setF((atual) => ({ ...atual, status }))}>{status}</button>)}
          </div>
          <div className="financeiro-entry-grid">
            <Field label={pendente ? (f.tipo === "saida" ? "Data de vencimento" : "Data prevista de recebimento") : (f.tipo === "saida" ? "Data do pagamento" : "Data do recebimento")} error={erro && !dataLancamento ? "Informe a data." : undefined}>
              <input className="mdca-focus" aria-label={pendente ? "Data prevista do lançamento" : "Data efetiva do lançamento"} type="date" style={inputStyle(erro && !dataLancamento)} value={dataLancamento} onChange={set(pendente ? "vencimentoISO" : "dataISO")} onInput={set(pendente ? "vencimentoISO" : "dataISO")} />
            </Field>
            <Field label="Fonte de recursos" error={erro && !f.fonteRecurso ? "Selecione a fonte de recursos." : undefined}>
              <select className="mdca-focus" aria-label="Fonte de recursos" style={inputStyle(erro && !f.fonteRecurso)} value={f.fonteRecurso} onChange={set("fonteRecurso")}>
                <option value="">Selecione a fonte</option>
                {FONTES_RECURSO.map((fonte) => <option key={fonte} value={fonte}>{fonte}</option>)}
              </select>
            </Field>
            <Field label={f.tipo === "saida" ? "Conta de saída" : "Conta de entrada"} error={erro && !contaValida ? "Selecione uma conta vinculada ao projeto." : undefined}>
              <select className="mdca-focus" aria-label="Conta financeira do lançamento" style={inputStyle(erro && !contaValida)} value={f.contaFinanceiraId} onChange={set("contaFinanceiraId")}>
                <option value="">Selecione a conta</option>
                {contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
              </select>
            </Field>
            <Field label={rotuloForma} error={erro && !f.formaPagamento ? "Selecione a forma de pagamento ou recebimento." : undefined}>
              <select className="mdca-focus" aria-label="Forma de pagamento ou recebimento" style={inputStyle(erro && !f.formaPagamento)} value={f.formaPagamento} onChange={set("formaPagamento")}>
                <option value="">Selecione a forma</option>
                {FORMAS_PAGAMENTO.map((forma) => <option key={forma} value={forma}>{forma}</option>)}
              </select>
            </Field>
          </div>
        </section>

        <section className="financeiro-entry-section">
          <h4>Informações complementares</h4>
          <div className="financeiro-entry-grid">
            <Field label={f.tipo === "saida" ? "Fornecedor ou favorecido" : "Doador ou origem"} optional>
              <input className="mdca-focus" aria-label="Contato do lançamento" style={inputStyle(false)} value={f.contato} onChange={set("contato")} placeholder={f.tipo === "saida" ? "Nome de quem recebeu" : "Nome de quem contribuiu"} />
            </Field>
          </div>
          <Field label="Observações" optional>
            <textarea className="mdca-focus" aria-label="Observações do lançamento" rows={3} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical" }} value={f.observacoes} onChange={set("observacoes")} placeholder="Detalhes úteis para a prestação de contas" />
          </Field>
          <Field label="Comprovante" optional error={erroArquivo}>
            <input className="mdca-focus financeiro-entry-file" aria-label="Comprovante do lançamento" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (!arquivo) return;
              if (!arquivoComprovanteValido(arquivo)) { setErroArquivo("Escolha PDF, JPG ou PNG de até 10 MB."); setF((atual) => ({ ...atual, comprovante: null })); e.target.value = ""; return; }
              setErroArquivo(""); setF((atual) => ({ ...atual, comprovante: arquivo }));
            }} />
            <span className="financeiro-entry-help">PDF, JPG ou PNG, até 10 MB. O arquivo fica disponível nesta sessão.</span>
          </Field>
        </section>
      </div>
    </Modal>
  );
}

function NovaPessoaModal({ projetos, pessoa, onCancel, onSave }) {
  const [f, setF] = useState(pessoa || { nome: "", email: "", perfil: "psicologo", projetos: [] });
  const [erro, setErro] = useState(false);

  function submit() {
    if (!f.nome.trim() || !f.email.trim()) { setErro(true); return; }
    onSave({
      ...f, id: f.id || Date.now(), nome: f.nome.trim(), email: f.email.trim(),
      senha: f.senha || "mdca",
      acessos: f.acessos || [f.perfil === "psicologo" ? "psicologia" : f.perfil],
    });
  }

  return (
    <Modal title={pessoa?.id ? "Editar pessoa" : "Cadastrar pessoa"} onCancel={onCancel} onConfirm={submit} confirmLabel={pessoa?.id ? "Salvar pessoa" : "Cadastrar pessoa"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <Field label="E-mail" error={erro && !f.email.trim() ? "Informe o e-mail." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.email.trim())} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="pessoa@mdca.org.br" />
        </Field>
        <Field label="Data de nascimento" optional>
          <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(false)} value={f.nascimento || ""} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
        </Field>
        <Field label="Perfil de acesso">
          <select
            className="mdca-focus" style={inputStyle(false)} value={f.perfil}
            onChange={(e) => setF({ ...f, perfil: e.target.value, acessos: [e.target.value === "psicologo" ? "psicologia" : e.target.value] })}
          >
            <option value="financeiro">Financeiro</option>
            <option value="administrativo">Administrativo</option>
            <option value="psicologo">Psicólogo</option>
          </select>
        </Field>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
          <label style={{ ...type.destaque, color: col.n900 }}>Projetos relacionados <span style={{ color: col.n500, fontWeight: 400 }}>(opcional)</span></label>
          <div style={{ border: `1px solid ${col.n200}`, borderRadius: radius.r2, padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {projetos.map((p) => (
              <label key={p.id} style={{ display: "flex", alignItems: "center", gap: sp.s2, cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}>
                <input
                  type="checkbox" checked={f.projetos.includes(p.id)}
                  onChange={() => setF({ ...f, projetos: f.projetos.includes(p.id) ? f.projetos.filter((x) => x !== p.id) : [...f.projetos, p.id] })}
                />
                {p.nome}
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function NovoProjetoModal({ onCancel, onCreate }) {
  const [nome, setNome] = useState("");
  const [coordenador, setCoordenador] = useState("");
  const [erro, setErro] = useState(false);
  return (
    <Modal title="Novo projeto" onCancel={onCancel} onConfirm={() => { if (!nome.trim()) { setErro(true); return; } onCreate({ id: Date.now(), nome: nome.trim(), coordenador: coordenador.trim() || "A definir", status: "Em andamento", inicio: hoje() }); }} confirmLabel="Criar projeto" variant="primario">
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" autoFocus style={inputStyle(erro && !nome.trim())} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Coordenação" optional>
          <input className="mdca-focus" style={inputStyle(false)} value={coordenador} onChange={(e) => setCoordenador(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function NovoAtendimentoModal({ projetos, usuario, onCancel, onCreate }) {
  const [f, setF] = useState({ crianca: "", projetoId: "", tipo: "Individual", status: "Agendado" });
  const [erro, setErro] = useState(false);
  return (
    <Modal
      title="Registrar atendimento" onCancel={onCancel} variant="primario" confirmLabel="Registrar atendimento"
      onConfirm={() => { if (!f.crianca.trim() || !f.projetoId) { setErro(true); return; } onCreate({ id: Date.now(), data: hoje(), crianca: f.crianca.trim(), psicologo: usuario.nome, projetoId: Number(f.projetoId), tipo: f.tipo, status: f.status }); }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Criança ou adolescente" error={erro && !f.crianca.trim() ? "Informe o primeiro nome e as iniciais." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.crianca.trim())} value={f.crianca} onChange={(e) => setF({ ...f, crianca: e.target.value })} placeholder="Ex.: Ana L. S." />
        </Field>
        <Field label="Projeto" error={erro && !f.projetoId ? "Selecione o projeto." : undefined}>
          <select className="mdca-focus" style={inputStyle(erro && !f.projetoId)} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>
            <option value="">Selecione o projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Tipo">
            <select className="mdca-focus" style={inputStyle(false)} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              <option>Individual</option><option>Familiar</option><option>Grupo</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="mdca-focus" style={inputStyle(false)} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option>Agendado</option><option>Concluído</option>
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/* =================================================================
   PAINEL LATERAL — detalhe do lançamento
==================================================================*/
function ConfigProjetoModal({ projeto, onCancel, onSave, onToast }) {
  const [nome, setNome] = useState(projeto.nome);
  const [coordenador, setCoordenador] = useState(projeto.coordenador || "");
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
    onSave({ ...projeto, nome: nome.trim(), coordenador: coordenador.trim() || "A definir", status, imagem });
  }

  return (
    <Modal title="Configurações do projeto" onCancel={onCancel} onConfirm={submit} confirmLabel="Salvar alterações" variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !nome.trim())} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Coordenação" optional>
          <input className="mdca-focus" style={inputStyle(false)} value={coordenador} onChange={(e) => setCoordenador(e.target.value)} />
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
          </div>
        </Field>
      </div>
    </Modal>
  );
}

function SidePanelLancamento({ record, projetos, contasFinanceiras, podeEditar, onClose, onSave, onRequestDelete }) {
  const [f, setF] = useState({ ...record, valorTexto: String(Math.abs(record.valor)).replace(".", ",") });
  const [error, setError] = useState(false);
  const [erroArquivo, setErroArquivo] = useState("");
  const precisaVencimento = ["A pagar", "A receber"].includes(f.status);
  const contasDisponiveis = contasDoProjeto(contasFinanceiras, f.projetoId);
  const contaValida = contasDisponiveis.some((conta) => String(conta.id) === String(f.contaFinanceiraId));
  const rotuloForma = record.valor < 0 ? (precisaVencimento ? "Forma de pagamento prevista" : "Forma de pagamento") : (precisaVencimento ? "Forma de recebimento prevista" : "Forma de recebimento");
  const atualizarData = (e) => { const valor = e.target.value; setF((atual) => ({ ...atual, [precisaVencimento ? "vencimentoISO" : "dataISO"]: valor })); };

  function salvar() {
    const n = Number(String(f.valorTexto).replace(",", "."));
    const dataISO = precisaVencimento ? f.vencimentoISO : f.dataISO;
    if (!Number.isFinite(n) || n <= 0 || !dataISO || !f.rubrica || !f.fonteRecurso || !f.formaPagamento || !contaValida) { setError(true); return; }
    setError(false);
    onSave({ ...record, descricao: f.descricao.trim() || `${record.valor < 0 ? "Despesa" : "Entrada"} — ${f.rubrica}`,
      dataISO, data: `${dataISO.slice(8, 10)}/${dataISO.slice(5, 7)}`, rubrica: f.rubrica, status: f.status,
      projetoId: f.projetoId ? Number(f.projetoId) : null, vencimentoISO: precisaVencimento ? f.vencimentoISO : undefined,
      fonteRecurso: f.fonteRecurso, contaFinanceiraId: Number(f.contaFinanceiraId), contato: f.contato?.trim() || "", formaPagamento: f.formaPagamento,
      observacoes: f.observacoes?.trim() || "", comprovante: f.comprovante || null,
      valor: record.valor < 0 ? -Math.abs(n) : Math.abs(n) });
  }

  return (
    <div className="mdca-panel-in" style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 440, maxWidth: "94vw", background: col.sec, boxShadow: shadow.s3, zIndex: 70, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>Lançamento</h3>
        <button className="mdca-focus" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}><X size={18} color={col.n500} /></button>
      </div>

      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4, overflowY: "auto" }}>
        <Field label={precisaVencimento ? "Data prevista" : "Data efetiva"} error={error && !(precisaVencimento ? f.vencimentoISO : f.dataISO) ? "Informe a data." : undefined}>
          <input className="mdca-focus" aria-label="Data do lançamento" type="date" disabled={!podeEditar} style={{ ...inputStyle(error && !(precisaVencimento ? f.vencimentoISO : f.dataISO)), background: podeEditar ? col.n0 : col.n50 }} value={(precisaVencimento ? f.vencimentoISO : f.dataISO) || ""} onChange={atualizarData} onInput={atualizarData} />
        </Field>
        <Field label="Projeto" optional>
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.projetoId ?? ""} onChange={(e) => setF({ ...f, projetoId: e.target.value, contaFinanceiraId: "" })}>
            <option value="">Financeiro geral (sem projeto)</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <Field label="Descrição" optional>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </Field>
        <Field label="Categoria" error={error && !f.rubrica ? "Selecione uma categoria." : undefined}>
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.rubrica} onChange={(e) => setF({ ...f, rubrica: e.target.value })}>
            {[...new Set([...(record.valor < 0 ? CATEGORIAS_SAIDA : CATEGORIAS_ENTRADA), f.rubrica])].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {(record.valor < 0 ? STATUS_GASTO : STATUS_ENTRADA).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Valor (R$)" error={error && !(Number(String(f.valorTexto).replace(",", ".")) > 0) ? "Informe um valor maior que zero." : undefined}>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(error && !(Number(String(f.valorTexto).replace(",", ".")) > 0)), ...type.numerico, textAlign: "right", background: podeEditar ? col.n0 : col.n50 }} value={f.valorTexto} onChange={(e) => setF({ ...f, valorTexto: e.target.value.replace(/[^0-9,]/g, "") })} />
        </Field>
        <Field label="Fonte de recursos" error={error && !f.fonteRecurso ? "Selecione a fonte de recursos." : undefined}>
          <select className="mdca-focus" aria-label="Fonte de recursos" disabled={!podeEditar} style={{ ...inputStyle(error && !f.fonteRecurso), background: podeEditar ? col.n0 : col.n50 }} value={f.fonteRecurso || ""} onChange={(e) => setF({ ...f, fonteRecurso: e.target.value })}>
            <option value="">Selecione a fonte</option>
            {FONTES_RECURSO.map((fonte) => <option key={fonte}>{fonte}</option>)}
          </select>
        </Field>
        <Field label={record.valor < 0 ? "Conta de saída" : "Conta de entrada"} error={error && !contaValida ? "Selecione uma conta vinculada ao projeto." : undefined}>
          <select className="mdca-focus" aria-label="Conta financeira do lançamento" disabled={!podeEditar} style={{ ...inputStyle(error && !contaValida), background: podeEditar ? col.n0 : col.n50 }} value={f.contaFinanceiraId || ""} onChange={(e) => setF({ ...f, contaFinanceiraId: e.target.value })}>
            <option value="">Selecione a conta</option>
            {contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
          </select>
        </Field>
        <Field label={record.valor < 0 ? "Fornecedor ou favorecido" : "Doador ou origem"} optional>
          <input className="mdca-focus" disabled={!podeEditar} style={{ ...inputStyle(false), background: podeEditar ? col.n0 : col.n50 }} value={f.contato || ""} onChange={(e) => setF({ ...f, contato: e.target.value })} />
        </Field>
        <Field label={rotuloForma} error={error && !f.formaPagamento ? "Selecione a forma de pagamento ou recebimento." : undefined}>
          <select className="mdca-focus" aria-label="Forma de pagamento ou recebimento" disabled={!podeEditar} style={{ ...inputStyle(error && !f.formaPagamento), background: podeEditar ? col.n0 : col.n50 }} value={f.formaPagamento || ""} onChange={(e) => setF({ ...f, formaPagamento: e.target.value })}>
            <option value="">Selecione a forma</option>
            {FORMAS_PAGAMENTO.map((forma) => <option key={forma}>{forma}</option>)}
          </select>
        </Field>
        <Field label="Observações" optional>
          <textarea className="mdca-focus" disabled={!podeEditar} rows={3} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical", background: podeEditar ? col.n0 : col.n50 }} value={f.observacoes || ""} onChange={(e) => setF({ ...f, observacoes: e.target.value })} />
        </Field>
        <Field label="Comprovante" optional error={erroArquivo}>
          {f.comprovante && <button type="button" className="financeiro-entry-attachment" onClick={() => {
            const url = URL.createObjectURL(f.comprovante);
            const link = document.createElement("a"); link.href = url; link.download = f.comprovante.name; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>{f.comprovante.name} · baixar</button>}
          {podeEditar && f.comprovante && <button type="button" className="financeiro-entry-remove" onClick={() => setF({ ...f, comprovante: null })}>Remover comprovante</button>}
          {podeEditar && <input className="mdca-focus financeiro-entry-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => {
            const arquivo = e.target.files?.[0];
            if (!arquivo) return;
            if (!arquivoComprovanteValido(arquivo)) { setErroArquivo("Escolha PDF, JPG ou PNG de até 10 MB."); e.target.value = ""; return; }
            setErroArquivo(""); setF({ ...f, comprovante: arquivo });
          }} />}
        </Field>
      </div>

      {podeEditar && (
        <div style={{ padding: sp.s5, borderTop: `1px solid ${col.n100}`, display: "flex", justifyContent: "space-between", gap: sp.s3 }}>
          <Button variant="destrutivo" icon={Trash2} onClick={() => onRequestDelete(record)}>Excluir</Button>
          <Button variant="primario" onClick={salvar}>Salvar alteração</Button>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   LOGIN
==================================================================*/
function LoginScreen({ contas, onLogin, tema, onAlternarTema }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(null);

  function entrar(e) {
    e.preventDefault();
    const conta = contas.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
    if (!conta) { setErro("Não encontramos uma conta com este e-mail."); return; }
    if (conta.senha !== senha) { setErro("Senha incorreta. Confira e tente novamente."); return; }
    setErro(null);
    onLogin(conta);
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: col.secSoft, padding: sp.s5, position: "relative" }}>
      <button
        type="button" className="mdca-focus" onClick={onAlternarTema}
        aria-label={tema === "dark" ? "Ativar modo claro" : "Ativar modo escuro"} title={tema === "dark" ? "Modo claro" : "Modo escuro"}
        style={{ position: "absolute", top: sp.s4, right: sp.s4, width: 40, height: 40, borderRadius: radius.r2, border: `1px solid ${col.n200}`, background: col.sec, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        {tema === "dark" ? <Sun size={18} color={col.n700} /> : <Moon size={18} color={col.n700} />}
      </button>
      <div style={{ width: 380, maxWidth: "100%", display: "flex", flexDirection: "column", gap: sp.s5, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: sp.s3 }}>
          <img src={logo2} alt="MDCA" width={140} height={140} style={{ display: "block", objectFit: "contain", borderRadius: radius.r3 }} />
          <div style={{ textAlign: "center" }}>
            <div style={{ ...type.corpoCompacto, color: col.n500 }}>Cada portal exige a conta correspondente</div>
          </div>
        </div>

        <div style={{ width: "100%", background: col.sec, padding: sp.s5, borderRadius: radius.r3, boxShadow: shadow.s1, border: `1px solid ${col.n100}` }}>
          {mode === "login" && (
            <form onSubmit={entrar} style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erro && <ErrorBanner message={erro} onRetry={() => setErro(null)} />}
              <Field label="E-mail">
                <input className="mdca-focus" style={inputStyle(!!erro)} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@mdca.org.br" />
              </Field>
              <Field label="Senha">
                <input className="mdca-focus" type="password" style={inputStyle(!!erro)} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="••••••••" />
              </Field>
              <Button variant="primario" type="submit" full>Entrar</Button>
              <button type="button" onClick={() => setMode("recover")} style={{ background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.corpoCompacto, alignSelf: "center" }}>Esqueci minha senha</button>
            </form>
          )}
          {mode === "recover" && (
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>Informe seu e-mail para receber o link de redefinição.</p>
              <Field label="E-mail">
                <input className="mdca-focus" style={inputStyle(false)} value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Button variant="primario" full onClick={() => setMode("sent")}>Enviar link de recuperação</Button>
              <button type="button" onClick={() => setMode("login")} style={{ background: "none", border: "none", color: col.n600, cursor: "pointer", ...type.corpoCompacto, alignSelf: "center" }}>Voltar para o login</button>
            </div>
          )}
          {mode === "sent" && (
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4, alignItems: "center", textAlign: "center" }}>
              <CheckCircle2 size={28} color={col.g600} />
              <p style={{ ...type.corpo, color: col.n700, margin: 0 }}>Se o e-mail estiver cadastrado, o link chega em instantes.</p>
              <Button variant="secundario" full onClick={() => setMode("login")}>Voltar para o login</Button>
            </div>
          )}
        </div>

        <div style={{ width: "100%", background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4 }}>
          <div style={{ ...type.rotulo, color: col.n500, marginBottom: sp.s3 }}>Contas para teste · senha mdca</div>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {contas.slice(0, 3).map((c) => (
              <button
                key={c.id} className="mdca-focus"
                onClick={() => { setEmail(c.email); setSenha("mdca"); setErro(null); setMode("login"); }}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, padding: "8px 10px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n25, cursor: "pointer", textAlign: "left" }}
              >
                <span style={{ ...type.corpoCompacto, color: col.n700 }}>{c.email}</span>
                <PerfilTag perfil={c.perfil} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =================================================================
   TELAS — FINANCEIRO
==================================================================*/
function IndicatorCard({ label, value, delta, positive, hint, valueColor }) {
  return (
    <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4, display: "flex", flexDirection: "column", gap: sp.s2, boxShadow: shadow.s1 }}>
      <span style={{ ...type.rotulo, color: col.n500 }}>{label}</span>
      <span style={{ ...type.display, fontSize: 26, lineHeight: "32px", color: valueColor || col.n900 }}>{value}</span>
      {delta && (
        <span style={{ display: "flex", alignItems: "center", gap: 4, ...type.legenda, color: positive ? col.success : col.danger }}>
          {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} {delta}
        </span>
      )}
      {hint && <span style={{ ...type.legenda, color: col.n500 }}>{hint}</span>}
    </div>
  );
}

const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const LANCAMENTO_CONCLUIDO = new Set(["Pago", "Recebido"]);
const dataFinanceira = (l) => l.dataISO || isoDeDM(l.data);
const filtrarLancamentosPorCampos = (registros, filtros) => {
  const [inicio, fim] = intervaloPeriodo(filtros.periodo);
  return registros
    .filter((l) => filtros.projeto === "todos" || String(l.projetoId ?? "geral") === filtros.projeto)
    .filter((l) => filtros.conta === "todas" || String(l.contaFinanceiraId) === filtros.conta)
    .filter((l) => filtros.tipo === "todos" || (filtros.tipo === "entrada" ? l.valor > 0 : l.valor < 0))
    .filter((l) => filtros.status === "todos" || l.status === filtros.status)
    .filter((l) => filtros.categoria === "todas" || l.rubrica === filtros.categoria)
    .filter((l) => filtros.fonte === "todas" || l.fonteRecurso === filtros.fonte)
    .filter((l) => filtros.pagamento === "todas" || l.formaPagamento === filtros.pagamento)
    .filter((l) => !inicio || dataFinanceira(l) >= inicio)
    .filter((l) => !fim || dataFinanceira(l) <= fim);
};
const eixoBRL = (valor) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 0 }).format(valor);

function PainelFinanceiro({ nome, lancamentos, projetos, onVerLancamentos, onAbrirLancamento }) {
  const hojeData = new Date();
  const anoAtual = hojeData.getFullYear();
  const [projetoSelecionado, setProjetoSelecionado] = useState("todos");
  const [periodo, setPeriodo] = useState(() => periodoInicial());
  const [rascunhoHome, setRascunhoHome] = useState(() => ({ projeto: "todos", periodo: periodoInicial() }));
  const [filtrosHomeAbertos, setFiltrosHomeAbertos] = useState(false);
  const [granularidade, setGranularidade] = useState("mensal");
  const [compararCom, setCompararCom] = useState(String(anoAtual - 1));
  const pad = (n) => String(n).padStart(2, "0");
  const [inicioPeriodo, fimPeriodo] = intervaloPeriodo(periodo);
  const dataAncora = periodo.tipo === "dia" ? periodo.dia : periodo.tipo === "mes" ? `${periodo.mes}-01` : periodo.tipo === "personalizado" ? periodo.inicio || periodo.fim : `${periodo.ano}-01-01`;
  const anoSelecionado = Number(dataAncora.slice(0, 4));
  const mesSelecionado = Number(dataAncora.slice(5, 7));
  const periodoResumo = resumoPeriodo(periodo);
  const destaqueDia = (indice) => {
    const data = `${anoSelecionado}-${pad(mesSelecionado)}-${pad(indice + 1)}`;
    return periodo.tipo === "dia" && data >= inicioPeriodo && data <= fimPeriodo;
  };
  const registrosProjeto = projetoSelecionado === "todos" ? lancamentos : lancamentos.filter((l) => l.projetoId === Number(projetoSelecionado));
  const concluidos = registrosProjeto.filter((l) => LANCAMENTO_CONCLUIDO.has(l.status));
  const concluidosPeriodo = concluidos.filter((l) => dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo);
  const saldo = concluidos.filter((l) => dataFinanceira(l) <= fimPeriodo).reduce((s, l) => s + l.valor, 0);
  const entradasPeriodo = concluidosPeriodo.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidasPeriodo = Math.abs(concluidosPeriodo.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));
  const pendencias = registrosProjeto
    .filter((l) => l.vencimentoISO >= inicioPeriodo && l.vencimentoISO <= fimPeriodo && !LANCAMENTO_CONCLUIDO.has(l.status))
    .sort((a, b) => a.vencimentoISO.localeCompare(b.vencimentoISO));

  const anos = [...new Set([anoAtual, ...lancamentos.map((l) => Number(dataFinanceira(l).slice(0, 4)))])].sort((a, b) => b - a);
  const mesAnterior = new Date(anoSelecionado, mesSelecionado - 2, 1);
  const opcoesComparacao = granularidade === "mensal"
    ? anos.filter((ano) => ano !== anoSelecionado).map((ano) => ({ value: String(ano), label: `Ano ${ano}` }))
    : [
        { value: "mes-anterior", label: `${MESES[mesAnterior.getMonth()]} de ${mesAnterior.getFullYear()}` },
        ...anos.filter((ano) => ano !== anoSelecionado).map((ano) => ({ value: `ano:${ano}`, label: `${MESES[mesSelecionado - 1]} de ${ano}` })),
      ];
  const comparacaoAtiva = opcoesComparacao.find((opcao) => opcao.value === compararCom);
  const anoComparado = granularidade === "mensal" ? Number(compararCom) : compararCom === "mes-anterior" ? mesAnterior.getFullYear() : Number(compararCom.slice(4));
  const mesComparado = granularidade === "diaria" ? compararCom === "mes-anterior" ? mesAnterior.getMonth() + 1 : mesSelecionado : undefined;
  const serie = (ano, mes) => Array.from({ length: mes ? new Date(ano, mes, 0).getDate() : 12 }, (_, indice) => {
    const prefixo = mes ? `${ano}-${pad(mes)}-${pad(indice + 1)}` : `${ano}-${pad(indice + 1)}`;
    const registros = concluidos.filter((l) => dataFinanceira(l).startsWith(prefixo));
    return {
      entradas: registros.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0),
      saidas: Math.abs(registros.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0)),
    };
  });
  const serieAtual = serie(anoSelecionado, granularidade === "diaria" ? mesSelecionado : undefined);
  const serieComparada = comparacaoAtiva ? serie(anoComparado, mesComparado) : [];
  const serieComparadaVisivel = serieComparada.slice(0, serieAtual.length);
  const maxGrafico = Math.max(1, ...serieAtual.flatMap((ponto) => [ponto.entradas, ponto.saidas]), ...serieComparadaVisivel.flatMap((ponto) => [ponto.entradas, ponto.saidas]));
  const temGrafico = [...serieAtual, ...serieComparadaVisivel].some((ponto) => ponto.entradas || ponto.saidas);

  const gastosCategoria = concluidos
    .filter((l) => l.valor < 0 && dataFinanceira(l) >= inicioPeriodo && dataFinanceira(l) <= fimPeriodo)
    .reduce((mapa, l) => {
      mapa.set(l.rubrica, (mapa.get(l.rubrica) || 0) + Math.abs(l.valor));
      return mapa;
    }, new Map());
  const categorias = [...gastosCategoria].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
  const totalCategoria = categorias.reduce((s, c) => s + c.valor, 0);
  const maxCategoria = categorias[0]?.valor || 1;
  const projetoResumo = projetoSelecionado === "todos" ? "Todos os projetos" : projetos.find((projeto) => String(projeto.id) === projetoSelecionado)?.nome || "Projeto";
  const rotuloMovimento = periodo.tipo === "dia" ? "do dia" : periodo.tipo === "ano" ? "do ano" : periodo.tipo === "personalizado" ? "do intervalo" : "do mês";
  const intervaloHomeInvalido = rascunhoHome.periodo.tipo === "personalizado" && (!rascunhoHome.periodo.inicio || !rascunhoHome.periodo.fim || rascunhoHome.periodo.inicio > rascunhoHome.periodo.fim);
  const aplicarFiltrosHome = () => {
    const proximo = rascunhoHome.periodo;
    if (proximo.tipo !== periodo.tipo) {
      const visao = proximo.tipo === "dia" ? "diaria" : "mensal";
      const anoNovo = Number((proximo.tipo === "dia" ? proximo.dia : proximo.tipo === "mes" ? proximo.mes : proximo.tipo === "personalizado" ? proximo.inicio : String(proximo.ano)).slice(0, 4));
      setGranularidade(visao);
      setCompararCom(visao === "diaria" ? "mes-anterior" : String(anos.find((ano) => ano !== anoNovo) || "nenhum"));
    }
    setProjetoSelecionado(rascunhoHome.projeto);
    setPeriodo(proximo);
    setFiltrosHomeAbertos(false);
  };

  return (
    <div className="financeiro-home" style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 1200, margin: "0 auto" }}>
      <Saudacao nome={nome} />
      <PageHeader title="Visão financeira" subtitle="Resumo dos lançamentos concluídos e dos próximos vencimentos">
        <Button variant="secundario" onClick={onVerLancamentos}>Ver lançamentos</Button>
      </PageHeader>
      <p className="financeiro-home-note">Dados demonstrativos · os valores são calculados a partir dos lançamentos desta sessão.</p>
      <div className="financeiro-filter-summary">
        <span><Calendar size={15} aria-hidden="true" /><span>{projetoResumo} · {periodoResumo}</span></span>
        <button type="button" className="mdca-focus" onClick={() => { setRascunhoHome({ projeto: projetoSelecionado, periodo: { ...periodo } }); setFiltrosHomeAbertos(true); }}><Filter size={14} /> Alterar filtros</button>
      </div>

      <div className="financeiro-home-cards">
        <IndicatorCard label={periodo.tipo === "mes" && periodo.mes === dataLocalISO(hojeData).slice(0, 7) ? "Saldo atual" : "Saldo até o período"} value={fmtBRL(saldo)} valueColor={saldo < 0 ? col.danger : col.g700} hint={`Estimativa até ${periodoResumo}`} />
        <IndicatorCard label={`Entradas ${rotuloMovimento}`} value={fmtBRL(entradasPeriodo)} hint={periodoResumo} />
        <IndicatorCard label={`Saídas ${rotuloMovimento}`} value={fmtBRL(saidasPeriodo)} hint={periodoResumo} />
        <IndicatorCard label="Vencimentos no período" value={String(pendencias.length)} hint={`${pendencias.filter((l) => l.valor < 0).length} a pagar · ${pendencias.filter((l) => l.valor > 0).length} a receber`} />
      </div>

      <Card padding={sp.s5}>
        <div className="financeiro-home-section-head">
          <div>
            <h2>Entradas e saídas por {granularidade === "mensal" ? "mês" : "dia"}</h2>
            <p>{granularidade === "mensal" ? `Movimentações de ${anoSelecionado}${periodo.tipo === "ano" ? "." : `, com ${MESES[mesSelecionado - 1]} em destaque.`}` : `Movimentações de ${MESES[mesSelecionado - 1]} de ${anoSelecionado}.`}</p>
          </div>
          <div className="financeiro-home-controls">
            <label><span>Visão</span>
              <select value={granularidade} onChange={(e) => { const valor = e.target.value; setGranularidade(valor); setCompararCom(valor === "diaria" ? "mes-anterior" : String(anos.find((ano) => ano !== anoSelecionado) || "nenhum")); }} aria-label="Visualização do gráfico financeiro">
                <option value="mensal">Por mês</option><option value="diaria">Por dia</option>
              </select>
            </label>
            <label><span>Comparar com</span>
              <select value={comparacaoAtiva ? compararCom : "nenhum"} onChange={(e) => setCompararCom(e.target.value)} aria-label="Período de comparação do gráfico">
                <option value="nenhum">Sem comparação</option>
                {opcoesComparacao.map((opcao) => <option key={opcao.value} value={opcao.value}>{opcao.label}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="financeiro-home-legend">
          <span><i className="financeiro-legend-dot financeiro-legend-entry" /> Entradas</span>
          <span><i className="financeiro-legend-dot financeiro-legend-expense" /> Saídas</span>
          {comparacaoAtiva && <span><i className="financeiro-legend-dot financeiro-legend-previous" /> Comparação: {comparacaoAtiva.label}</span>}
        </div>
        {temGrafico ? (
          <div className="financeiro-monthly-scroll">
            <div className={`financeiro-monthly-chart ${granularidade === "diaria" ? "daily" : ""}`} role="group" aria-label={`Entradas e saídas por ${granularidade === "mensal" ? "mês" : "dia"} de ${anoSelecionado}${comparacaoAtiva ? `, comparação com ${comparacaoAtiva.label}` : ""}`}>
              <div className="financeiro-monthly-axis"><span>{eixoBRL(maxGrafico)}</span><span>{eixoBRL(maxGrafico / 2)}</span><span>R$ 0</span></div>
              <div className="financeiro-monthly-main">
                <div className="financeiro-monthly-plot" style={{ gridTemplateColumns: `repeat(${serieAtual.length}, minmax(0, 1fr))` }}>
                  {serieAtual.map((ponto, indice) => {
                    const comparado = serieComparadaVisivel[indice];
                    const rotulo = granularidade === "mensal" ? `${MESES[indice]} de ${anoSelecionado}` : `${pad(indice + 1)}/${pad(mesSelecionado)}/${anoSelecionado}`;
                    const rotuloComparado = comparado ? granularidade === "mensal" ? `${MESES[indice]} de ${anoComparado}` : `${pad(indice + 1)}/${pad(mesComparado)}/${anoComparado}` : "";
                    const destaque = granularidade === "mensal" ? periodo.tipo !== "ano" && indice + 1 === mesSelecionado : destaqueDia(indice);
                    const barras = [
                      ...(comparacaoAtiva && comparado ? [{ valor: comparado.entradas, kind: "entry previous", periodo: rotuloComparado, nome: "Entradas" }, { valor: comparado.saidas, kind: "expense previous", periodo: rotuloComparado, nome: "Saídas" }] : []),
                      { valor: ponto.entradas, kind: "entry", periodo: rotulo, nome: "Entradas" },
                      { valor: ponto.saidas, kind: "expense", periodo: rotulo, nome: "Saídas" },
                    ];
                    return <div className={`financeiro-month-group ${destaque ? "selected" : ""}`} key={indice}>
                      {barras.map((barra) => <div key={`${barra.kind}-${barra.nome}`} className={`financeiro-month-bar ${barra.kind}`} tabIndex={barra.valor ? 0 : -1} role="img" aria-label={`${barra.nome} em ${barra.periodo}: ${fmtBRL(barra.valor)}`} title={`${barra.nome} · ${barra.periodo}: ${fmtBRL(barra.valor)}`} style={{ height: barra.valor ? `${Math.max(2, (barra.valor / maxGrafico) * 100)}%` : 0 }} />)}
                    </div>;
                  })}
                </div>
                <div className="financeiro-monthly-labels" style={{ gridTemplateColumns: `repeat(${serieAtual.length}, minmax(0, 1fr))` }}>
                  {serieAtual.map((_, indice) => <span key={indice} className={(granularidade === "mensal" && periodo.tipo !== "ano" && indice + 1 === mesSelecionado) || (granularidade === "diaria" && destaqueDia(indice)) ? "selected" : ""}>{granularidade === "mensal" ? MESES_CURTOS[indice] : indice === 0 || (indice + 1) % 5 === 0 ? pad(indice + 1) : ""}</span>)}
                </div>
              </div>
            </div>
          </div>
        ) : <p className="financeiro-home-empty">Ainda não há lançamentos concluídos para este projeto e período.</p>}
      </Card>

      <div className="financeiro-home-lower">
        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div><h2>Gastos por categoria</h2><p>Participação de cada categoria no período selecionado.</p></div>
          </div>
          {categorias.length ? <div className="financeiro-category-list">
            {categorias.map((categoria) => <div className="financeiro-category-row" key={categoria.nome}>
              <div className="financeiro-category-line"><span>{categoria.nome}</span><strong>{fmtBRL(categoria.valor)} <small>· {Math.round((categoria.valor / totalCategoria) * 100)}%</small></strong></div>
              <div className="financeiro-category-track"><div style={{ width: `${(categoria.valor / maxCategoria) * 100}%` }} /></div>
            </div>)}
            <div className="financeiro-category-total"><span>Total no período</span><strong>{fmtBRL(totalCategoria)}</strong></div>
          </div> : <p className="financeiro-home-empty">Nenhum gasto concluído neste período.</p>}
        </Card>

        <Card padding={sp.s5}>
          <div className="financeiro-home-section-head">
            <div><h2>Vencimentos no período</h2><p>Contas a pagar e valores a receber em {periodoResumo.toLowerCase()}.</p></div>
          </div>
          {pendencias.length ? <div className="financeiro-due-list">
            {pendencias.slice(0, 4).map((l) => {
              const projeto = projetos.find((p) => p.id === l.projetoId)?.nome || "Sem projeto";
              const venceu = l.vencimentoISO < dataLocalISO(hojeData);
              return <button key={l.id} className="financeiro-due-row mdca-focus" onClick={() => onAbrirLancamento(l)}>
                <span className={`financeiro-due-date ${venceu ? "overdue" : ""}`}>{l.vencimentoISO.slice(8, 10)}<small>{MESES_CURTOS[Number(l.vencimentoISO.slice(5, 7)) - 1]}</small></span>
                <span className="financeiro-due-copy"><strong>{l.descricao}</strong><small>{projeto} · {venceu ? "Vencido" : l.valor < 0 ? "A pagar" : "A receber"}</small></span>
                <strong className={l.valor < 0 ? "financeiro-due-out" : "financeiro-due-in"}>{fmtBRL(Math.abs(l.valor))}</strong>
              </button>;
            })}
          </div> : <p className="financeiro-home-empty">Nenhum vencimento neste período.</p>}
          <button className="financeiro-home-link mdca-focus" onClick={onVerLancamentos}>Ver todos os lançamentos <ChevronRight size={16} /></button>
        </Card>
      </div>
      {filtrosHomeAbertos && <Modal title="Filtrar visão financeira" message="Escolha o projeto e o período para atualizar os indicadores, gastos e vencimentos." width={580} variant="primario" confirmLabel="Aplicar filtros" confirmDisabled={intervaloHomeInvalido} onCancel={() => setFiltrosHomeAbertos(false)} onConfirm={aplicarFiltrosHome}>
        <div className="financeiro-filter-form">
          <div className="financeiro-filter-grid single">
            <label>Projeto<select value={rascunhoHome.projeto} onChange={(e) => setRascunhoHome((atual) => ({ ...atual, projeto: e.target.value }))}><option value="todos">Todos os projetos</option>{projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}</select></label>
          </div>
          <div className="financeiro-filter-dates"><strong>Período</strong><SeletorPeriodo id="home-periodo" periodo={rascunhoHome.periodo} permitirPersonalizado onChange={(valor) => setRascunhoHome((atual) => ({ ...atual, periodo: valor }))} /></div>
          {intervaloHomeInvalido && <p className="financeiro-filter-error" role="alert">Selecione as duas datas em ordem cronológica.</p>}
        </div>
      </Modal>}
    </div>
  );
}

function LancamentosScreen({ lancamentos, projetos, contasFinanceiras, onOpen, onNovo, onToast }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 700); return () => clearTimeout(t); }, []);
  const filtrosIniciais = () => ({ projeto: "todos", conta: "todas", tipo: "todos", status: "todos", categoria: "todas", fonte: "todas", pagamento: "todas", periodo: periodoInicial("todos") });
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [rascunho, setRascunho] = useState(filtrosIniciais);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [origemFiltros, setOrigemFiltros] = useState("lista");
  const atualizarRascunho = (campo, valor) => setRascunho((atual) => ({ ...atual, [campo]: valor }));
  const quantidadeFiltros = [filtros.projeto !== "todos", filtros.conta !== "todas", filtros.tipo !== "todos", filtros.status !== "todos", filtros.categoria !== "todas", filtros.fonte !== "todas", filtros.pagamento !== "todas", filtros.periodo.tipo !== "todos"].filter(Boolean).length;
  const contasDisponiveis = contasFinanceiras.filter((conta) => rascunho.projeto === "todos" || String(conta.projetoId ?? "geral") === rascunho.projeto);
  const categoriasDisponiveis = rascunho.tipo === "entrada" ? CATEGORIAS_ENTRADA : rascunho.tipo === "saida" ? CATEGORIAS_SAIDA : RUBRICAS;
  const statusDisponiveis = rascunho.tipo === "entrada" ? STATUS_ENTRADA : rascunho.tipo === "saida" ? STATUS_GASTO : STATUS_LANCAMENTO;
  const nomeProjeto = (id) => projetos.find((p) => p.id === id)?.nome || "—";
  const nomeConta = (id) => contasFinanceiras.find((conta) => conta.id === Number(id))?.nome || "—";
  const montarLinhas = (selecionados) => filtrarLancamentosPorCampos(lancamentos, selecionados)
    .sort((a, b) => dataFinanceira(b).localeCompare(dataFinanceira(a)))
    .map((l) => ({ ...l, projeto: nomeProjeto(l.projetoId), conta: nomeConta(l.contaFinanceiraId) }));
  const rows = montarLinhas(filtros);
  const rowsExportacao = montarLinhas(rascunho);
  const projetoResumoLista = filtros.projeto === "todos" ? "Todos os projetos" : filtros.projeto === "geral" ? "Sem projeto / financeiro geral" : projetos.find((projeto) => String(projeto.id) === filtros.projeto)?.nome || "Projeto";
  const abrirFiltros = (origem) => {
    setOrigemFiltros(origem);
    setRascunho({ ...filtros, periodo: { ...filtros.periodo } });
    setFiltrosAbertos(true);
  };
  const aplicarRascunho = () => { setFiltros(rascunho); setFiltrosAbertos(false); };

  const columns = [
    { key: "data", label: "Data" },
    { key: "descricao", label: "Descrição" },
    { key: "projeto", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projeto}</span> },
    { key: "conta", label: "Conta financeira" },
    { key: "rubrica", label: "Categoria" },
    { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
    {
      key: "valor", label: "Valor", align: "right", mono: true,
      render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>,
      csv: (r) => r.valor.toFixed(2).replace(".", ","),
    },
  ];
  const exportarRascunho = () => {
    if (!rowsExportacao.length) return;
    exportCSV(rowsExportacao, columns.filter((coluna) => !coluna.acao), "lancamentos.csv");
    aplicarRascunho();
    onToast?.(`${rowsExportacao.length} lançamento${rowsExportacao.length === 1 ? "" : "s"} exportado${rowsExportacao.length === 1 ? "" : "s"}.`);
  };

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Lançamentos">
        <Button variant="primario" icon={Plus} onClick={onNovo}>Novo lançamento</Button>
      </PageHeader>
      <div className="financeiro-filter-summary">
        <span><Calendar size={15} aria-hidden="true" /><span>{projetoResumoLista} · {resumoPeriodo(filtros.periodo)}{quantidadeFiltros > 0 ? ` · ${quantidadeFiltros} filtro${quantidadeFiltros === 1 ? "" : "s"} · ${rows.length} lançamento${rows.length === 1 ? "" : "s"}` : ""}</span></span>
        <div className="financeiro-filter-summary-actions">
          <button type="button" className="mdca-focus" onClick={() => abrirFiltros("lista")}><Filter size={14} /> Alterar filtros</button>
          {quantidadeFiltros > 0 && <button type="button" className="mdca-focus" onClick={() => setFiltros(filtrosIniciais())}>Limpar filtros</button>}
        </div>
      </div>
      <DataTable
        columns={columns} rows={rows} onRowClick={onOpen} selectable loading={loading}
        searchPlaceholder="Buscar por descrição, projeto, conta ou categoria"
        searchKeys={["descricao", "projeto", "conta", "rubrica", "status"]}
        pageSize={10}
        emptyPrimeiro={quantidadeFiltros ? "Nenhum lançamento corresponde aos filtros." : "Nenhum lançamento registrado ainda."} emptyActionLabel={quantidadeFiltros ? "Limpar filtros" : "Registrar o primeiro"} onEmptyAction={quantidadeFiltros ? () => setFiltros(filtrosIniciais()) : onNovo}
        exportName="lancamentos.csv" onExport={() => abrirFiltros("exportar")} onToast={onToast} footerLabel="lançamentos"
      />
      {filtrosAbertos && <Modal title={origemFiltros === "lista" ? "Filtrar lançamentos" : "Filtrar e exportar lançamentos"} message={origemFiltros === "lista" ? "Combine os campos para encontrar os registros desejados." : "Escolha os filtros para o arquivo ou aplique-os à lista."} width={680} variant="primario" stickyActions confirmLabel={origemFiltros === "lista" ? "Aplicar filtros" : "Exportar CSV"} confirmDisabled={origemFiltros === "exportar" && rowsExportacao.length === 0} extraAction={origemFiltros === "lista" ? { label: "Exportar CSV", onClick: exportarRascunho, disabled: rowsExportacao.length === 0 } : { label: "Aplicar à lista", onClick: aplicarRascunho }} onCancel={() => setFiltrosAbertos(false)} onConfirm={origemFiltros === "lista" ? aplicarRascunho : exportarRascunho}>
        <div className="financeiro-filter-form">
          <div className="financeiro-filter-grid">
            <label>Projeto<select value={rascunho.projeto} onChange={(e) => setRascunho((atual) => ({ ...atual, projeto: e.target.value, conta: "todas" }))}><option value="todos">Todos os projetos</option>{projetos.map((projeto) => <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>)}<option value="geral">Sem projeto / financeiro geral</option></select></label>
            <label>Conta financeira<select value={rascunho.conta} onChange={(e) => atualizarRascunho("conta", e.target.value)}><option value="todas">Todas as contas</option>{contasDisponiveis.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}</select></label>
            <label>Tipo<select value={rascunho.tipo} onChange={(e) => setRascunho((atual) => ({ ...atual, tipo: e.target.value, status: "todos", categoria: "todas" }))}><option value="todos">Entradas e saídas</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></label>
            <label>Status<select value={rascunho.status} onChange={(e) => atualizarRascunho("status", e.target.value)}><option value="todos">Todos os status</option>{statusDisponiveis.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <label>Categoria<select value={rascunho.categoria} onChange={(e) => atualizarRascunho("categoria", e.target.value)}><option value="todas">Todas as categorias</option>{categoriasDisponiveis.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}</select></label>
            <label>Fonte do recurso<select value={rascunho.fonte} onChange={(e) => atualizarRascunho("fonte", e.target.value)}><option value="todas">Todas as fontes</option>{FONTES_RECURSO.map((fonte) => <option key={fonte} value={fonte}>{fonte}</option>)}</select></label>
            <label>Forma de pagamento<select value={rascunho.pagamento} onChange={(e) => atualizarRascunho("pagamento", e.target.value)}><option value="todas">Todas as formas</option>{FORMAS_PAGAMENTO.map((forma) => <option key={forma} value={forma}>{forma}</option>)}</select></label>
          </div>
          <div className="financeiro-filter-dates"><strong>Data do lançamento</strong><SeletorPeriodo id="lancamentos-periodo" periodo={rascunho.periodo} permitirTodos permitirPersonalizado onChange={(valor) => atualizarRascunho("periodo", valor)} /></div>
          <p className="financeiro-export-count">{rowsExportacao.length} lançamento{rowsExportacao.length === 1 ? "" : "s"} com os filtros escolhidos.</p>
          <button type="button" className="financeiro-filter-clear" onClick={() => setRascunho(filtrosIniciais())}>Limpar campos</button>
        </div>
      </Modal>}
    </div>
  );
}

function ProjetosScreen({ titulo = "Projetos", projetos, lancamentos, pessoas, onAbrir, onNovo, onToast, podeCriar }) {
  const rows = projetos.map((p) => {
    const ls = lancamentos.filter((l) => l.projetoId === p.id);
    return {
      ...p,
      ganhos: ls.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0),
      gastos: Math.abs(ls.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0)),
      saldo: ls.reduce((s, l) => s + l.valor, 0),
      equipe: pessoas.filter((x) => x.projetos?.includes(p.id)).length,
    };
  });

  const columns = [
    { key: "nome", label: "Projeto" },
    { key: "coordenador", label: "Coordenação" },
    { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
    { key: "equipe", label: "Pessoas", align: "right", mono: true },
    { key: "ganhos", label: "Ganhos", align: "right", mono: true, render: (r) => fmtBRL(r.ganhos), csv: (r) => r.ganhos.toFixed(2) },
    { key: "gastos", label: "Gastos", align: "right", mono: true, render: (r) => <span style={{ color: col.danger }}>{fmtBRL(r.gastos)}</span>, csv: (r) => r.gastos.toFixed(2) },
    { key: "saldo", label: "Saldo", align: "right", mono: true, render: (r) => <span style={{ color: r.saldo < 0 ? col.danger : col.n900 }}>{fmtBRL(r.saldo)}</span>, csv: (r) => r.saldo.toFixed(2) },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title={titulo}>
        {podeCriar && <Button variant="primario" icon={Plus} onClick={onNovo}>Novo projeto</Button>}
      </PageHeader>
      <DataTable
        columns={columns} rows={rows} onRowClick={onAbrir} loading={false}
        searchPlaceholder="Buscar projeto" searchKeys={["nome", "coordenador", "status"]}
        filtro={{ label: "Status", opcoes: ["Em andamento", "Encerrado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum projeto cadastrado ainda." emptyActionLabel={podeCriar ? "Criar projeto" : undefined} onEmptyAction={onNovo}
        exportName="projetos.csv" onToast={onToast} footerLabel="projetos"
      />
    </div>
  );
}

function MenuAdicionar({ opcoes, discreto }) {
  const [aberto, setAberto] = useState(false);
  const ref = usePopoverClose(aberto, () => setAberto(false));
  if (opcoes.length === 0) return null;
  return (
    <div ref={ref} style={{ position: "relative" }} onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}>
      <Button variant={discreto ? "secundario" : "primario"} icon={Plus} onClick={() => setAberto((o) => !o)} aria={{ "aria-haspopup": "menu", "aria-expanded": aberto }}>
        Adicionar <ChevronDown size={14} />
      </Button>
      {aberto && (
        <div role="menu" style={{ position: "absolute", top: 46, right: 0, minWidth: 280, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, padding: sp.s2 }}>
          {opcoes.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label} role="menuitem" className="mdca-focus mdca-option" onClick={() => { setAberto(false); onClick(); }}
              style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", borderRadius: radius.r2, cursor: "pointer", textAlign: "left", ...type.corpoCompacto, color: col.n800 }}
            >
              <Icon size={16} color={col.n500} /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Modal genérico: marcar um ou mais cadastros já existentes para vincular ao projeto (ou cadastrar um novo).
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
      <div><Button small variant="terciario" icon={Plus} onClick={onCriarNovo}>{rotuloCriar}</Button></div>
    </Modal>
  );
}

function ProjetoDetalhe({ projeto, lancamentos, contasFinanceiras, pessoas, atendimentos, criancas, eventos = [], onVoltar, onAbrirLancamento, onNovoLancamento, onNovaFicha, onConfigurar, onAdicionarCrianca, onAdicionarFuncionario, onAdicionarEvento, onRemoverCrianca, onRemoverFuncionario, onRemoverEvento, onToast, podeLancar }) {
  const [aba, setAba] = useState("lancamentos");
  const ls = lancamentos.filter((l) => l.projetoId === projeto.id);
  const equipe = pessoas.filter((p) => p.projetos?.includes(projeto.id));
  const ats = atendimentos.filter((a) => a.projetoId === projeto.id);
  const kids = criancas ? criancas.filter((c) => c.projetoId === projeto.id) : null;
  const evs = eventos.filter((e) => e.projetoId === projeto.id);
  const ganhos = ls.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const gastos = Math.abs(ls.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));

  const abas = [
    { key: "lancamentos", label: `Lançamentos (${ls.length})` },
    { key: "pessoas", label: `Pessoas envolvidas (${equipe.length})` },
    ...(kids ? [{ key: "criancas", label: `Crianças (${kids.length})` }] : []),
    { key: "eventos", label: `Eventos (${evs.length})` },
    { key: "atendimentos", label: `Atendimentos (${ats.length})` },
  ];
  const opcoesAdicionar = [
    ...(onAdicionarCrianca ? [{ label: "Adicionar criança ao projeto", icon: Baby, onClick: () => onAdicionarCrianca(projeto) }] : []),
    ...(onAdicionarFuncionario ? [{ label: "Adicionar funcionário ao projeto", icon: Briefcase, onClick: () => onAdicionarFuncionario(projeto) }] : []),
    ...(onAdicionarEvento ? [{ label: "Adicionar evento ao projeto", icon: Calendar, onClick: () => onAdicionarEvento(projeto) }] : []),
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <button className="mdca-focus" onClick={onVoltar} style={{ background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, cursor: "pointer", color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: "8px 14px" }}>← Voltar para projetos</button>

      <PageHeader title={projeto.nome} subtitle={`Coordenação: ${projeto.coordenador} · início em ${projeto.inicio}`}>
        {onConfigurar && <Button variant="secundario" icon={Settings} onClick={() => onConfigurar(projeto)}>Configurações do projeto</Button>}
        {onNovaFicha && <Button variant="secundario" icon={ClipboardList} onClick={() => onNovaFicha(projeto)}>Nova ficha de evolução</Button>}
        {podeLancar && <Button variant="primario" icon={Plus} onClick={() => onNovoLancamento(projeto)}>Novo lançamento</Button>}
        <MenuAdicionar opcoes={opcoesAdicionar} discreto={podeLancar} />
      </PageHeader>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Ganhos" value={fmtBRL(ganhos)} />
        <IndicatorCard label="Gastos" value={fmtBRL(gastos)} />
        <IndicatorCard label="Saldo" value={fmtBRL(ganhos - gastos)} />
        <IndicatorCard label="Pessoas envolvidas" value={String(equipe.length)} />
      </div>

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => setAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "lancamentos" && (
        <DataTable
          rows={ls.map((lancamento) => ({ ...lancamento, conta: contasFinanceiras.find((conta) => conta.id === Number(lancamento.contaFinanceiraId))?.nome || "—" }))} onRowClick={onAbrirLancamento} loading={false}
          searchPlaceholder="Buscar lançamento do projeto" searchKeys={["descricao", "conta", "rubrica", "status"]}
          filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
          emptyPrimeiro="Este projeto ainda não tem lançamentos." emptyActionLabel={podeLancar ? "Registrar lançamento" : undefined} onEmptyAction={() => onNovoLancamento(projeto)}
          exportName={`lancamentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="lançamentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "descricao", label: "Descrição" },
            { key: "conta", label: "Conta financeira" },
            { key: "rubrica", label: "Categoria" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
            { key: "valor", label: "Valor", align: "right", mono: true, render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>, csv: (r) => r.valor.toFixed(2) },
          ]}
        />
      )}

      {aba === "pessoas" && (
        <DataTable
          rows={equipe} loading={false}
          searchPlaceholder="Buscar pessoa" searchKeys={["nome", "email"]}
          filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
          emptyPrimeiro="Nenhuma pessoa vinculada a este projeto ainda." emptyActionLabel={onAdicionarFuncionario ? "Adicionar funcionário" : undefined} onEmptyAction={() => onAdicionarFuncionario(projeto)}
          exportName={`equipe-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="pessoas"
          columns={[
            { key: "nome", label: "Nome" },
            { key: "email", label: "E-mail" },
            { key: "perfil", label: "Perfil", render: (r) => <PerfilTag perfil={r.perfil} /> },
            ...(onRemoverFuncionario ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.nome} do projeto` }} onClick={() => onRemoverFuncionario(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "criancas" && kids && (
        <DataTable
          rows={kids.map((c) => ({ ...c, idade: idadeDe(c.nascimento) ?? c.idade }))} loading={false}
          searchPlaceholder="Buscar criança" searchKeys={["nome", "responsavel"]}
          emptyPrimeiro="Nenhuma criança neste projeto ainda." emptyActionLabel={onAdicionarCrianca ? "Adicionar criança" : undefined} onEmptyAction={() => onAdicionarCrianca(projeto)}
          exportName={`criancas-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="crianças"
          columns={[
            { key: "nome", label: "Nome" },
            { key: "idade", label: "Idade", align: "right", mono: true },
            { key: "responsavel", label: "Responsável" },
            ...(onRemoverCrianca ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.nome} do projeto` }} onClick={() => onRemoverCrianca(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "eventos" && (
        <DataTable
          rows={evs} loading={false}
          searchPlaceholder="Buscar evento" searchKeys={["titulo"]}
          emptyPrimeiro="Nenhum evento neste projeto ainda." emptyActionLabel={onAdicionarEvento ? "Adicionar evento" : undefined} onEmptyAction={() => onAdicionarEvento(projeto)}
          exportName={`eventos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="eventos"
          columns={[
            { key: "data", label: "Data", mono: true, render: (r) => brDeIso(r.data), csv: (r) => brDeIso(r.data) },
            { key: "titulo", label: "Evento" },
            ...(onRemoverEvento ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.titulo} do projeto` }} onClick={() => onRemoverEvento(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "atendimentos" && (
        <DataTable
          rows={ats} loading={false}
          searchPlaceholder="Buscar atendimento" searchKeys={["crianca", "psicologo", "tipo", "status"]}
          filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
          emptyPrimeiro="Nenhum atendimento registrado neste projeto."
          exportName={`atendimentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="atendimentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "crianca", label: "Criança ou adolescente" },
            { key: "psicologo", label: "Psicólogo" },
            { key: "tipo", label: "Tipo" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          ]}
        />
      )}
    </div>
  );
}

/* =================================================================
   ADMINISTRATIVO — Painel de Projetos (cartões) e Ficha de Evolução
   Baseado no Figma "MDCA — Painel de Projetos"
==================================================================*/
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
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ height: 6, borderRadius: 3, background: col.n200, overflow: "hidden" }}>
            <div style={{ height: 6, borderRadius: 3, background: col.g500, width: `${progresso}%` }} />
          </div>
          <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12, color: col.n600 }}>{rotuloProgresso ?? `${progresso}% concluído`}</span>
        </div>
        <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12, color: col.n600 }}>{atualizado}</span>
      </div>
    </div>
  );
}

function SelectBox({ value, onChange, options, width }) {
  return (
    <div style={{ position: "relative", width }}>
      <select
        className="mdca-focus" value={value} onChange={(e) => onChange(e.target.value)}
        style={{ appearance: "none", WebkitAppearance: "none", height: 38, width: "100%", padding: "0 36px 0 14px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n0, ...type.corpoCompacto, color: col.n900, cursor: "pointer" }}
      >
        {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
      </select>
      <ChevronDown size={14} color={col.n600} style={{ position: "absolute", right: 14, top: 12, pointerEvents: "none" }} />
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
      .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR") : (b.progresso ?? 0) - (a.progresso ?? 0)));
  }, [projetos, status, busca, ordem]);

  const resumo = (p) => `${p.tarefas ?? 0} ${p.tarefas === 1 ? "tarefa" : "tarefas"} · ${p.anotacoes ?? 0} ${p.anotacoes === 1 ? "anotação" : "anotações"}`;

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: sp.s3 }}>
        {saudacao}
        <Button variant="primario" icon={Plus} onClick={onNovo}>Novo Projeto</Button>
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
        <SelectBox value={ordem} onChange={setOrdem} options={[{ value: "nome", label: "Ordenar por nome do projeto" }, { value: "progresso", label: "Ordenar por progresso" }]} width={235} />
        <SelectBox value={visao} onChange={setVisao} options={[{ value: "cartao", label: "Cartão" }, { value: "lista", label: "Lista" }]} width={110} />
      </div>

      {visao === "cartao" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 320px))", gap: 20 }}>
          {lista.map((p) => (
            <ProjectCard
              key={p.id} titulo={p.nome} resumo={resumo(p)} progresso={p.progresso ?? 0}
              atualizado={p.atualizado ?? "Atualizado agora"} capa={p.capa ?? fx.g400} imagem={p.imagem} onClick={() => onAbrir(p)}
              onAlterarImagem={(arquivo) => onAlterarCapa(p, arquivo)}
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
              <span style={{ color: col.n600 }}>{p.progresso ?? 0}% concluído</span>
            </button>
          ))}
        </Card>
      )}

      {lista.length === 0 && <p style={{ ...type.corpoCompacto, color: col.n500, margin: 0 }}>Nenhum projeto encontrado com esses filtros.</p>}
    </div>
  );
}

function FichaField({ label, children, width }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: width ? "0 0 auto" : 1, width, minWidth: 0 }}>
      <label style={{ ...type.rotulo, fontWeight: 500, fontSize: 12, letterSpacing: "0.04em", color: col.n600 }}>{label}</label>
      {children}
    </div>
  );
}

const fichaInput = (err) => ({
  width: "100%", borderRadius: radius.r2, border: `1px solid ${err ? col.danger : col.n100}`, background: col.n0,
  padding: "10px 12px", ...type.corpoCompacto, color: col.n900, fontFamily: "'IBM Plex Sans'",
});

// Campo "pílula" cinza com lista fixa vinda do banco de dados
function PillSelect({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = usePopoverClose(open, () => setOpen(false));
  return (
    <div ref={ref} style={{ position: "relative", alignSelf: "flex-start" }}>
      <button
        type="button" className="mdca-focus" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px 8px 14px", borderRadius: radius.pill, border: "none", background: col.n200, cursor: "pointer", ...type.corpoCompacto, fontWeight: 500, color: col.n900 }}
      >
        {value}
        <ChevronDown size={14} />
      </button>
      {open && (
        <ul role="listbox" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, zIndex: 20, minWidth: 230, margin: 0, padding: 4, listStyle: "none", background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r2, boxShadow: shadow.s2 }}>
          {options.map((o) => (
            <li key={o} role="option" aria-selected={o === value}>
              <button
                type="button" className="mdca-focus mdca-option" onClick={() => { onChange(o); setOpen(false); }}
                style={{ width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: radius.r1, border: "none", background: o === value ? col.g50 : "transparent", cursor: "pointer", ...type.corpoCompacto, color: col.n900 }}
              >
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FichaEvolucaoScreen({ projeto, onVoltarPainel, onVoltarProjeto, onSalvar }) {
  const dataHoje = new Date().toLocaleDateString("pt-BR");
  const [f, setF] = useState({ educando: "", data: dataHoje, registro: "", encaminhamento: "", programa: PROGRAMAS[0], tecnico: TECNICOS[0] });
  const [erro, setErro] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function salvar() {
    if (!f.educando.trim() || !f.registro.trim()) { setErro(true); return; }
    onSalvar({ id: Date.now(), projetoId: projeto.id, ...f, educando: f.educando.trim(), registro: f.registro.trim(), encaminhamento: f.encaminhamento.trim() });
  }

  const linkCrumb = { background: "none", border: "none", padding: 0, cursor: "pointer", ...type.legenda, color: col.n600 };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "100%", background: col.sec, padding: `${sp.s6}px ${sp.s7}px ${sp.s4}px`, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <nav aria-label="Trilha de navegação" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ArrowLeft size={16} color={col.n600} />
          <button className="mdca-focus" style={linkCrumb} onClick={onVoltarPainel}>Painel de Projetos</button>
          <span style={{ ...type.legenda, color: col.n600 }}>/</span>
          <button className="mdca-focus" style={linkCrumb} onClick={onVoltarProjeto}>{projeto.nome}</button>
          <span style={{ ...type.legenda, color: col.n600 }}>/</span>
          <span style={{ ...type.legenda, color: col.n600 }}>Nova Ficha de Evolução</span>
        </nav>
        <PageHeader title="Ficha de Evolução" subtitle="Registro diário de atendimento ao educando.">
          <Button variant="primario" onClick={salvar}>Salvar Registro</Button>
        </PageHeader>
      </div>

      <div style={{ width: "100%", maxWidth: 880, padding: `${sp.s4}px ${sp.s4}px ${sp.s8}px`, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px 10px 14px", borderRadius: radius.r2, background: col.n200 }}>
          <Info size={18} color={col.n600} style={{ flexShrink: 0 }} />
          <span style={{ fontFamily: "'IBM Plex Sans'", fontSize: 12.5, color: col.n600 }}>
            Campos em formato de pílula cinza (com ⌄) puxam uma lista fixa de opções do banco de dados. Clique para ver as opções disponíveis.
          </span>
        </div>

        <div style={{ background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: "28px 32px 32px", display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FichaField label="Nome do educando">
              <input className="mdca-focus" style={fichaInput(erro && !f.educando.trim())} value={f.educando} onChange={set("educando")} placeholder="Ex.: Ana Clara Souza" />
            </FichaField>
            <FichaField label="Data" width={200}>
              <div style={{ position: "relative" }}>
                <Calendar size={16} color={col.n600} style={{ position: "absolute", left: 12, top: 11, pointerEvents: "none" }} />
                <input className="mdca-focus" style={{ ...fichaInput(false), paddingLeft: 36 }} value={f.data} onChange={set("data")} inputMode="numeric" placeholder="dd/mm/aaaa" />
              </div>
            </FichaField>
          </div>
          <FichaField label="Registro de atendimento">
            <textarea className="mdca-focus" rows={3} style={{ ...fichaInput(erro && !f.registro.trim()), resize: "vertical" }} value={f.registro} onChange={set("registro")} placeholder="Descreva o que foi observado e realizado durante o atendimento..." />
          </FichaField>
          <FichaField label="Encaminhamento">
            <textarea className="mdca-focus" rows={2} style={{ ...fichaInput(false), resize: "vertical" }} value={f.encaminhamento} onChange={set("encaminhamento")} placeholder="Ex.: encaminhado para psicóloga / assistente social..." />
          </FichaField>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FichaField label="Educando / Programa" width={240}>
              <PillSelect value={f.programa} options={PROGRAMAS} onChange={(v) => setF({ ...f, programa: v })} />
            </FichaField>
            <FichaField label="Técnico responsável pelo atendimento" width={280}>
              <PillSelect value={f.tecnico} options={TECNICOS} onChange={(v) => setF({ ...f, tecnico: v })} />
            </FichaField>
          </div>
          {erro && (
            <span role="alert" style={{ ...type.legenda, color: col.danger, display: "flex", alignItems: "center", gap: 4 }}>
              <AlertCircle size={13} /> Preencha o nome do educando e o registro de atendimento.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function PrestacaoContasScreen({ lancamentos, permitido, onSolicitar, solicitado, onToast }) {
  if (!permitido) {
    return (
      <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
        <PageHeader title="Prestação de contas" />
        <Card>
          <RestrictedState texto="Este relatório é restrito à coordenação administrativa. Solicite acesso a quem administra o portal." onRequestAccess={onSolicitar} requested={solicitado} />
        </Card>
      </div>
    );
  }
  const porRubrica = RUBRICAS.map((r) => ({
    rubrica: r,
    total: lancamentos.filter((l) => l.rubrica === r).reduce((s, l) => s + l.valor, 0),
    registros: lancamentos.filter((l) => l.rubrica === r).length,
  })).filter((r) => r.registros > 0);

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Prestação de contas" />
      <DataTable
        rows={porRubrica} loading={false} getId={(r) => r.rubrica}
        searchPlaceholder="Buscar rubrica" searchKeys={["rubrica"]}
        exportName="prestacao-de-contas.csv" onToast={onToast} footerLabel="rubricas"
        emptyPrimeiro="Nenhuma rubrica movimentada no período."
        columns={[
          { key: "rubrica", label: "Rubrica" },
          { key: "registros", label: "Registros", align: "right", mono: true },
          { key: "total", label: "Total", align: "right", mono: true, render: (r) => <span style={{ color: r.total < 0 ? col.danger : col.n900 }}>{fmtBRL(r.total)}</span>, csv: (r) => r.total.toFixed(2) },
        ]}
      />
    </div>
  );
}

/* =================================================================
   TELAS — ADMINISTRATIVO
==================================================================*/
function PainelAdm({ nome, projetos, onAbrirProjeto, onNovoProjeto, onAlterarCapa }) {
  return (
    <div>
      <PainelProjetosAdm saudacao={<Saudacao nome={nome} />} projetos={projetos} onAbrir={onAbrirProjeto} onNovo={onNovoProjeto} onAlterarCapa={onAlterarCapa} />
    </div>
  );
}

function PessoasScreen({ pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas.map((p) => ({ ...p, projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Pessoas">
        <Button variant="primario" icon={Plus} onClick={onNova}>Cadastrar pessoa</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, e-mail ou projeto" searchKeys={["nome", "email", "projetosNomes"]}
        filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
        emptyPrimeiro="Nenhuma pessoa cadastrada ainda." emptyActionLabel="Cadastrar pessoa" onEmptyAction={onNova}
        exportName="pessoas.csv" onToast={onToast} footerLabel="pessoas"
        columns={[
          { key: "nome", label: "Nome" },
          { key: "email", label: "E-mail" },
          { key: "perfil", label: "Perfil de acesso", render: (r) => <PerfilTag perfil={r.perfil} /> },
          { key: "projetosNomes", label: "Projetos", render: (r) => <span style={{ color: col.n600 }}>{r.projetosNomes}</span> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button>
                <button className="mdca-focus" onClick={() => onExcluir(r)} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}>
                  <Trash2 size={16} color={col.n400} />
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function EquipeScreen({ titulo, perfis, mostrarPerfil, botao, pessoas, projetos, onNova, onEditar, onExcluir, onToast }) {
  const rows = pessoas
    .filter((p) => perfis.includes(p.perfil))
    .map((p) => ({ ...p, projetosNomes: (p.projetos || []).map((id) => projetos.find((x) => x.id === id)?.nome).filter(Boolean).join(", ") || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title={titulo}>
        <Button variant="primario" icon={Plus} onClick={onNova}>{botao}</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, e-mail ou projeto" searchKeys={["nome", "email", "projetosNomes"]}
        emptyPrimeiro={`Nenhum registro em ${titulo.toLowerCase()} ainda.`} emptyActionLabel={botao} onEmptyAction={onNova}
        exportName={`${titulo.toLowerCase()}.csv`} onToast={onToast} footerLabel={titulo.toLowerCase()}
        columns={[
          { key: "nome", label: "Nome" },
          { key: "email", label: "E-mail" },
          ...(mostrarPerfil ? [{ key: "perfil", label: "Área", render: (r) => <PerfilTag perfil={r.perfil} /> }] : []),
          { key: "projetosNomes", label: "Projetos", render: (r) => <span style={{ color: col.n600 }}>{r.projetosNomes}</span> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button>
                <button className="mdca-focus" aria-label={`Remover ${r.nome}`} onClick={() => onExcluir(r)} style={{ background: "none", border: "none", cursor: "pointer", padding: 6 }}>
                  <Trash2 size={16} color={col.n400} />
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function CriancasScreen({ criancas, projetos, onNova, onEditar, onToast }) {
  const rows = criancas.map((c) => ({ ...c, idade: idadeDe(c.nascimento) ?? c.idade, projetoNome: projetos.find((p) => p.id === c.projetoId)?.nome || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Crianças">
        <Button variant="primario" icon={Plus} onClick={onNova}>Cadastrar criança</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false} onRowClick={onEditar}
        searchPlaceholder="Buscar por nome, responsável ou projeto" searchKeys={["nome", "responsavel", "projetoNome"]}
        emptyPrimeiro="Nenhuma criança cadastrada ainda." emptyActionLabel="Cadastrar criança" onEmptyAction={onNova}
        exportName="criancas.csv" onToast={onToast} footerLabel="crianças"
        columns={[
          { key: "nome", label: "Nome" },
          { key: "idade", label: "Idade", align: "right", mono: true },
          { key: "responsavel", label: "Responsável" },
          { key: "projetoNome", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projetoNome}</span> },
          { key: "acoes", label: "", sortable: false, align: "right", acao: true, render: (r) => <Button small variant="secundario" onClick={() => onEditar(r)}>Editar</Button> },
        ]}
      />
    </div>
  );
}

function NovaCriancaModal({ projetos, crianca, projetoInicial, onCancel, onSave }) {
  const [f, setF] = useState(crianca ? { ...crianca, nascimento: crianca.nascimento || "", projetoId: crianca.projetoId != null ? String(crianca.projetoId) : "" } : { nome: "", nascimento: "", responsavel: "", projetoId: projetoInicial ? String(projetoInicial) : "" });
  const [erro, setErro] = useState(false);
  const nascimentoOk = !!f.nascimento && f.nascimento <= isoDe(new Date());
  function submit() {
    if (!f.nome.trim() || !f.responsavel.trim() || !nascimentoOk) { setErro(true); return; }
    onSave({ id: f.id || Date.now(), nome: f.nome.trim(), nascimento: f.nascimento, idade: idadeDe(f.nascimento), responsavel: f.responsavel.trim(), projetoId: f.projetoId ? Number(f.projetoId) : null });
  }
  return (
    <Modal title={crianca ? "Editar criança" : "Cadastrar criança"} onCancel={onCancel} onConfirm={submit} confirmLabel={crianca ? "Salvar criança" : "Cadastrar criança"} variant="primario" width={520}>
      <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          <input className="mdca-focus" style={inputStyle(erro && !f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <div style={{ display: "flex", gap: sp.s3 }}>
          <Field label="Data de nascimento" error={erro && !nascimentoOk ? "Informe uma data de nascimento válida." : undefined}>
            <input className="mdca-focus" type="date" max={isoDe(new Date())} style={inputStyle(erro && !nascimentoOk)} value={f.nascimento} onChange={(e) => setF({ ...f, nascimento: e.target.value })} />
          </Field>
          <Field label="Responsável" error={erro && !f.responsavel.trim() ? "Informe o responsável." : undefined}>
            <input className="mdca-focus" style={inputStyle(erro && !f.responsavel.trim())} value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} />
          </Field>
        </div>
        <Field label="Projeto" optional>
          <select className="mdca-focus" style={inputStyle(false)} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>
            <option value="">Sem projeto</option>
            {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

function SolicitacoesScreen({ solicitacoes, onAprovar, onRecusar, onToast }) {
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Solicitações" />
      <DataTable
        rows={solicitacoes} loading={false}
        searchPlaceholder="Buscar solicitante" searchKeys={["nome", "email", "acesso", "status"]}
        filtro={{ label: "Status", opcoes: ["Pendente", "Aprovado", "Recusado"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhuma solicitação de acesso até agora."
        exportName="solicitacoes.csv" onToast={onToast} footerLabel="solicitações"
        columns={[
          { key: "data", label: "Data" },
          { key: "nome", label: "Solicitante" },
          { key: "email", label: "E-mail" },
          { key: "acesso", label: "Acesso pedido", render: (r) => <PerfilTag perfil={r.acesso === "psicologia" ? "psicologo" : r.acesso} /> },
          { key: "justificativa", label: "Justificativa", render: (r) => <span style={{ color: col.n600 }}>{r.justificativa || "—"}</span> },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          {
            key: "acoes", label: "", sortable: false, align: "right", acao: true,
            render: (r) => r.status === "Pendente" ? (
              <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
                <Button small variant="primario" onClick={() => onAprovar(r)}>Aprovar</Button>
                <Button small variant="destrutivo" onClick={() => onRecusar(r)}>Recusar</Button>
              </div>
            ) : <span style={{ ...type.legenda, color: col.n400 }}>Resolvido</span>,
          },
        ]}
      />
    </div>
  );
}

/* =================================================================
   TELAS — PSICOLOGIA
==================================================================*/
function AtendimentosScreen({ atendimentos, projetos, onNovo, onToast }) {
  const rows = atendimentos.map((a) => ({ ...a, projeto: projetos.find((p) => p.id === a.projetoId)?.nome || "—" }));
  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
      <PageHeader title="Atendimentos">
        <Button variant="primario" icon={Plus} onClick={onNovo}>Registrar atendimento</Button>
      </PageHeader>
      <DataTable
        rows={rows} loading={false}
        searchPlaceholder="Buscar por criança, projeto ou psicólogo" searchKeys={["crianca", "projeto", "psicologo", "tipo", "status"]}
        filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
        emptyPrimeiro="Nenhum atendimento registrado ainda." emptyActionLabel="Registrar atendimento" onEmptyAction={onNovo}
        exportName="atendimentos.csv" onToast={onToast} footerLabel="atendimentos"
        columns={[
          { key: "data", label: "Data" },
          { key: "crianca", label: "Criança ou adolescente" },
          { key: "projeto", label: "Projeto", render: (r) => <span style={{ color: col.n600 }}>{r.projeto}</span> },
          { key: "psicologo", label: "Psicólogo" },
          { key: "tipo", label: "Tipo" },
          { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
        ]}
      />
    </div>
  );
}

function SolicitarAcessoScreen({ usuario, solicitacoes, onSolicitar }) {
  const [acesso, setAcesso] = useState("financeiro");
  const [justificativa, setJustificativa] = useState("");
  const minhas = solicitacoes.filter((s) => s.email === usuario.email);
  const pendente = minhas.some((s) => s.status === "Pendente");

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Solicitar acesso" />
      <Card padding={sp.s5}>
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <p style={{ ...type.corpo, color: col.n600, margin: 0, maxWidth: 520 }}>
            Seu perfil dá acesso ao portal de psicologia. Para ver o portal financeiro ou o administrativo, a coordenação precisa aprovar.
          </p>
          <Field label="Portal">
            <select className="mdca-focus" style={inputStyle(false)} value={acesso} onChange={(e) => setAcesso(e.target.value)}>
              <option value="financeiro">Financeiro</option>
              <option value="administrativo">Administrativo</option>
            </select>
          </Field>
          <Field label="Justificativa" optional>
            <input className="mdca-focus" style={inputStyle(false)} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Ex.: preciso conferir gastos do projeto de acolhimento" />
          </Field>
          <div>
            <Button variant="primario" icon={KeyRound} disabled={pendente} onClick={() => { onSolicitar(acesso, justificativa); setJustificativa(""); }}>
              {pendente ? "Você já tem um pedido pendente" : "Enviar solicitação"}
            </Button>
          </div>
        </div>
      </Card>

      <div>
        <h3 style={{ ...type.t3, color: col.n900, margin: `0 0 ${sp.s3}px` }}>Meus pedidos</h3>
        <Card>
          {minhas.length === 0 ? (
            <EmptyState title="Você ainda não pediu acesso a outro portal." />
          ) : minhas.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `12px ${sp.s5}px`, borderTop: i === 0 ? "none" : `1px solid ${col.n100}` }}>
              <div>
                <div style={{ ...type.corpoCompacto, color: col.n900 }}>Acesso {PERFIS[s.acesso]?.label || s.acesso}</div>
                <div style={{ ...type.legenda, color: col.n500 }}>Pedido em {s.data}{s.justificativa ? ` · ${s.justificativa}` : ""}</div>
              </div>
              <Tag label={s.status} />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

/* =================================================================
   CONFIGURAÇÕES
==================================================================*/
function Toggle({ checked, onChange }) {
  return (
    <button
      className="mdca-focus" role="switch" aria-checked={checked} onClick={onChange}
      style={{ width: 40, height: 22, borderRadius: radius.pill, border: "none", cursor: "pointer", background: checked ? col.g500 : col.n200, position: "relative", transition: "background 140ms", flexShrink: 0 }}
    >
      <span style={{ position: "absolute", top: 2, left: checked ? 20 : 2, width: 18, height: 18, borderRadius: "50%", background: col.n0, transition: "left 140ms cubic-bezier(.2,0,0,1)", boxShadow: shadow.s1 }} />
    </button>
  );
}

function SettingRow({ title, description, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s5, padding: `${sp.s4}px ${sp.s5}px` }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 420 }}>
        <span style={{ ...type.destaque, color: col.n900 }}>{title}</span>
        {description && <span style={{ ...type.legenda, color: col.n500 }}>{description}</span>}
      </div>
      {children}
    </div>
  );
}

function ConfiguracoesScreen({ usuario, aba, onMudarAba, onSalvarPerfil, density, onMudarDensidade, tema, onMudarTema, onAlterarFoto, onRemoverFoto, notificacoes, onToggleNotificacoes, onTrocarSenha }) {
  const fotoInputRef = useRef(null);
  const [nome, setNome] = useState(usuario.nome);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [erroSenha, setErroSenha] = useState(null);

  function salvarSenha() {
    if (!senhaAtual || !senhaNova) { setErroSenha("Preencha os dois campos."); return; }
    const ok = onTrocarSenha(senhaAtual, senhaNova);
    if (!ok) { setErroSenha("Senha atual incorreta."); return; }
    setErroSenha(null);
    setSenhaAtual(""); setSenhaNova("");
  }

  const abas = [
    { key: "perfil", label: "Perfil" },
    { key: "preferencias", label: "Preferências" },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Configurações" subtitle="Sua conta e preferências de exibição" />

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => onMudarAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "perfil" && (
        <Card padding={sp.s5}>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: sp.s4, flexWrap: "wrap" }}>
              <Avatar nome={usuario.nome} foto={usuario.foto} size={88} borda={3} />
              <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
                <input ref={fotoInputRef} type="file" accept="image/*" hidden onChange={(e) => { const arq = e.target.files?.[0]; if (arq) onAlterarFoto(arq); e.target.value = ""; }} />
                <div style={{ display: "flex", gap: sp.s2, flexWrap: "wrap" }}>
                  <Button variant="secundario" icon={Camera} onClick={() => fotoInputRef.current?.click()}>{usuario.foto ? "Trocar foto" : "Adicionar foto"}</Button>
                  {usuario.foto && <Button variant="destrutivo" icon={Trash2} onClick={onRemoverFoto}>Remover foto</Button>}
                </div>
                <span style={{ ...type.legenda, color: col.n500 }}>JPG ou PNG, até 5 MB. A foto é recortada em formato quadrado.</span>
              </div>
            </div>
            <Field label="Nome de exibição">
              <input className="mdca-focus" style={inputStyle(false)} value={nome} onChange={(e) => setNome(e.target.value)} />
            </Field>
            <Field label="E-mail">
              <input disabled style={{ ...inputStyle(false), background: col.n50, color: col.n500 }} value={usuario.email} readOnly />
            </Field>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
              <label style={{ ...type.destaque, color: col.n900 }}>Perfil de acesso</label>
              <div style={{ display: "flex", gap: sp.s2 }}>
                <PerfilTag perfil={usuario.perfil} />
                {usuario.superior && <Tag label="ADM superior" tone={{ bg: col.g50, text: col.g700, border: col.g100 }} />}
              </div>
            </div>
            <div><Button variant="primario" onClick={() => onSalvarPerfil(nome.trim())} disabled={!nome.trim() || nome.trim() === usuario.nome}>Salvar perfil</Button></div>
          </div>
        </Card>
      )}

      {aba === "preferencias" && (
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <Card>
            <SettingRow title="Aparência" description="Escolha entre o tema claro e o escuro. A escolha fica salva neste navegador.">
              <div style={{ display: "flex", gap: 4, background: col.secSoft, borderRadius: radius.r2, padding: 3 }}>
                {[{ v: "light", rotulo: "Claro", I: Sun }, { v: "dark", rotulo: "Escuro", I: Moon }].map(({ v, rotulo, I }) => (
                  <button key={v} className="mdca-focus" aria-pressed={tema === v} onClick={() => onMudarTema(v)} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: tema === v ? col.n0 : "transparent", boxShadow: tema === v ? shadow.s1 : "none", ...type.corpoCompacto, color: tema === v ? col.n900 : col.n500 }}>
                    <I size={14} /> {rotulo}
                  </button>
                ))}
              </div>
            </SettingRow>
            <div style={{ borderTop: `1px solid ${col.n100}` }} />
            <SettingRow title="Densidade da interface" description="Compacta cabe mais linhas na tela; padrão dá mais espaço para os alvos de toque.">
              <div style={{ display: "flex", gap: 4, background: col.secSoft, borderRadius: radius.r2, padding: 3 }}>
                <button className="mdca-focus" onClick={() => onMudarDensidade("padrao")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "padrao" ? col.n0 : "transparent", boxShadow: density === "padrao" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "padrao" ? col.n900 : col.n500 }}>
                  <Rows3 size={14} /> Padrão
                </button>
                <button className="mdca-focus" onClick={() => onMudarDensidade("compacta")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "compacta" ? col.n0 : "transparent", boxShadow: density === "compacta" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "compacta" ? col.n900 : col.n500 }}>
                  <Rows2 size={14} /> Compacta
                </button>
              </div>
            </SettingRow>
            <div style={{ borderTop: `1px solid ${col.n100}` }} />
            <SettingRow title="Notificações por e-mail" description="Receber um resumo quando houver pendências no seu portal.">
              <Toggle checked={notificacoes} onChange={onToggleNotificacoes} />
            </SettingRow>
          </Card>

          <Card padding={sp.s5}>
            <h3 style={{ ...type.t3, color: col.n900, margin: "0 0 4px" }}>Trocar senha</h3>
            <p style={{ ...type.legenda, color: col.n500, margin: "0 0 16px" }}>Confirme a senha atual para definir uma nova.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erroSenha && <ErrorBanner message={erroSenha} onRetry={salvarSenha} />}
              <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap" }}>
                <Field label="Senha atual">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
                </Field>
                <Field label="Nova senha">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} />
                </Field>
              </div>
              <div><Button variant="secundario" icon={KeyRound} onClick={salvarSenha}>Atualizar senha</Button></div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* =================================================================
   FICHAS — modelos do parceiro, preenchidas e associadas a um alvo
==================================================================*/
const LARGURA_CAMPO = {
  inteira: "1 1 100%",
  metade: "1 1 calc(50% - 8px)",
  terco: "1 1 calc(33% - 11px)",
};

function CampoFicha({ campo, valor, onChange }) {
  const flex = LARGURA_CAMPO[campo.w] || LARGURA_CAMPO.metade;
  const envolver = (conteudo) => (
    <div style={{ flex, minWidth: 180, display: "flex" }}>
      <Field label={campo.label}>{conteudo}</Field>
    </div>
  );
  if (campo.tipo === "area") {
    return envolver(<textarea className="mdca-focus" rows={campo.linhas} style={{ ...inputStyle(false), height: "auto", padding: "10px 12px", resize: "vertical", fontFamily: "inherit" }} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />);
  }
  if (campo.tipo === "selecao") {
    return envolver(
      <select className="mdca-focus" style={inputStyle(false)} value={valor ?? ""} onChange={(e) => onChange(e.target.value)}>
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
  return envolver(<input className="mdca-focus" type={tipoInput} style={inputStyle(false)} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />);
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

function FichasScreen({ fichas, criancas, pessoas, onSalvar, onToast }) {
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
        {FICHAS.map((m) => (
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
        filtro={{ label: "Ficha", opcoes: FICHAS.map((m) => m.titulo), valor: (r) => r.ficha }}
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

/* =================================================================
   CALENDÁRIO — eventos de todos os projetos do usuário
==================================================================*/
const ANO_DADOS = 2026; // os dados de exemplo (dd/mm) não trazem ano
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isoDeDM = (dm) => { const [d, m] = dm.split("/"); return `${ANO_DADOS}-${m}-${d}`; };
const isoMaisDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDe(d); };
const brDeIso = (iso) => iso.split("-").reverse().join("/");

const EVENTOS_INICIAIS = [
  { id: 5, data: isoMaisDias(0), titulo: "Reunião de alinhamento da equipe", projetoId: 1, tipo: "evento" },
  { id: 1, data: isoMaisDias(2), titulo: "Reunião de equipe", projetoId: 1, tipo: "evento" },
  { id: 2, data: isoMaisDias(6), titulo: "Oficina aberta às famílias", projetoId: 2, tipo: "evento" },
  { id: 3, data: isoMaisDias(9), titulo: "Estudo de caso", projetoId: 3, tipo: "evento" },
  { id: 4, data: isoMaisDias(15), titulo: "Planejamento mensal", projetoId: 1, tipo: "evento" },
];

const COR_EVENTO = {
  evento: { bg: col.g100, text: col.g800, label: "Evento" },
  atendimento: { bg: col.infoBg, text: col.info, label: "Atendimento" },
  lancamento: { bg: col.warningBg, text: col.warning, label: "Lançamento" },
  aniversarioCrianca: { bg: col.rosaBg, text: col.rosa, label: "Aniversário de criança" },
  aniversarioFuncionario: { bg: col.violetaBg, text: col.violeta, label: "Aniversário de funcionário" },
};

/* ---- aniversários ---- */
const ehBissexto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

// "AAAA-MM-DD" de nascimento -> data do aniversário no ano pedido (29/02 cai em 28/02 nos anos não bissextos)
function aniversarioNoAno(nascimentoIso, ano) {
  const [, m, d] = nascimentoIso.split("-");
  const dia = m === "02" && d === "29" && !ehBissexto(ano) ? "28" : d;
  return `${ano}-${m}-${dia}`;
}

function idadeDe(nascimentoIso, ref = new Date()) {
  if (!nascimentoIso) return null;
  const [a, m, d] = nascimentoIso.split("-").map(Number);
  const mesAtual = ref.getMonth() + 1;
  return ref.getFullYear() - a - (mesAtual < m || (mesAtual === m && ref.getDate() < d) ? 1 : 0);
}

const textoAnos = (n) => `faz ${n} ${n === 1 ? "ano" : "anos"}`;

// Gera os aniversários de todas as crianças e de todos os funcionários (contas) para os anos informados.
function eventosAniversario(criancas, pessoas, anos) {
  const lista = [];
  anos.forEach((ano) => {
    criancas.forEach((c) => {
      if (!c.nascimento) return;
      lista.push({ id: `ac${c.id}-${ano}`, data: aniversarioNoAno(c.nascimento, ano), titulo: `Aniversário — ${c.nome}`, rotulo: c.nome, detalhe: textoAnos(ano - Number(c.nascimento.slice(0, 4))), projetoId: c.projetoId, tipo: "aniversarioCrianca" });
    });
    pessoas.forEach((p) => {
      if (!p.nascimento) return;
      lista.push({ id: `af${p.id}-${ano}`, data: aniversarioNoAno(p.nascimento, ano), titulo: `Aniversário — ${p.nome}`, rotulo: p.nome, projetoId: null, tipo: "aniversarioFuncionario" });
    });
  });
  return lista;
}

// Cada item do checklist do calendário tem uma chave; o que estiver "oculto" fica guardado numa lista.
const FILTRO_ANIV_CRIANCAS = "aniversarios:criancas";
const FILTRO_ANIV_FUNCIONARIOS = "aniversarios:funcionarios";
const chaveFiltro = (e) =>
  e.tipo === "aniversarioCrianca" ? FILTRO_ANIV_CRIANCAS
    : e.tipo === "aniversarioFuncionario" ? FILTRO_ANIV_FUNCIONARIOS
      : `projeto:${e.projetoId}`;

const VISTO_KEY = "mdca-calendario-visto";
function vistoInicial() {
  try {
    const salvo = JSON.parse(localStorage.getItem(VISTO_KEY) || "{}");
    return salvo && typeof salvo === "object" && !Array.isArray(salvo) ? salvo : {};
  } catch { return {}; }
}

// Componente invisível: ao abrir o calendário, registra que o usuário já viu os itens de hoje (a bolinha some).
function MarcarCalendarioVisto({ assinatura, onVisto }) {
  useEffect(() => { if (assinatura) onVisto(assinatura); }, [assinatura]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const FILTROS_KEY = "mdca-calendario-ocultos";
function filtrosIniciais() {
  try {
    const salvo = JSON.parse(localStorage.getItem(FILTROS_KEY) || "[]");
    return Array.isArray(salvo) ? salvo.filter((x) => typeof x === "string") : [];
  } catch { return []; }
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

function CalendarioScreen({ eventos, projetos, criancas, pessoas, ocultos, onMudarOcultos, onNovo }) {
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
          <Button variant="primario" icon={Plus} onClick={onNovo}>Novo evento</Button>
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

function NovoEventoModal({ projetos, onCancel, onCreate }) {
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

/* =================================================================
   SHELL
==================================================================*/
function Sidebar({ collapsed, portais, portal, section, onNavigate, pendentes = 0, eventoHoje = false }) {
  return (
    <aside style={{ width: collapsed ? 64 : 248, flexShrink: 0, background: col.sec, borderRight: `1px solid ${col.n100}`, display: "flex", flexDirection: "column", transition: "width 200ms cubic-bezier(.2,0,0,1)", overflow: "hidden" }}>
      <div style={{ padding: sp.s4, borderBottom: `1px solid ${col.n100}` }}>{collapsed ? <Logo variant="mono" /> : <Logo />}</div>
      <nav style={{ padding: sp.s3, display: "flex", flexDirection: "column", gap: sp.s5, overflowY: "auto" }}>
        {portais.map((key) => {
          const group = NAV[key];
          return (
            <div key={key}>
              {!collapsed && <div style={{ ...type.rotulo, color: col.n500, padding: "0 8px", marginBottom: sp.s2 }}>{group.label}</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {group.items.map((item) => {
                  const active = portal === key && section === item.key;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key} title={collapsed ? item.label : undefined} onClick={() => onNavigate(key, item.key)} className="mdca-focus"
                      style={{ display: "flex", alignItems: "center", gap: sp.s3, padding: "8px", borderRadius: radius.r2, border: "none", cursor: "pointer", textAlign: "left", background: active ? col.g50 : "transparent", color: active ? col.g700 : col.n600, ...type.destaque, fontWeight: active ? 500 : 400 }}
                    >
                      <span style={{ position: "relative", display: "flex" }}>
                        <Icon size={18} color={active ? col.g600 : col.n500} fill={active ? col.g100 : "none"} />
                        {collapsed && item.key === "solicitacoes" && pendentes > 0 && <span style={{ position: "absolute", top: -3, right: -3, width: 9, height: 9, borderRadius: "50%", background: col.danger }} />}
                        {collapsed && item.key === "calendario" && eventoHoje && <span aria-label="Há eventos hoje" style={{ position: "absolute", top: -3, right: -3, width: 9, height: 9, borderRadius: "50%", background: col.danger }} />}
                      </span>
                      {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                      {!collapsed && item.key === "solicitacoes" && pendentes > 0 && (
                        <span aria-label={`${pendentes} solicitações pendentes`} style={{ width: 10, height: 10, borderRadius: "50%", background: col.danger, flexShrink: 0 }} />
                      )}
                      {!collapsed && item.key === "calendario" && eventoHoje && (
                        <span role="img" aria-label="Há eventos hoje" title="Há eventos hoje" style={{ width: 10, height: 10, borderRadius: "50%", background: col.danger, flexShrink: 0 }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function Topbar({ crumbs, collapsed, onToggleCollapse, usuario, pendentes, onLogout, onVerSolicitacoes, onAbrirPerfil, onAbrirConfig, tema, onAlternarTema }) {
  const [notif, setNotif] = useState(false);
  const [acc, setAcc] = useState(false);
  const notifRef = usePopoverClose(notif, () => setNotif(false));
  const accRef = usePopoverClose(acc, () => setAcc(false));

  return (
    <header style={{ height: 64, borderBottom: `1px solid ${fx.g900}`, display: "flex", alignItems: "center", justifyContent: "space-between", padding: `0 ${sp.s5}px`, background: fx.g800, flexShrink: 0, gap: sp.s4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s3, minWidth: 0 }}>
        <button className="mdca-focus" onClick={onToggleCollapse} style={{ background: "none", border: "none", cursor: "pointer", padding: 6, borderRadius: radius.r1 }}>
          {collapsed ? <PanelLeftOpen size={18} color={fx.g100} /> : <PanelLeftClose size={18} color={fx.g100} />}
        </button>
        <nav aria-label="Caminho" style={{ display: "flex", alignItems: "center", gap: 2, overflow: "hidden" }}>
          {crumbs.map((c2, i) => {
            const ultimo = i === crumbs.length - 1;
            const estilo = { ...type.corpoCompacto, color: ultimo ? fx.branco : fx.g200 };
            return (
              <span key={i} style={{ display: "flex", alignItems: "center", gap: 2, whiteSpace: "nowrap" }}>
                {i > 0 && <ChevronRight size={14} color={fx.g300} />}
                {c2.onClick && !ultimo ? (
                  <button className="mdca-focus mdca-crumb" onClick={c2.onClick} style={{ ...estilo, background: "none", border: "none", cursor: "pointer", padding: "2px 6px", borderRadius: radius.r1 }}>{c2.label}</button>
                ) : (
                  <span aria-current={ultimo ? "page" : undefined} style={{ ...estilo, padding: "2px 6px" }}>{c2.label}</span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: sp.s3 }}>
        <PerfilTag perfil={usuario.perfil} />
        <button
          className="mdca-focus" onClick={onAlternarTema}
          aria-label={tema === "dark" ? "Ativar modo claro" : "Ativar modo escuro"} title={tema === "dark" ? "Modo claro" : "Modo escuro"}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 8, borderRadius: radius.r2, display: "flex" }}
        >
          {tema === "dark" ? <Sun size={18} color={fx.g100} /> : <Moon size={18} color={fx.g100} />}
        </button>
        <div ref={notifRef} style={{ position: "relative" }}>
          <button className="mdca-focus" onClick={() => setNotif((o) => !o)} style={{ position: "relative", background: notif ? fx.g700 : "none", border: "none", cursor: "pointer", padding: 8, borderRadius: radius.r2, display: "flex" }}>
            <Bell size={18} color={fx.g100} />
            {pendentes > 0 && <span style={{ position: "absolute", top: 6, right: 6, width: 7, height: 7, borderRadius: "50%", background: col.danger }} />}
          </button>
          {notif && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 300, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, overflow: "hidden" }}>
              <div style={{ padding: sp.s4, borderBottom: `1px solid ${col.n100}`, ...type.destaque, color: col.n900 }}>Notificações</div>
              <div style={{ padding: sp.s4, ...type.corpoCompacto, color: col.n600 }}>
                {pendentes > 0
                  ? `${pendentes} solicitação${pendentes > 1 ? "ões" : ""} de acesso aguardando revisão.`
                  : "Nada pendente por aqui."}
              </div>
              {pendentes > 0 && onVerSolicitacoes && (
                <button className="mdca-focus" onClick={() => { setNotif(false); onVerSolicitacoes(); }} style={{ width: "100%", padding: sp.s3, background: "none", border: "none", borderTop: `1px solid ${col.n100}`, cursor: "pointer", color: col.g700, ...type.legenda, fontWeight: 500 }}>
                  Ver solicitações
                </button>
              )}
            </div>
          )}
        </div>
        <div ref={accRef} style={{ position: "relative" }}>
          <button className="mdca-focus" aria-label="Menu da conta" onClick={() => setAcc((o) => !o)} style={{ padding: 0, background: "none", border: "none", borderRadius: radius.pill, display: "flex", cursor: "pointer" }}>
            <Avatar nome={usuario.nome} foto={usuario.foto} size={32} />
          </button>
          {acc && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 240, background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, boxShadow: shadow.s2, zIndex: 50, padding: sp.s2 }}>
              <div style={{ padding: "8px 12px", display: "flex", alignItems: "center", gap: sp.s3 }}>
                <Avatar nome={usuario.nome} foto={usuario.foto} size={36} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...type.corpoCompacto, color: col.n900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.nome}</div>
                  <div style={{ ...type.legenda, color: col.n500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.email}</div>
                </div>
              </div>
              <div style={{ height: 1, background: col.n100, margin: "4px 0" }} />
              <button className="mdca-focus" onClick={() => { setAcc(false); onAbrirPerfil(); }} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}><User size={16} color={col.n500} /> Perfil</button>
              <button className="mdca-focus" onClick={() => { setAcc(false); onAbrirConfig(); }} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.n700 }}><Settings size={16} color={col.n500} /> Configurações</button>
              <div style={{ height: 1, background: col.n100, margin: "4px 0" }} />
              <button className="mdca-focus" onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: sp.s3, width: "100%", padding: "10px 12px", background: "none", border: "none", cursor: "pointer", ...type.corpoCompacto, color: col.danger }}><LogOut size={16} color={col.danger} /> Sair</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/* =================================================================
   APP
==================================================================*/
export default function App() {
  const [contas, setContas] = useState(CONTAS_INICIAIS);
  const [usuario, setUsuario] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [portal, setPortal] = useState(null);
  const [section, setSection] = useState(null);

  const [projetos, setProjetos] = useState(PROJETOS_INICIAIS);
  const [contasFinanceiras, setContasFinanceiras] = useState(CONTAS_FINANCEIRAS_INICIAIS);
  const [lancamentos, setLancamentos] = useState(LANCAMENTOS_INICIAIS);
  const [atendimentos, setAtendimentos] = useState(ATENDIMENTOS_INICIAIS);
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [criancas, setCriancas] = useState(CRIANCAS_INICIAIS);
  const [eventos, setEventos] = useState(EVENTOS_INICIAIS);
  const [fichasPreenchidas, setFichasPreenchidas] = useState([]);

  const [projetoAberto, setProjetoAberto] = useState(null);
  const [fichaProjeto, setFichaProjeto] = useState(null); // projeto da ficha de evolução em edição
  const [, setFichas] = useState([]);
  const [lancamentoAberto, setLancamentoAberto] = useState(null);
  const [modal, setModal] = useState(null); // {tipo, payload}
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [desfazer, setDesfazer] = useState(null);

  const [showConfig, setShowConfig] = useState(false);
  const [configTab, setConfigTab] = useState("perfil");
  const [density, setDensity] = useState("padrao");
  const [tema, setTema] = useState(temaInicial);
  const [calOcultos, setCalOcultos] = useState(filtrosIniciais);
  const [calVisto, setCalVisto] = useState(vistoInicial); // por usuário: assinatura dos itens de hoje já vistos

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    try { localStorage.setItem(TEMA_KEY, tema); } catch { /* sem armazenamento: o tema vale só nesta sessão */ }
  }, [tema]);
  const alternarTema = () => setTema((t) => (t === "dark" ? "light" : "dark"));

  const marcarCalendarioVisto = (assinatura) => {
    if (!usuario || calVisto[usuario.id] === assinatura) return;
    const novo = { ...calVisto, [usuario.id]: assinatura };
    setCalVisto(novo);
    try { localStorage.setItem(VISTO_KEY, JSON.stringify(novo)); } catch { /* idem */ }
  };

  const mudarCalOcultos = (lista) => {
    setCalOcultos(lista);
    try { localStorage.setItem(FILTROS_KEY, JSON.stringify(lista)); } catch { /* idem */ }
  };

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const showToast = (message, undo) => setToast({ message, undo: !!undo });

  const portais = usuario ? usuario.acessos : [];
  const ehAdm = usuario?.acessos.includes("administrativo");
  const podeFinanceiro = usuario?.acessos.includes("financeiro");
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente").length;

  function atualizarConta(id, patch) {
    setContas((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setUsuario((u) => (u && u.id === id ? { ...u, ...patch } : u));
  }

  function trocarSenha(atual, nova) {
    if (usuario.senha !== atual) return false;
    atualizarConta(usuario.id, { senha: nova });
    showToast("Senha atualizada.");
    return true;
  }

  function login(conta) {
    const atual = contas.find((c) => c.id === conta.id) || conta;
    setUsuario(atual);
    const primeiro = atual.acessos[0];
    setPortal(primeiro);
    setSection(NAV[primeiro].items[0].key);
    setProjetoAberto(null);
    setShowConfig(false);
  }

  function logout() {
    setUsuario(null); setPortal(null); setSection(null); setProjetoAberto(null); setFichaProjeto(null); setLancamentoAberto(null);
  }

  function navegar(p, s) { setPortal(p); setSection(s); setProjetoAberto(null); setFichaProjeto(null); setShowConfig(false); }

  function salvarFicha(ficha) {
    setFichas((l) => [ficha, ...l]);
    setFichaProjeto(null);
    showToast("Ficha de evolução salva.");
  }

  /* ---- lançamentos ---- */
  function criarLancamento(novo) {
    setLancamentos((l) => [novo, ...l]);
    setModal(null);
    showToast("Lançamento registrado.");
  }
  function salvarLancamento(up) {
    setLancamentos((l) => l.map((x) => (x.id === up.id ? up : x)));
    setLancamentoAberto(null);
    showToast("Alterações salvas.");
  }

  /* ---- pessoas ---- */
  function salvarPessoa(p) {
    setContas((c) => (c.some((x) => x.id === p.id) ? c.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...c, p]));
    setUsuario((u) => (u && u.id === p.id ? { ...u, ...p } : u));
    setModal(null);
    showToast(`${p.nome} salvo.`);
  }

  /* ---- crianças ---- */
  function salvarCrianca(c) {
    setCriancas((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c]));
    setModal(null);
    showToast(`${c.nome} salva.`);
  }

  /* ---- adicionar ao projeto ---- */
  function adicionarCriancasAoProjeto(projeto, ids) {
    setCriancas((l) => l.map((c) => (ids.includes(c.id) ? { ...c, projetoId: projeto.id } : c)));
    setModal(null);
    showToast(ids.length > 1 ? `${ids.length} crianças adicionadas ao projeto.` : "Criança adicionada ao projeto.");
  }
  function adicionarPessoasAoProjeto(projeto, ids) {
    const vincular = (c) => (ids.includes(c.id) ? { ...c, projetos: [...new Set([...(c.projetos || []), projeto.id])] } : c);
    setContas((cs) => cs.map(vincular));
    setUsuario((u) => (u ? vincular(u) : u));
    setModal(null);
    showToast(ids.length > 1 ? `${ids.length} funcionários adicionados ao projeto.` : "Funcionário adicionado ao projeto.");
  }

  /* ---- remover do projeto (com "Desfazer") ---- */
  function removerCriancaDoProjeto(crianca, projeto) {
    setDesfazer({ tipo: "criancaProjeto", dados: [{ id: crianca.id, projetoId: projeto.id }] });
    setCriancas((l) => l.map((c) => (c.id === crianca.id ? { ...c, projetoId: null } : c)));
    showToast(`${crianca.nome} saiu do projeto.`, true);
  }
  function removerPessoaDoProjeto(pessoa, projeto) {
    setDesfazer({ tipo: "pessoaProjeto", dados: [{ id: pessoa.id, projetoId: projeto.id }] });
    const desvincular = (c) => (c.id === pessoa.id ? { ...c, projetos: (c.projetos || []).filter((x) => x !== projeto.id) } : c);
    setContas((cs) => cs.map(desvincular));
    setUsuario((u) => (u ? desvincular(u) : u));
    showToast(`${pessoa.nome} saiu do projeto.`, true);
  }

  /* ---- foto de perfil ---- */
  async function alterarFoto(arquivo) {
    if (!arquivo.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    if (arquivo.size > 5 * 1024 * 1024) { showToast("A foto deve ter no máximo 5 MB."); return; }
    try {
      const foto = await prepararFotoPerfil(arquivo);
      atualizarConta(usuario.id, { foto });
      showToast("Foto de perfil atualizada.");
    } catch {
      showToast("Não foi possível ler a imagem.");
    }
  }
  function removerFoto() {
    atualizarConta(usuario.id, { foto: undefined });
    showToast("Foto de perfil removida.");
  }

  /* ---- capa dos projetos ---- */
  function alterarCapa(projeto, arquivo) {
    const definir = (imagem) => setProjetos((l) => l.map((x) => (x.id === projeto.id ? { ...x, imagem } : x)));
    if (!arquivo) { definir(undefined); showToast("Imagem de capa removida."); return; }
    if (!arquivo.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    if (arquivo.size > 3 * 1024 * 1024) { showToast("A imagem deve ter no máximo 3 MB."); return; }
    const leitor = new FileReader();
    leitor.onload = () => { definir(leitor.result); showToast("Imagem de capa atualizada."); };
    leitor.onerror = () => showToast("Não foi possível ler a imagem.");
    leitor.readAsDataURL(arquivo);
  }

  function salvarProjeto(p) {
    setProjetos((l) => l.map((x) => (x.id === p.id ? p : x)));
    setProjetoAberto((a) => (a && a.id === p.id ? p : a));
    setModal(null);
    showToast("Configurações do projeto salvas.");
  }

  function salvarFichaPreenchida(f) {
    setFichasPreenchidas((l) => (l.some((x) => x.id === f.id) ? l : [f, ...l])); // fichas salvas não são editáveis
    showToast("Ficha salva e associada.");
  }

  /* ---- solicitações ---- */
  function solicitarAcesso(acesso, justificativa) {
    setSolicitacoes((s) => [
      { id: Date.now(), data: hoje(), nome: usuario.nome, email: usuario.email, acesso, justificativa, status: "Pendente" },
      ...s,
    ]);
    showToast("Solicitação enviada à coordenação administrativa.");
  }
  function aprovarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Aprovado" } : x)));
    setContas((cs) => cs.map((c) => (c.email === s.email && !c.acessos.includes(s.acesso) ? { ...c, acessos: [...c.acessos, s.acesso] } : c)));
    showToast(`Acesso ${PERFIS[s.acesso]?.label || s.acesso} liberado para ${s.nome}.`);
  }
  function recusarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Recusado" } : x)));
    showToast("Solicitação recusada.");
  }

  /* ---- exclusões ---- */
  function confirmarExclusao() {
    const { tipo, alvo } = confirm;
    if (tipo === "lancamento") {
      setDesfazer({ tipo, dados: [alvo] });
      setLancamentos((l) => l.filter((x) => x.id !== alvo.id));
      setLancamentoAberto(null);
      showToast("Lançamento excluído.", true);
    } else if (tipo === "pessoa") {
      if (alvo.id === usuario.id) { setConfirm(null); showToast("Você não pode remover a própria conta."); return; }
      setDesfazer({ tipo, dados: [alvo] });
      setContas((c) => c.filter((x) => x.id !== alvo.id));
      showToast(`${alvo.nome} removido.`, true);
    } else if (tipo === "evento") {
      setDesfazer({ tipo, dados: [alvo] });
      setEventos((l) => l.filter((x) => x.id !== alvo.id));
      showToast("Evento excluído.", true);
    }
    setConfirm(null);
  }
  function undo() {
    if (!desfazer) return;
    if (desfazer.tipo === "lancamento") setLancamentos((l) => [...l, ...desfazer.dados].sort((a, b) => a.id - b.id));
    if (desfazer.tipo === "pessoa") setContas((c) => [...c, ...desfazer.dados]);
    if (desfazer.tipo === "evento") setEventos((l) => [...l, ...desfazer.dados]);
    if (desfazer.tipo === "criancaProjeto") {
      setCriancas((l) => l.map((c) => { const d = desfazer.dados.find((x) => x.id === c.id); return d ? { ...c, projetoId: d.projetoId } : c; }));
    }
    if (desfazer.tipo === "pessoaProjeto") {
      const revincular = (c) => { const d = desfazer.dados.find((x) => x.id === c.id); return d ? { ...c, projetos: [...new Set([...(c.projetos || []), d.projetoId])] } : c; };
      setContas((cs) => cs.map(revincular));
      setUsuario((u) => (u ? revincular(u) : u));
    }
    setDesfazer(null); setToast(null);
  }

  if (!usuario) return (
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", minHeight: "100vh" }}>
      <GlobalStyle />
      <LoginScreen contas={contas} onLogin={login} tema={tema} onAlternarTema={alternarTema} />
    </div>
  );

  // Caminho no topo (ex.: Administrativo > Home > Projeto): cada etapa anterior é um atalho para voltar
  const itemAtual = NAV[portal].items.find((i) => i.key === section);
  const abrirProjetoDaFicha = () => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); };
  const crumbs = showConfig
    ? [{ label: "Configurações" }]
    : [
        { label: NAV[portal].label, onClick: () => navegar(portal, NAV[portal].items[0].key) },
        { label: itemAtual?.label || "", onClick: () => navegar(portal, section) },
        ...(fichaProjeto
          ? [{ label: fichaProjeto.nome, onClick: abrirProjetoDaFicha }, { label: "Nova ficha de evolução" }]
          : projetoAberto ? [{ label: projetoAberto.nome }] : []),
      ];

  const projetosDoUsuario = projetos.filter((p) => (usuario.projetos || []).includes(p.id));
  const projetosCalendario = ehAdm ? projetos : projetosDoUsuario;
  const idsCalendario = projetosCalendario.map((p) => p.id);
  const eventosCalendario = [
    ...eventos,
    ...atendimentos.map((a) => ({ id: `at${a.id}`, data: isoDeDM(a.data), titulo: `Atendimento — ${a.crianca}`, projetoId: a.projetoId, tipo: "atendimento" })),
    ...(podeFinanceiro || ehAdm ? lancamentos.map((l) => ({ id: `lc${l.id}`, data: l.dataISO || isoDeDM(l.data), titulo: l.descricao, projetoId: l.projetoId, tipo: "lancamento" })) : []),
  ].filter((e) => idsCalendario.includes(e.projetoId));

  // Bolinha vermelha no menu "Calendário": há algo marcado para hoje entre os itens que o usuário deixou visíveis
  const hojeIsoApp = isoDe(new Date());
  // Some quando o usuário abre o calendário e volta se aparecer algo novo para hoje.
  const itensHoje = [...eventosCalendario, ...eventosAniversario(criancas, contas, [new Date().getFullYear()])]
    .filter((e) => e.data === hojeIsoApp && !calOcultos.includes(chaveFiltro(e)));
  const assinaturaHoje = itensHoje.length ? `${hojeIsoApp}#${itensHoje.map((e) => e.id).sort().join(",")}` : "";
  const eventoHoje = assinaturaHoje !== "" && calVisto[usuario.id] !== assinaturaHoje;

  return (
    <DensityContext.Provider value={{ density, setDensity }}>
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: col.n900, minHeight: "100vh", background: col.secSoft }}>
      <GlobalStyle />
      <div style={{ display: "flex", height: "100vh" }}>
        <Sidebar collapsed={collapsed} portais={portais} portal={portal} section={section} onNavigate={navegar} pendentes={ehAdm ? pendentes : 0} eventoHoje={eventoHoje} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Topbar
            crumbs={crumbs} collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)}
            usuario={usuario} pendentes={ehAdm ? pendentes : 0} onLogout={logout}
            onVerSolicitacoes={ehAdm ? () => navegar("administrativo", "solicitacoes") : undefined}
            onAbrirPerfil={() => { setConfigTab("perfil"); setShowConfig(true); }}
            onAbrirConfig={() => { setConfigTab("preferencias"); setShowConfig(true); }}
            tema={tema} onAlternarTema={alternarTema}
          />

          <div style={{ flex: 1, overflowY: "auto" }}>
            {showConfig && (
              <ConfiguracoesScreen
                usuario={usuario} aba={configTab} onMudarAba={setConfigTab}
                onSalvarPerfil={(nome) => { atualizarConta(usuario.id, { nome }); showToast("Perfil atualizado."); }}
                density={density} onMudarDensidade={setDensity}
                tema={tema} onMudarTema={setTema}
                onAlterarFoto={alterarFoto} onRemoverFoto={removerFoto}
                notificacoes={usuario.notificacoesEmail ?? true}
                onToggleNotificacoes={() => atualizarConta(usuario.id, { notificacoesEmail: !(usuario.notificacoesEmail ?? true) })}
                onTrocarSenha={trocarSenha}
              />
            )}
            {/* ---------------- FINANCEIRO ---------------- */}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "painel" && (
              <PainelFinanceiro nome={usuario.nome} lancamentos={lancamentos} projetos={projetos} onVerLancamentos={() => navegar("financeiro", "lancamentos")} onAbrirLancamento={setLancamentoAberto} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "lancamentos" && (
              <LancamentosScreen lancamentos={lancamentos} projetos={projetos} contasFinanceiras={contasFinanceiras} onOpen={setLancamentoAberto} onNovo={() => setModal({ tipo: "lancamento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen projetos={projetos} lancamentos={lancamentos} pessoas={contas} onAbrir={setProjetoAberto} onNovo={() => setModal({ tipo: "projeto" })} onToast={showToast} podeCriar={ehAdm} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "prestacao" && (
              <PrestacaoContasScreen
                lancamentos={lancamentos} permitido={ehAdm} onToast={showToast}
                solicitado={solicitacoes.some((s) => s.email === usuario.email && s.acesso === "administrativo" && s.status === "Pendente")}
                onSolicitar={() => solicitarAcesso("administrativo", "Acesso à prestação de contas")}
              />
            )}

            {/* ---------------- ADMINISTRATIVO ---------------- */}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "painel" && (
              <PainelAdm nome={usuario.nome} projetos={projetos} onAbrirProjeto={setProjetoAberto} onNovoProjeto={() => setModal({ tipo: "projeto" })} onAlterarCapa={alterarCapa} />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "pessoas" && (
              <PessoasScreen
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa" })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "funcionarios" && (
              <EquipeScreen
                titulo="Funcionários" perfis={["financeiro", "administrativo"]} mostrarPerfil botao="Cadastrar funcionário"
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "administrativo", acessos: ["administrativo"], projetos: [] } })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "psicologos" && (
              <EquipeScreen
                titulo="Psicólogos" perfis={["psicologo"]} botao="Cadastrar psicólogo"
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "psicologo", acessos: ["psicologia"], projetos: [] } })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "criancas" && (
              <CriancasScreen
                criancas={criancas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "crianca" })}
                onEditar={(c) => setModal({ tipo: "crianca", payload: c })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "solicitacoes" && (
              <SolicitacoesScreen solicitacoes={solicitacoes} onAprovar={aprovarSolicitacao} onRecusar={recusarSolicitacao} onToast={showToast} />
            )}

            {/* ---------------- PSICOLOGIA ---------------- */}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "atendimentos" && (
              <AtendimentosScreen atendimentos={atendimentos} projetos={projetos} onNovo={() => setModal({ tipo: "atendimento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "meusprojetos" && (
              <ProjetosScreen titulo="Meus projetos" projetos={projetosDoUsuario} lancamentos={podeFinanceiro || ehAdm ? lancamentos : []} pessoas={contas} onAbrir={setProjetoAberto} onToast={showToast} podeCriar={false} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "acesso" && (
              <SolicitarAcessoScreen usuario={usuario} solicitacoes={solicitacoes} onSolicitar={solicitarAcesso} />
            )}

            {/* ---------------- CALENDÁRIO E FICHAS ---------------- */}
            {!showConfig && !fichaProjeto && !projetoAberto && section === "calendario" && (
              <>
              <MarcarCalendarioVisto assinatura={assinaturaHoje} onVisto={marcarCalendarioVisto} />
              <CalendarioScreen eventos={eventosCalendario} projetos={projetosCalendario} criancas={criancas} pessoas={contas} ocultos={calOcultos} onMudarOcultos={mudarCalOcultos} onNovo={() => setModal({ tipo: "evento" })} />
              </>
            )}
            {!showConfig && !fichaProjeto && !projetoAberto && section === "fichas" && (
              <FichasScreen fichas={fichasPreenchidas} criancas={criancas} pessoas={contas} onSalvar={salvarFichaPreenchida} onToast={showToast} />
            )}

            {/* ---------------- FICHA DE EVOLUÇÃO ---------------- */}
            {!showConfig && fichaProjeto && (
              <FichaEvolucaoScreen
                projeto={fichaProjeto}
                onVoltarPainel={() => { setFichaProjeto(null); setProjetoAberto(null); }}
                onVoltarProjeto={() => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); }}
                onSalvar={(f) => { salvarFicha(f); setProjetoAberto(fichaProjeto); }}
              />
            )}

            {/* ---------------- DETALHE DE PROJETO ---------------- */}
            {!showConfig && !fichaProjeto && projetoAberto && (
              <ProjetoDetalhe
                projeto={projetoAberto}
                lancamentos={podeFinanceiro || ehAdm ? lancamentos : []}
                contasFinanceiras={contasFinanceiras}
                pessoas={contas} atendimentos={atendimentos}
                criancas={ehAdm || usuario.acessos.includes("psicologia") ? criancas : null} eventos={eventos}
                onAdicionarCrianca={ehAdm ? (p) => setModal({ tipo: "addCriancaProjeto", payload: p }) : undefined}
                onAdicionarFuncionario={ehAdm ? (p) => setModal({ tipo: "addFuncionarioProjeto", payload: p }) : undefined}
                onAdicionarEvento={(p) => setModal({ tipo: "evento", payload: p })}
                onRemoverCrianca={ehAdm ? removerCriancaDoProjeto : undefined}
                onRemoverFuncionario={ehAdm ? removerPessoaDoProjeto : undefined}
                onRemoverEvento={(e) => setConfirm({ tipo: "evento", alvo: e })}
                onVoltar={() => setProjetoAberto(null)}
                onAbrirLancamento={setLancamentoAberto}
                onNovoLancamento={(p) => setModal({ tipo: "lancamento", payload: p })}
                onNovaFicha={portal === "administrativo" ? setFichaProjeto : undefined}
                onConfigurar={ehAdm ? (p) => setModal({ tipo: "configProjeto", payload: p }) : undefined}
                onToast={showToast}
                podeLancar={podeFinanceiro}
              />
            )}
          </div>
        </div>

        {lancamentoAberto && (
          <SidePanelLancamento
            record={lancamentoAberto} projetos={projetos} contasFinanceiras={contasFinanceiras} podeEditar={podeFinanceiro}
            onClose={() => setLancamentoAberto(null)} onSave={salvarLancamento}
            onRequestDelete={(r) => setConfirm({ tipo: "lancamento", alvo: r })}
          />
        )}

        {modal?.tipo === "lancamento" && (
          <NovoLancamentoModal projetos={projetos} contasFinanceiras={contasFinanceiras} projetoInicial={modal.payload} onCancel={() => setModal(null)} onCreate={criarLancamento} />
        )}
        {modal?.tipo === "pessoa" && (
          <NovaPessoaModal projetos={projetos} pessoa={modal.payload} onCancel={() => setModal(null)} onSave={salvarPessoa} />
        )}
        {modal?.tipo === "crianca" && (
          <NovaCriancaModal projetos={projetos} crianca={modal.payload} projetoInicial={modal.projetoInicial} onCancel={() => setModal(null)} onSave={salvarCrianca} />
        )}
        {modal?.tipo === "addCriancaProjeto" && (
          <AdicionarAoProjetoModal
            titulo="Adicionar criança ao projeto"
            mensagem={`Escolha quem entra em "${modal.payload.nome}". Cada criança fica em um projeto por vez, então quem já está em outro será movida para este.`}
            itens={criancas.filter((c) => c.projetoId !== modal.payload.id).map((c) => ({ id: c.id, nome: c.nome, sub: `Hoje em: ${projetos.find((p) => p.id === c.projetoId)?.nome || "nenhum projeto"}` }))}
            vazio="Todas as crianças cadastradas já estão neste projeto."
            rotuloCriar="Cadastrar nova criança neste projeto"
            onCriarNovo={() => setModal({ tipo: "crianca", projetoInicial: modal.payload.id })}
            onCancel={() => setModal(null)} onConfirm={(ids) => adicionarCriancasAoProjeto(modal.payload, ids)}
          />
        )}
        {modal?.tipo === "addFuncionarioProjeto" && (
          <AdicionarAoProjetoModal
            titulo="Adicionar funcionário ao projeto"
            mensagem={`Escolha quem passa a participar de "${modal.payload.nome}".`}
            itens={contas.filter((p) => !(p.projetos || []).includes(modal.payload.id)).map((p) => ({ id: p.id, nome: p.nome, sub: PERFIS[p.perfil]?.label }))}
            vazio="Todos os funcionários cadastrados já estão neste projeto."
            rotuloCriar="Cadastrar novo funcionário neste projeto"
            onCriarNovo={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "administrativo", acessos: ["administrativo"], projetos: [modal.payload.id] } })}
            onCancel={() => setModal(null)} onConfirm={(ids) => adicionarPessoasAoProjeto(modal.payload, ids)}
          />
        )}
        {modal?.tipo === "projeto" && (
          <NovoProjetoModal onCancel={() => setModal(null)} onCreate={(p) => {
            setProjetos((l) => [...l, p]);
            setContasFinanceiras((l) => [...l, ...["Conta corrente", "Poupança", "Caixa"].map((tipo, indice) => ({ id: p.id * 10 + indice + 1, projetoId: p.id, nome: `${tipo} — ${p.nome}` }))]);
            setModal(null); showToast("Projeto criado.");
          }} />
        )}
        {modal?.tipo === "configProjeto" && (
          <ConfigProjetoModal projeto={modal.payload} onCancel={() => setModal(null)} onSave={salvarProjeto} onToast={showToast} />
        )}
        {modal?.tipo === "evento" && (
          <NovoEventoModal projetos={modal.payload ? [modal.payload] : projetosCalendario} onCancel={() => setModal(null)} onCreate={(e) => { setEventos((l) => [...l, e]); setModal(null); showToast("Evento criado."); }} />
        )}
        {modal?.tipo === "atendimento" && (
          <NovoAtendimentoModal
            projetos={projetosDoUsuario.length ? projetosDoUsuario : projetos} usuario={usuario}
            onCancel={() => setModal(null)}
            onCreate={(a) => { setAtendimentos((l) => [a, ...l]); setModal(null); showToast("Atendimento registrado."); }}
          />
        )}

        {confirm && (
          <Modal
            title={confirm.tipo === "lancamento" ? "Excluir este lançamento?" : confirm.tipo === "evento" ? `Excluir o evento "${confirm.alvo.titulo}"?` : `Remover ${confirm.alvo.nome}?`}
            message={confirm.tipo === "evento" ? "O evento sai do calendário. Você poderá desfazer logo em seguida." : "A ação não pode ser desfeita."}
            confirmLabel={confirm.tipo === "lancamento" || confirm.tipo === "evento" ? "Excluir" : "Remover"}
            onCancel={() => setConfirm(null)} onConfirm={confirmarExclusao}
          />
        )}

        <Toast toast={toast} onUndo={undo} />
      </div>
    </div>
    </DensityContext.Provider>
  );
}

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
      :root, :root[data-theme="light"] { ${cssVars(PALETA_CLARA)} color-scheme: light; }
      :root[data-theme="dark"] { ${cssVars(PALETA_ESCURA)} color-scheme: dark; }
      body { background: var(--c-secSoft); transition: background 160ms; }
      .mdca-root * { box-sizing: border-box; }
      .mdca-root button { color: inherit; font-family: inherit; }
      .mdca-focus:focus-visible { outline: 2px solid ${col.g400}; outline-offset: 2px; }
      input:focus, select:focus { outline: none; border-color: ${col.g400} !important; box-shadow: 0 0 0 2px ${col.g100}; }
      .mdca-root input:-webkit-autofill,
      .mdca-root input:-webkit-autofill:hover,
      .mdca-root input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 40px ${col.n0} inset !important;
        -webkit-text-fill-color: ${col.n900} !important;
        caret-color: ${col.n900};
      }
      .mdca-card-hover { transition: box-shadow 140ms cubic-bezier(.4,0,.2,1), border-color 140ms cubic-bezier(.4,0,.2,1); }
      .mdca-card-hover[role="button"]:hover { border-color: ${col.g200} !important; box-shadow: ${shadow.s2}; }
      .mdca-crumb:hover { color: #FFFFFF !important; text-decoration: underline; }
      .mdca-option:hover { background: ${col.n50} !important; }
      .mdca-skeleton { background: linear-gradient(90deg, ${col.n100} 25%, ${col.n50} 37%, ${col.n100} 63%); background-size: 400% 100%; animation: mdca-pulse 1.6s ease-in-out infinite; }
      @keyframes mdca-pulse { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
      .mdca-panel-in { animation: mdca-panel 260ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-panel { from { transform: translateX(24px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      .mdca-modal-in { animation: mdca-modal 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-modal { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      .mdca-toast-in { animation: mdca-toast 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-toast { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .mdca-panel-in, .mdca-modal-in, .mdca-toast-in { animation: none; } }
    `}</style>
  );
}
