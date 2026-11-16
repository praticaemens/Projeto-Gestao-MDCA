import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Crianca, EdicaoDeCrianca, NovaCrianca } from "@/types/crianca";

/** Recurso `criancas` (spec 016). A rota devolve lista simples, sem envelope de paginação. */
export function useCriancas(incluirInativas = false) {
  return useQuery({
    queryKey: ["criancas", { incluirInativas }],
    queryFn: () => requisitar<Crianca[]>(`/criancas${query({ incluirInativas: incluirInativas ? "true" : undefined })}`),
  });
}

export function useCriarCrianca() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: NovaCrianca) => requisitar<Crianca>("/criancas", { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["criancas"] }),
  });
}

/** RN01/RN13: desativar é PATCH com `ativo: false` e `motivo`. Nunca DELETE. */
export function useEditarCrianca() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dados }: EdicaoDeCrianca & { id: number }) =>
      requisitar<Crianca>(`/criancas/${id}`, { metodo: "PATCH", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["criancas"] }),
  });
}
