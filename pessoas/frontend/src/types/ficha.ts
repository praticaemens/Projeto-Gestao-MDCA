/** Espelha `FichaSaida` / `FichaCriacao` (spec 016). Ficha preenchida é imutável: não há edição nem exclusão. */
export interface Ficha {
  id: number;
  /** Chave do modelo: evolucao, educando, ingresso, autonomo, trabalho, admissao, voluntario. */
  modelo: string;
  /** Só o modelo cujo alvo é projeto (evolucao) preenche. */
  projetoId: number | null;
  /** Ids dos donos: crianças (educando) ou pessoas (modelos de funcionário). Vazio para alvo projeto. */
  alvos: number[];
  /** Respostas do formulário. Dado pessoal: nunca em lista, nunca em log. */
  valores: Record<string, unknown>;
  criadoPor: number;
  criadoEm: string;
}

export interface NovaFicha {
  modelo: string;
  projetoId?: number;
  alvos: number[];
  valores: Record<string, unknown>;
}
