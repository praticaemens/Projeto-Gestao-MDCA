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
  // Anamnese e conteudo psicossocial (RN08): so a psicologia escreve e le.
  // Esconder aqui nao e controle — o backend recusa a escrita e nao devolve
  // a ficha na leitura —, mas nao se oferece porta que vai dar 403.
  anamnese: (p) => p.atender,
};

export const SEM_PORTAL = "Sua conta ainda não tem acesso a nenhum portal. Fale com quem administra o sistema.";

/** Só os portais e itens que a conta usa, na ordem do menu. */
export function menuDaConta(permissoes, portais, permissoesFinanceiras) {
  const nav = {};
  for (const portal of portais) {
    const itens = NAV[portal].items.filter(({ key }) => {
      if (key === "cadastros-padroes" || key === "acessos-financeiros") return permissoesFinanceiras?.administrar === true;
      return ITEM_PERMITIDO[key]?.(permissoes) ?? true;
    });
    nav[portal] = { ...NAV[portal], items: itens };
  }
  return nav;
}
