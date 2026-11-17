/** Espelha `CriancaSaida` (spec 016). RN01/RN13: criança nunca é excluída, é desativada com motivo. */
export interface Crianca {
  id: number;
  nome: string;
  /** Data sem hora, AAAA-MM-DD. */
  nascimento: string;
  responsavel: string;
  /** Hoje uma criança fica em um projeto por vez (decisão provisória da spec 016). */
  projetoId: number | null;
  ativo: boolean;
}

export interface NovaCrianca {
  nome: string;
  nascimento: string;
  responsavel: string;
  projetoId?: number | null;
}

/** Só muda o que vier. `projetoId: null` tira do projeto. Desativar exige `motivo`. */
export interface EdicaoDeCrianca {
  nome?: string;
  nascimento?: string;
  responsavel?: string;
  projetoId?: number | null;
  ativo?: boolean;
  motivo?: string;
}
