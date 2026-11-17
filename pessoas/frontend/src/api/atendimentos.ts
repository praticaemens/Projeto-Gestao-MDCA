import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requisitar } from "@/api/cliente";
import type { Atendimento, NovoAtendimento, StatusDeAtendimento } from "@/types/atendimento";

/** Recurso `atendimentos` (spec 016): só metadado, lista simples. */
export function useAtendimentos() {
  return useQuery({
    queryKey: ["atendimentos"],
    queryFn: () => requisitar<Atendimento[]>("/atendimentos"),
  });
}

export function useCriarAtendimento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: NovoAtendimento) =>
      requisitar<Atendimento>("/atendimentos", { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["atendimentos"] }),
  });
}

/** O PATCH só muda a situação (Agendado ou Concluído). */
export function useAtualizarAtendimento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: StatusDeAtendimento }) =>
      requisitar<Atendimento>(`/atendimentos/${id}`, { metodo: "PATCH", corpo: { status } }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["atendimentos"] }),
  });
}
