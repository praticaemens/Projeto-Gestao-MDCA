import type { NomeDeIcone } from "@/components/ui";
import type { Papel } from "@/types/sessao";

/**
 * Navegação do módulo pessoas. Substitui o `NAV` do protótipo, que tinha
 * os três portais (financeiro, administrativo, psicologia) num app só.
 *
 * Aqui só existe o que é deste módulo: o portal financeiro é outro app, de
 * outro time, com deploy próprio — ver CONTRATO-PROJETO-CICLO.md.
 *
 * `papeis` esconde o item de quem não o usaria. **Não é autorização**:
 * quem decide é o backend, a cada requisição.
 */
export interface ItemDeNavegacao {
  rota: string;
  label: string;
  icone: NomeDeIcone;
  papeis?: Papel[];
}

export interface GrupoDeNavegacao {
  label: string;
  itens: ItemDeNavegacao[];
}

export const NAVEGACAO: GrupoDeNavegacao[] = [
  {
    label: "Geral",
    itens: [{ rota: "/", label: "Painel", icone: "house" }],
  },
  {
    label: "Administrativo",
    itens: [
      { rota: "/projetos", label: "Projetos", icone: "folder" },
      {
        rota: "/criancas",
        label: "Crianças",
        icone: "smiley",
        papeis: ["admin", "coordenacao", "educador", "psicologo"],
      },
      {
        rota: "/calendario",
        label: "Calendário",
        icone: "calendar",
        papeis: ["admin", "coordenacao", "educador", "psicologo"],
      },
      {
        rota: "/pessoas",
        label: "Pessoas e acessos",
        icone: "users",
        papeis: ["admin", "coordenacao"],
      },
      {
        rota: "/solicitacoes",
        label: "Pedidos de acesso",
        icone: "tray",
        papeis: ["admin"],
      },
    ],
  },
  {
    label: "Fichas e atendimento",
    itens: [
      {
        rota: "/fichas",
        label: "Fichas",
        icone: "clipboard-text",
        papeis: ["admin", "coordenacao", "educador", "psicologo"],
      },
      {
        rota: "/atendimentos",
        label: "Atendimentos",
        icone: "heartbeat",
        papeis: ["admin", "coordenacao", "psicologo"],
      },
    ],
  },
];

/** Título da aba/trilha por rota. Uma rota nova entra aqui junto. */
export const TITULO_DA_ROTA: Record<string, string> = {
  "/": "Painel",
  "/projetos": "Projetos",
  "/pessoas": "Pessoas e acessos",
  "/configuracoes": "Configurações",
  "/criancas": "Crianças",
  "/calendario": "Calendário",
  "/solicitacoes": "Pedidos de acesso",
  "/fichas": "Fichas",
  "/atendimentos": "Atendimentos",
};

/** Rotas com parâmetro: a trilha mostra o pai e "Detalhe". */
export const PAI_DA_ROTA_COM_PARAMETRO: { padrao: RegExp; pai: string }[] = [
  { padrao: /^\/projetos\/[^/]+$/, pai: "/projetos" },
  { padrao: /^\/criancas\/[^/]+$/, pai: "/criancas" },
  { padrao: /^\/pessoas\/[^/]+$/, pai: "/pessoas" },
];
