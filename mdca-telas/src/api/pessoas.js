/* Backend do módulo pessoas: login, pessoas, projetos e equipe, crianças,
   calendário, pedidos de acesso, fichas e atendimentos.

   Os adaptadores (`*DaApi`) devolvem cada registro no formato que as telas já
   usavam, para elas não precisarem saber de onde o dado veio. Quem pode o quê é
   decidido no backend; `usuario.permissoes` só diz à tela o que mostrar. */
import { API_PESSOAS } from "./config.js";
import { definirToken, requisitar } from "./cliente.js";

const TAMANHO = 200;

/* ------------------------------------------------------------------ formatos */
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const ddmmaaaa = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/* Rotulo e codigo sao coisas diferentes, de proposito.
   A CHAVE (`tesouraria`) e o `papel.codigo` do banco, referenciado por
   `usuario_papel` e semeado em tres migrations dos dois modulos — renomear
   isso exige migration de dados coordenada entre as equipes.
   O VALOR e so o que a pessoa le. O time pediu "Financeiro" na tela em
   2026-12-01, e isso custa esta linha. */
export const ROTULO_PAPEL = {
  admin: "Administração",
  coordenacao: "Coordenação",
  educador: "Educador",
  psicologo: "Psicólogo",
  tesouraria: "Financeiro",
  diretoria: "Diretoria",
};
export const PAPEIS = Object.keys(ROTULO_PAPEL);

/** A etiqueta de área (PerfilTag) de quem tem estes papéis. */
export function perfilDe(papeis = []) {
  if (papeis.includes("admin") || papeis.includes("coordenacao") || papeis.includes("educador")) return "administrativo";
  if (papeis.includes("psicologo")) return "psicologo";
  if (papeis.includes("tesouraria") || papeis.includes("diretoria")) return "financeiro";
  return "administrativo";
}

/** O papel que o formulário mostra: o de mais alcance que a pessoa tem. */
export const papelPrincipal = (papeis = []) => PAPEIS.find((p) => papeis.includes(p)) || "";

export const pessoaDaApi = (u, projetos = []) => ({
  id: u.id,
  nome: u.nome,
  email: u.email,
  nascimento: u.nascimento || "",
  ativo: u.ativo ?? true,
  papeis: u.papeis || [],
  papel: papelPrincipal(u.papeis),
  perfil: perfilDe(u.papeis),
  projetos,
});

export const projetoDaApi = (p) => ({
  ...p,
  coordenador: p.coordenador || "A definir",
  coordenadorId: p.coordenadorId ?? null,
  inicio: ddmm(p.criadoEm?.slice(0, 10)),
  status: p.ativo ? "Em andamento" : "Encerrado",
});

export const criancaDaApi = (c) => ({
  id: c.id, nome: c.nome, nascimento: c.nascimento, responsavel: c.responsavel, projetoId: c.projetoId ?? null, familiaId: c.familiaId ?? null, ativo: c.ativo,
});

export const eventoDaApi = (e) => ({ id: e.id, data: e.data, titulo: e.titulo, projetoId: e.projetoId, tipo: "evento" });

export const solicitacaoDaApi = (s) => ({
  id: s.id, data: ddmmaaaa(s.criadoEm?.slice(0, 10)), usuarioId: s.usuarioId, nome: s.nome, email: s.email,
  acesso: s.acesso, justificativa: s.justificativa || "", status: s.status,
});

export const fichaDaApi = (f) => ({
  id: f.id, modelo: f.modelo, valores: f.valores, alvos: f.alvos, projetoId: f.projetoId ?? null,
  criadoPor: f.criadoPor, data: ddmmaaaa(f.criadoEm?.slice(0, 10)),
});

export const atendimentoDaApi = (a) => ({
  id: a.id, data: ddmm(a.data), dataISO: a.data, crianca: a.crianca, psicologo: a.psicologo,
  psicologoId: a.psicologoId, projetoId: a.projetoId, tipo: a.tipo, status: a.status,
});

/* ------------------------------------------------------------------ sessão */
/** Login. Devolve o usuário com `permissoes` (portais, gerir, atender…). */
export async function entrar(email, senha) {
  const { token, usuario } = await requisitar(`${API_PESSOAS}/auth/login`, {
    metodo: "POST",
    corpo: { email: email.trim(), senha },
    semAutenticacao: true,
  });
  definirToken(token);
  return usuario;
}

export function sair() { definirToken(null); }

/* Quem reabre a página tem o token, mas nao os dados da conta — eles nunca sao
   guardados no navegador. Esta rota os devolve do servidor, ja com as
   permissoes do momento: papel trocado ou acesso revogado valem na hora, sem
   depender do que estava no token. 401 aqui significa token velho ou invalido,
   e o App cai na tela de login sem alarde. */
export const eu = () => requisitar(`${API_PESSOAS}/auth/eu`);

export { temTokenGuardado, retomarTokenGuardado } from "./cliente.js";

export const trocarSenha = (senhaAtual, senhaNova) =>
  requisitar(`${API_PESSOAS}/auth/senha`, { metodo: "POST", corpo: { senhaAtual, senhaNova } });

async function todasAsPaginas(caminho) {
  const itens = [];
  const separador = caminho.includes("?") ? "&" : "?";
  for (let pagina = 1; ; pagina += 1) {
    const r = await requisitar(`${API_PESSOAS}${caminho}${separador}tamanho=${TAMANHO}&pagina=${pagina}`);
    itens.push(...r.itens);
    if (itens.length >= r.total || r.itens.length === 0) return itens;
  }
}

/** Projetos de cada pessoa, a partir da equipe dos projetos. */
function projetosPorPessoa(membros) {
  const mapa = new Map();
  for (const m of membros) {
    if (!mapa.has(m.usuarioId)) mapa.set(m.usuarioId, []);
    mapa.get(m.usuarioId).push(m.projetoId);
  }
  return mapa;
}

/** Monta a lista de pessoas: completa (`/usuarios`) para quem vê a equipe,
    só a dos próprios projetos para os demais. */
function pessoasDe(usuarios, membros, eu) {
  const projetos = projetosPorPessoa(membros);
  if (usuarios) return usuarios.map((u) => pessoaDaApi(u, projetos.get(u.id) || []));
  const vistos = new Map();
  for (const m of membros) {
    if (!vistos.has(m.usuarioId)) vistos.set(m.usuarioId, pessoaDaApi({ id: m.usuarioId, nome: m.nome, email: m.email, papeis: m.papeis, nascimento: m.nascimento }, projetos.get(m.usuarioId)));
  }
  if (!vistos.has(eu.id)) vistos.set(eu.id, pessoaDaApi(eu, projetos.get(eu.id) || []));
  return [...vistos.values()];
}

/** Tudo o que os portais de pessoas mostram, conforme as permissões. */
export async function carregar(eu) {
  const p = eu.permissoes;
  const nada = Promise.resolve(null);
  const [projetos, membros, eixos, usuarios, criancas, eventos, solicitacoes, fichas, atendimentos] = await Promise.all([
    todasAsPaginas("/projetos"),
    requisitar(`${API_PESSOAS}/projetos/membros`),
    requisitar(`${API_PESSOAS}/eixos-de-atuacao`).then((r) => r.itens),
    p.verEquipe ? todasAsPaginas("/usuarios?ativo=true") : nada,
    p.verCriancas ? requisitar(`${API_PESSOAS}/criancas`) : nada,
    p.verCriancas ? requisitar(`${API_PESSOAS}/eventos`) : nada,
    requisitar(`${API_PESSOAS}/solicitacoes`),
    p.preencherFichas ? requisitar(`${API_PESSOAS}/fichas`) : nada,
    p.atender || p.gerir ? requisitar(`${API_PESSOAS}/atendimentos`) : nada,
  ]);
  const pessoas = pessoasDe(usuarios, membros, eu);
  return {
    usuario: { ...pessoaDaApi(eu, projetosPorPessoa(membros).get(eu.id) || []), permissoes: p },
    pessoas,
    projetos: projetos.map(projetoDaApi),
    eixos,
    criancas: (criancas || []).map(criancaDaApi),
    eventos: (eventos || []).map(eventoDaApi),
    solicitacoes: solicitacoes.map(solicitacaoDaApi),
    fichas: (fichas || []).map(fichaDaApi),
    atendimentos: (atendimentos || []).map(atendimentoDaApi),
  };
}

/* ------------------------------------------------------------------ pessoas */
/** Cria a pessoa com a senha inicial, o papel e os projetos escolhidos. */
export async function criarPessoa(f) {
  const criado = await requisitar(`${API_PESSOAS}/usuarios`, {
    metodo: "POST",
    corpo: { nome: f.nome, email: f.email, senha: f.senha, papeis: f.papel ? [f.papel] : [], nascimento: f.nascimento || null },
  });
  for (const projetoId of f.projetos || []) await adicionarMembro(projetoId, criado.id);
  return pessoaDaApi(criado, f.projetos || []);
}

/** Edita dados, papel e projetos — só o que mudou, uma chamada por mudança. */
export async function editarPessoa(f, original) {
  let atual = null;
  const dados = {};
  if (f.nome !== original.nome) dados.nome = f.nome;
  if (f.email !== original.email) dados.email = f.email;
  if ((f.nascimento || "") !== (original.nascimento || "")) dados.nascimento = f.nascimento || null;
  if (Object.keys(dados).length) {
    atual = await requisitar(`${API_PESSOAS}/usuarios/${f.id}`, { metodo: "PATCH", corpo: dados });
  }
  if (f.papel && f.papel !== original.papel) {
    atual = await requisitar(`${API_PESSOAS}/usuarios/${f.id}/papeis`, { metodo: "POST", corpo: { codigo: f.papel } });
    if (original.papel) {
      atual = await requisitar(`${API_PESSOAS}/usuarios/${f.id}/papeis/${original.papel}`, { metodo: "DELETE" });
    }
  }
  const antes = original.projetos || [];
  const depois = f.projetos || [];
  for (const p of depois.filter((x) => !antes.includes(x))) await adicionarMembro(p, f.id);
  for (const p of antes.filter((x) => !depois.includes(x))) await removerMembro(p, f.id);
  const base = atual ? pessoaDaApi(atual) : { ...original, nome: f.nome, email: f.email, nascimento: f.nascimento };
  return { ...base, projetos: depois };
}

/** "Remover" pessoa é revogar o acesso (nunca se exclui). */
export const definirAtivo = (id, ativo) =>
  requisitar(`${API_PESSOAS}/usuarios/${id}`, { metodo: "PATCH", corpo: { ativo } });

export const adicionarMembro = (projetoId, usuarioId, papel = "membro") =>
  requisitar(`${API_PESSOAS}/projetos/${projetoId}/membros`, { metodo: "POST", corpo: { usuarioId, papel } });
export const removerMembro = (projetoId, usuarioId) =>
  requisitar(`${API_PESSOAS}/projetos/${projetoId}/membros/${usuarioId}`, { metodo: "DELETE" });

/* ------------------------------------------------------------------ projetos */
export async function criarProjeto(p) {
  const criado = await requisitar(`${API_PESSOAS}/projetos`, {
    metodo: "POST",
    corpo: { nome: p.nome, eixoAtuacaoId: Number(p.eixoAtuacaoId), coordenadorId: p.coordenadorId ? Number(p.coordenadorId) : null },
  });
  return projetoDaApi(criado);
}

export async function salvarProjeto(p, original) {
  const corpo = {};
  if (p.nome !== original.nome) corpo.nome = p.nome;
  if ((p.status === "Em andamento") !== original.ativo) corpo.ativo = p.status === "Em andamento";
  const coord = p.coordenadorId ? Number(p.coordenadorId) : null;
  if (coord !== (original.coordenadorId ?? null)) corpo.coordenadorId = coord;
  if (!Object.keys(corpo).length) return original;
  return projetoDaApi(await requisitar(`${API_PESSOAS}/projetos/${p.id}`, { metodo: "PATCH", corpo }));
}

/* ------------------------------------------------------------------ crianças */
/* Criança participa de VÁRIOS projetos (matrículas por ciclo). A ficha não
   escolhe projeto: ao editar, `projetoId` nem vai no corpo — mandar `null`
   tiraria a criança do projeto em que ela já está. Só o cadastro feito de
   dentro de um projeto (`c.projetoId`) já nasce vinculado. */
export async function salvarCrianca(c) {
  const corpo = { nome: c.nome, nascimento: c.nascimento, responsavel: c.responsavel };
  if (!c.id && c.projetoId != null) corpo.projetoId = c.projetoId;
  const r = c.id
    ? await requisitar(`${API_PESSOAS}/criancas/${c.id}`, { metodo: "PATCH", corpo })
    : await requisitar(`${API_PESSOAS}/criancas`, { metodo: "POST", corpo });
  return criancaDaApi(r);
}

/** Contato e participação da criança: telefone do responsável ativo e os
    projetos em que ela tem matrícula ativa. A família só vem para quem pode
    ver (administração, coordenação e psicologia); para os demais o telefone
    chega vazio e `contatoVisivel` é falso. */
export async function detalheDaCrianca(id) {
  const d = await requisitar(`${API_PESSOAS}/criancas/${id}`);
  const responsavel = (d.responsaveis || [])[0] || null;
  return {
    familiaId: d.familiaId ?? null,
    responsavelId: responsavel?.id ?? null,
    telefone: responsavel?.telefone || "",
    contatoVisivel: d.familia != null,
    projetosIds: [...new Set((d.matriculas || []).filter((m) => m.status === "ativa").map((m) => m.projetoId))],
  };
}

/** Grava o telefone no responsável da família (vale para todos os irmãos).
    Sem família ou sem responsável ainda, cria o que falta, na ordem. */
export async function salvarTelefoneDoResponsavel(crianca, contato, telefone) {
  const fone = telefone.trim();
  if (contato.responsavelId) {
    return requisitar(`${API_PESSOAS}/responsaveis/${contato.responsavelId}`, { metodo: "PATCH", corpo: { telefone: fone } });
  }
  let familiaId = contato.familiaId;
  if (!familiaId) {
    const familia = await requisitar(`${API_PESSOAS}/familias`, { metodo: "POST", corpo: { nomeReferencia: `Família de ${crianca.nome}` } });
    familiaId = familia.id;
    await requisitar(`${API_PESSOAS}/criancas/${crianca.id}`, { metodo: "PATCH", corpo: { familiaId } });
  }
  return requisitar(`${API_PESSOAS}/familias/${familiaId}/responsaveis`, {
    metodo: "POST", corpo: { nome: crianca.responsavel, parentesco: "Responsável", telefone: fone },
  });
}

export const moverCrianca = async (id, projetoId) =>
  criancaDaApi(await requisitar(`${API_PESSOAS}/criancas/${id}`, { metodo: "PATCH", corpo: { projetoId } }));

/* ------------------------------------------------------------------ calendário */
export const criarEvento = async (e) =>
  eventoDaApi(await requisitar(`${API_PESSOAS}/eventos`, { metodo: "POST", corpo: { data: e.data, titulo: e.titulo, projetoId: Number(e.projetoId) } }));
export const cancelarEvento = (id) => requisitar(`${API_PESSOAS}/eventos/${id}/cancelar`, { metodo: "POST" });
export const reativarEvento = async (id) =>
  eventoDaApi(await requisitar(`${API_PESSOAS}/eventos/${id}/reativar`, { metodo: "POST" }));

/* ------------------------------------------------------------------ pedidos de acesso */
export const solicitarAcesso = async (acesso, justificativa) =>
  solicitacaoDaApi(await requisitar(`${API_PESSOAS}/solicitacoes`, { metodo: "POST", corpo: { acesso, justificativa: justificativa || null } }));
export const aprovarSolicitacao = async (id) =>
  solicitacaoDaApi(await requisitar(`${API_PESSOAS}/solicitacoes/${id}/aprovar`, { metodo: "POST" }));
export const recusarSolicitacao = async (id) =>
  solicitacaoDaApi(await requisitar(`${API_PESSOAS}/solicitacoes/${id}/recusar`, { metodo: "POST" }));

/* ------------------------------------------------------------------ fichas e atendimentos */
export const salvarFicha = async (f) =>
  fichaDaApi(await requisitar(`${API_PESSOAS}/fichas`, {
    metodo: "POST",
    corpo: { modelo: f.modelo, projetoId: f.projetoId ?? null, alvos: f.alvos || [], valores: f.valores },
  }));

export const criarAtendimento = async (a) =>
  atendimentoDaApi(await requisitar(`${API_PESSOAS}/atendimentos`, {
    metodo: "POST",
    corpo: { crianca: a.crianca, projetoId: Number(a.projetoId), tipo: a.tipo, status: a.status },
  }));
