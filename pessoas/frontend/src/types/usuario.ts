import type { Papel } from "./sessao";

/** Espelha `pessoas.usuario` + os papéis concedidos (spec 001). */
export interface Usuario {
  id: number;
  nome: string;
  email: string;
  /** RN01: usuário nunca é excluído — perde o acesso ficando inativo. */
  ativo: boolean;
  papeis: Papel[];
  criadoEm: string;
  /** `AAAA-MM-DD`; opcional. */
  nascimento?: string | null;
}

/** Corpo de `POST /usuarios` (só `permissoes.administrar`). */
export interface NovaPessoa {
  nome: string;
  email: string;
  senha: string;
  papeis: Papel[];
  nascimento?: string;
}

/** Corpo de `PATCH /usuarios/{id}`: só vai o que mudou. */
export interface EdicaoDePessoa {
  nome?: string;
  email?: string;
  nascimento?: string | null;
}

/** Tamanho mínimo da senha (backend: `TAMANHO_MINIMO_SENHA`). Só dica de tela. */
export const TAMANHO_MINIMO_SENHA = 12;
