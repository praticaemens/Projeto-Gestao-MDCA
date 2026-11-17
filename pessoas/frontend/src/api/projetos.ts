import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Ciclo, EdicaoDeProjeto, EixoAtuacao, Membro, NovoMembro, NovoProjeto, Projeto } from "@/types/projeto";

/**
 * Recurso `projetos` (specs 002 e 016). As rotas seguem o contrato do
 * PADROES_TECNICOS §2 — plural, em português, sob /api/v1.
 */

export const chaveProjetos = (parametros: ParametrosDePagina) => ["projetos", parametros] as const;

export function useProjetos(parametros: ParametrosDePagina = {}) {
  return useQuery({
    queryKey: chaveProjetos(parametros),
    queryFn: () => requisitar<Pagina<Projeto>>(`/projetos${query({ ...parametros })}`),
  });
}

export function useCiclos(projetoId?: number) {
  return useQuery({
    queryKey: ["ciclos", projetoId],
    queryFn: () => requisitar<Pagina<Ciclo>>(`/ciclos${query({ projeto_id: projetoId })}`),
    enabled: projetoId !== undefined,
  });
}

/** Todos os ciclos (até 100), para o painel agrupar por projeto sem N chamadas. */
export function useTodosOsCiclos() {
  return useQuery({
    queryKey: ["ciclos", "todos"],
    queryFn: () => requisitar<Pagina<Ciclo>>(`/ciclos${query({ pagina: 1, tamanho: 100 })}`),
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

export function useCriarProjeto() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: NovoProjeto) => requisitar<Projeto>("/projetos", { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["projetos"] }),
  });
}

/** "Configurações do projeto": só muda o que vier. Trocar o coordenador mexe na equipe também. */
export function useAtualizarProjeto() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dados }: EdicaoDeProjeto & { id: number }) =>
      requisitar<Projeto>(`/projetos/${id}`, { metodo: "PATCH", corpo: dados }),
    onSuccess: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: ["projetos"] }),
        cliente.invalidateQueries({ queryKey: ["membros"] }),
      ]),
  });
}

/** Equipe do projeto. Quem não coordena só enxerga os projetos em que está (filtro no backend). */
export function useMembros(projetoId?: number) {
  return useQuery({
    queryKey: ["membros", projetoId],
    queryFn: () => requisitar<Membro[]>(`/projetos/membros${query({ projeto_id: projetoId })}`),
    enabled: projetoId !== undefined,
  });
}

/** Todas as participações em equipes que o backend deixa a pessoa ver (admin e coordenação veem todas). */
export function useTodosOsMembros(habilitado = true) {
  return useQuery({
    queryKey: ["membros", "todos"],
    queryFn: () => requisitar<Membro[]>("/projetos/membros"),
    enabled: habilitado,
  });
}

export function useAdicionarMembro() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ projetoId, ...dados }: NovoMembro & { projetoId: number }) =>
      requisitar<void>(`/projetos/${projetoId}/membros`, { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["membros"] }),
  });
}

/** Tira o vínculo da pessoa com o projeto (spec 016). A pessoa não é excluída (RN01). */
export function useRemoverMembro() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ projetoId, usuarioId }: { projetoId: number; usuarioId: number }) =>
      requisitar<void>(`/projetos/${projetoId}/membros/${usuarioId}`, { metodo: "DELETE" }),
    onSuccess: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: ["membros"] }),
        cliente.invalidateQueries({ queryKey: ["projetos"] }),
      ]),
  });
}
