import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Ciclo, EixoAtuacao, Projeto } from "@/types/projeto";

/**
 * Recurso `projetos` (spec 002). As rotas seguem o contrato do
 * PADROES_TECNICOS §2 — plural, em português, sob /api/v1.
 *
 * Se a API falhar, a tela mostra o estado de erro, e é assim que deve ser:
 * nenhuma tela deste projeto inventa dado para parecer pronta.
 */

export const chaveProjetos = (parametros: ParametrosDePagina) => ["projetos", parametros] as const;

export function useProjetos(parametros: ParametrosDePagina = {}) {
  return useQuery({
    queryKey: chaveProjetos(parametros),
    queryFn: () => requisitar<Pagina<Projeto>>(`/projetos${query({ ...parametros })}`),
  });
}

export function useProjeto(id: number) {
  return useQuery({
    queryKey: ["projetos", "detalhe", id],
    queryFn: () => requisitar<Projeto>(`/projetos/${id}`),
  });
}

export function useCiclos(projetoId?: number) {
  return useQuery({
    queryKey: ["ciclos", projetoId],
    queryFn: () => requisitar<Pagina<Ciclo>>(`/ciclos${query({ projeto_id: projetoId })}`),
    enabled: projetoId !== undefined,
  });
}

export function useEixos() {
  return useQuery({
    queryKey: ["eixos"],
    queryFn: () => requisitar<Pagina<EixoAtuacao>>("/eixos-de-atuacao"),
    staleTime: 60 * 60 * 1000, // muda uma vez por ano, se tanto
  });
}

/** RN01/RN03: desativar é PATCH de status. Nunca DELETE. */
export function useDefinirProjetoAtivo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ativo }: { id: number; ativo: boolean }) =>
      requisitar<Projeto>(`/projetos/${id}`, { metodo: "PATCH", corpo: { ativo } }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["projetos"] }),
  });
}
