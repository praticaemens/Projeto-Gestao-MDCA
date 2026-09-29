/**
 * Dados iniciais do protótipo. Sem backend — tudo em memória.
 * Recarregar a página zera para este estado.
 */

export const PERFIS = {
  financeiro:     { label: "Financeiro",     tone: "financeiro" },
  administrativo: { label: "Administrativo", tone: "administrativo" },
  psicologo:      { label: "Psicólogo",      tone: "psicologia" },
};

export const CONTAS_INICIAIS = [
  {
    id: 1,
    nome: "Camila Moraes",
    email: "financeiro@mdca.org.br",
    senha: "mdca",
    acessos: ["financeiro"],
    perfil: "financeiro",
    projetos: [1, 2],
  },
  {
    id: 2,
    nome: "Rui Albuquerque",
    email: "adm@mdca.org.br",
    senha: "mdca",
    acessos: ["administrativo"],
    perfil: "administrativo",
    superior: true,
    projetos: [1, 2, 3],
  },
  {
    id: 3,
    nome: "Marina Prado",
    email: "psicologia@mdca.org.br",
    senha: "mdca",
    acessos: ["psicologia"],
    perfil: "psicologo",
    projetos: [1, 3],
  },
  {
    id: 4,
    nome: "Tiago Nunes",
    email: "tiago@mdca.org.br",
    senha: "mdca",
    acessos: ["psicologia"],
    perfil: "psicologo",
    projetos: [2],
  },
];

export const PROJETOS_INICIAIS = [
  { id: 1, nome: "Reforço escolar — Mathias Velho",  coordenador: "Camila Moraes",    status: "Em andamento", inicio: "02/02" },
  { id: 2, nome: "Oficina de música — Guajuviras",   coordenador: "Rui Albuquerque",  status: "Em andamento", inicio: "15/03" },
  { id: 3, nome: "Acolhimento psicossocial",         coordenador: "Marina Prado",     status: "Em andamento", inicio: "08/04" },
];

export const LANCAMENTOS_INICIAIS = [
  { id: 1, data: "03/07", descricao: "Kit escolar — 120 unidades",              rubrica: "Material didático", status: "Pago",           valor: -4320,   projetoId: 1 },
  { id: 2, data: "08/07", descricao: "Doação recorrente — Instituto Aurora",    rubrica: "Doação PJ",         status: "Recebido",       valor: 12000,   projetoId: 1 },
  { id: 3, data: "15/07", descricao: "Transporte — visita de campo",            rubrica: "Logística",         status: "Aguardando NF",  valor: -860,    projetoId: 3 },
  { id: 4, data: "22/07", descricao: "Reembolso — oficina de música",           rubrica: "Atividades",        status: "Vencido",        valor: -1175.4, projetoId: 2 },
  { id: 5, data: "25/07", descricao: "Doação — campanha de inverno",            rubrica: "Doação PF",         status: "Recebido",       valor: 3200,    projetoId: 2 },
  { id: 6, data: "27/07", descricao: "Manutenção — sede administrativa",        rubrica: "Manutenção",        status: "Pago",           valor: -980,    projetoId: 2 },
  { id: 7, data: "29/07", descricao: "Kit de higiene — 80 unidades",            rubrica: "Material didático", status: "Aguardando NF",  valor: -1540,   projetoId: 3 },
  { id: 8, data: "31/07", descricao: "Consultoria contábil",                    rubrica: "Serviços",          status: "Pago",           valor: -2100,   projetoId: 1 },
];

export const ATENDIMENTOS_INICIAIS = [
  { id: 1, data: "10/07", crianca: "Ana L. S.",    psicologo: "Marina Prado", projetoId: 3, tipo: "Individual", status: "Concluído" },
  { id: 2, data: "17/07", crianca: "Bruno M. R.",  psicologo: "Marina Prado", projetoId: 1, tipo: "Familiar",   status: "Concluído" },
  { id: 3, data: "05/08", crianca: "Carla T. P.",  psicologo: "Tiago Nunes",  projetoId: 2, tipo: "Individual", status: "Agendado"  },
];

export const STATUS_LANCAMENTO = ["Pago", "Recebido", "Aguardando NF", "Vencido"];

export const RUBRICAS = [
  "Material didático",
  "Doação PJ",
  "Doação PF",
  "Logística",
  "Atividades",
  "Manutenção",
  "Serviços",
];

/**
 * Metadados de status — cor tonal + variante de texto de mesma
 * matiz. Regra 7.4: tag com texto, cor reforça, nunca sozinha.
 */
export const STATUS_META = {
  "Pago":            "success",
  "Recebido":        "info",
  "Aguardando NF":   "warning",
  "Vencido":         "danger",
  "Em andamento":    "accent",
  "Encerrado":       "neutral",
  "Concluído":       "success",
  "Agendado":        "info",
  "Pendente":        "warning",
  "Aprovado":        "success",
  "Recusado":        "danger",
};

/**
 * Navegação por portal. Cada entrada aponta pra uma seção que a
 * shell resolve. Regra 8: barra lateral agrupada por portal.
 */
export const NAV = {
  financeiro: {
    label: "Financeiro",
    icon: "receipt",
    items: [
      { key: "painel",       label: "Painel",              icon: "house" },
      { key: "lancamentos",  label: "Lançamentos",         icon: "receipt" },
      { key: "projetos",     label: "Projetos",            icon: "folder" },
      { key: "prestacao",    label: "Prestação de contas", icon: "file-text" },
    ],
  },
  administrativo: {
    label: "Administrativo",
    icon: "shield-check",
    items: [
      { key: "painel",       label: "Painel",                 icon: "house" },
      { key: "pessoas",      label: "Pessoas e acessos",      icon: "users" },
      { key: "solicitacoes", label: "Solicitações de acesso", icon: "key" },
      { key: "projetos",     label: "Projetos",               icon: "folder" },
    ],
  },
  psicologia: {
    label: "Psicologia",
    icon: "hand-heart",
    items: [
      { key: "atendimentos", label: "Atendimentos",     icon: "clipboard-text" },
      { key: "meusprojetos", label: "Meus projetos",    icon: "folder" },
      { key: "acesso",       label: "Solicitar acesso", icon: "key" },
    ],
  },
};
