import type { NomeDeIcone } from "@/components/ui";
import type { Papel } from "@/types/sessao";

/**
 * Navegação do app. Substitui o `NAV` do protótipo.
 *
 * Os dois módulos moram aqui desde 2026-11-17: o administrativo e as fichas
 * são deste módulo; o grupo "Financeiro" consome a API do outro time, que
 * continua com backend, banco lógico e deploy próprios. O que se unificou foi
 * o frontend — um endereço só para quem usa —, não os módulos. A fronteira de
 * dados segue em CONTRATO-PROJETO-CICLO.md e nada do financeiro é modelado
 * aqui: as telas só consomem a API publicada por eles.
 *
 * `papeis` esconde o item de quem não o usaria. **Não é autorização**:
 * quem decide é o backend, a cada requisição.
 *
 * `exigeFinanceiro` esconde o grupo de quem o backend do financeiro não
 * reconhece (`/auth/eu` → `permissoes.ver`). Falha fechada: erro, 403 ou
 * resposta ainda não chegada mantêm o grupo oculto.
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
  /** Só aparece para quem o backend do financeiro deixa ver. */
  exigeFinanceiro?: boolean;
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
        // Elo com o financeiro: quem trabalha no projeto pede verba; a API e
        // a decisao sao do financeiro (financeiro/docs/PEDIDOS_DE_VERBA.md).
        rota: "/verba",
        label: "Pedidos de verba",
        icone: "hand-heart",
        papeis: ["admin", "coordenacao", "educador", "psicologo"],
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
    label: "Financeiro",
    exigeFinanceiro: true,
    itens: [
      { rota: "/financeiro", label: "Painel financeiro", icone: "chart-line" },
      { rota: "/financeiro/lancamentos", label: "Lançamentos", icone: "receipt" },
      { rota: "/financeiro/prestacao-contas", label: "Prestação de contas", icone: "file-text" },
      {
        rota: "/financeiro/aprovacoes",
        label: "Aprovações de verba",
        icone: "check-circle",
        papeis: ["admin", "tesouraria", "diretoria"],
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
  "/financeiro": "Painel financeiro",
  "/financeiro/lancamentos": "Lançamentos",
  "/financeiro/prestacao-contas": "Prestação de contas",
  "/financeiro/aprovacoes": "Aprovações de verba",
  "/verba": "Pedidos de verba",
};

/** Rotas com parâmetro: a trilha mostra o pai e "Detalhe". */
export const PAI_DA_ROTA_COM_PARAMETRO: { padrao: RegExp; pai: string }[] = [
  { padrao: /^\/projetos\/[^/]+$/, pai: "/projetos" },
  { padrao: /^\/criancas\/[^/]+$/, pai: "/criancas" },
  { padrao: /^\/pessoas\/[^/]+$/, pai: "/pessoas" },
];
