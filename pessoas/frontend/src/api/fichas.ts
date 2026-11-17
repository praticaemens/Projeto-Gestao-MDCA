import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requisitar } from "@/api/cliente";
import type { Ficha, NovaFicha } from "@/types/ficha";

/**
 * Recurso `fichas` (spec 016). A lista já vem filtrada por quem pode ver
 * (RN08: a Ficha de Evolução só chega ao psicólogo) e é um array simples.
 * Ficha é imutável: não existe hook de edição nem de exclusão.
 */
export function useFichas() {
  return useQuery({
    queryKey: ["fichas"],
    queryFn: () => requisitar<Ficha[]>("/fichas"),
  });
}

export function useCriarFicha() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: NovaFicha) => requisitar<Ficha>("/fichas", { metodo: "POST", corpo: dados }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["fichas"] }),
  });
}
