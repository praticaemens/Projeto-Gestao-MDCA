import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Evento, NovoEvento } from "@/types/evento";

/** Recurso `eventos` (spec 016). Lista simples; `de`/`ate` em AAAA-MM-DD. */
export function useEventos(intervalo: { de?: string; ate?: string } = {}, habilitado = true) {
  return useQuery({
    enabled: habilitado,
    queryKey: ["eventos", intervalo],
    queryFn: () => requisitar<Evento[]>(`/eventos${query({ de: intervalo.de, ate: intervalo.ate })}`),
  });
}

export function useCriarEvento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: NovoEvento) => requisitar<Evento>("/eventos", { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["eventos"] }),
  });
}

/** Cancelar é o "excluir" da tela: o evento sai do calendário e fica no histórico. */
export function useCancelarEvento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => requisitar<Evento>(`/eventos/${id}/cancelar`, { metodo: "POST" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["eventos"] }),
  });
}

export function useReativarEvento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => requisitar<Evento>(`/eventos/${id}/reativar`, { metodo: "POST" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["eventos"] }),
  });
}
