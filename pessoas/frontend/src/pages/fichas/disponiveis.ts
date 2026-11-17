import type { Permissoes } from "@/types/sessao";
import { MODELOS, type ModeloDeFicha } from "./modelos";

/**
 * Quais modelos a pessoa recebe a opção de preencher. Só decide o que
 * oferecer: o backend confere de novo (RN08 inclusive).
 */
export function modelosDisponiveis(permissoes: Permissoes | undefined): ModeloDeFicha[] {
  if (!permissoes?.preencherFichas) return [];
  return MODELOS.filter((m) => {
    if (m.alvo === "projeto") return permissoes.atender; // conteúdo psicossocial: é a psicologia quem escreve
    if (m.alvo === "pessoa") return permissoes.verEquipe; // sem lista de pessoas não há dono para escolher
    return true;
  });
}
