/* O menu de cada conta sai das permissões que a API de pessoas manda
   (`usuario.permissoes`, calculadas em pessoas/backend/app/auth/permissoes.py).
   Esconder item aqui não é controle de acesso: o backend confere de novo. */
import { NAV } from "../components/navigation.jsx";

const ITEM_PERMITIDO = {
  pessoas: (p) => p.verEquipe,
  funcionarios: (p) => p.verEquipe,
  psicologos: (p) => p.verEquipe,
  criancas: (p) => p.verCriancas,
  solicitacoes: (p) => p.administrar,
  fichas: (p) => p.preencherFichas,
  atendimentos: (p) => p.atender,
};

export const SEM_PORTAL = "Sua conta ainda não tem acesso a nenhum portal. Fale com quem administra o sistema.";

/** Só os portais e itens que a conta usa, na ordem do menu. */
export function menuDaConta(permissoes, portais) {
  const nav = {};
  for (const portal of portais) {
    const itens = NAV[portal].items.filter((i) => (ITEM_PERMITIDO[i.key] ? ITEM_PERMITIDO[i.key](permissoes) : true));
    nav[portal] = { ...NAV[portal], items: itens };
  }
  return nav;
}
