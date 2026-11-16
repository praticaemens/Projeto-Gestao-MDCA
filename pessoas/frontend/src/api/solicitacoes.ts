import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requisitar } from "@/api/cliente";
import type { NovaSolicitacao, Solicitacao } from "@/types/solicitacao";

/** Recurso `solicitacoes` (spec 016): pedidos de acesso a outro portal. */

const CHAVE = ["solicitacoes"] as const;

/** O backend já filtra: admin vê todos, os outros só os próprios pedidos. */
export function useSolicitacoes() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: () => requisitar<Solicitacao[]>("/solicitacoes"),
  });
}

export function useCriarSolicitacao() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: NovaSolicitacao) => requisitar<Solicitacao>("/solicitacoes", { metodo: "POST", corpo }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVE }),
  });
}

/** Aprovar (só admin). Sem `papel`, o backend usa o de menos privilégio do portal. */
export function useAprovarSolicitacao() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, papel }: { id: number; papel?: string }) =>
      requisitar<Solicitacao>(`/solicitacoes/${id}/aprovar`, {
        metodo: "POST",
        corpo: papel ? { papel } : {},
      }),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: CHAVE });
      void cliente.invalidateQueries({ queryKey: ["usuarios"] });
    },
  });
}

export function useRecusarSolicitacao() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => requisitar<Solicitacao>(`/solicitacoes/${id}/recusar`, { metodo: "POST" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CHAVE }),
  });
}
