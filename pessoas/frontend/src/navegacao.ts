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
        rota: "/pessoas",
        label: "Pessoas e acessos",
        icone: "users",
        papeis: ["admin", "coordenacao"],
      },
      {
        rota: "/auditoria",
        label: "Auditoria",
        icone: "shield-check",
        papeis: ["admin", "coordenacao"],
      },
    ],
  },
];

/** Título da aba/trilha por rota. Uma rota nova entra aqui junto. */
export const TITULO_DA_ROTA: Record<string, string> = {
  "/": "Painel",
  "/projetos": "Projetos",
  "/pessoas": "Pessoas e acessos",
  "/auditoria": "Auditoria",
  "/configuracoes": "Configurações",
};

/**
 * Trilha da rota atual. Rota com parâmetro (`/projetos/12`) não está no
 * mapa: herda o título da seção (`/projetos`) e ganha "Detalhe" no fim.
 */
export function trilhaDaRota(caminho: string): string[] {
  const exato = TITULO_DA_ROTA[caminho];
  if (exato) return [exato];
  const secao = TITULO_DA_ROTA[`/${caminho.split("/")[1] ?? ""}`];
  return secao ? [secao, "Detalhe"] : [];
}
