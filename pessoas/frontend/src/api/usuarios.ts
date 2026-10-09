import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Usuario } from "@/types/usuario";

/**
 * Recurso `usuarios` (spec 001). Leitura é `admin` e `coordenacao`;
 * escrita é só `admin` — o backend devolve 403 para os outros papéis.
 */

export const chaveUsuarios = (parametros: ParametrosDePagina) => ["usuarios", parametros] as const;

export function useUsuarios(parametros: ParametrosDePagina = {}) {
  return useQuery({
    queryKey: chaveUsuarios(parametros),
    queryFn: () => requisitar<Pagina<Usuario>>(`/usuarios${query({ ...parametros })}`),
  });
}

/**
 * Revogar acesso (US-04) é desativar, não excluir (RN01/RN13). O efeito é
 * imediato: o backend confere `usuario.ativo` a cada requisição, então a
 * pessoa cai no próximo request mesmo com o token ainda válido.
 */
export function useDefinirUsuarioAtivo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ativo }: { id: number; ativo: boolean }) =>
      requisitar<Usuario>(`/usuarios/${id}`, { metodo: "PATCH", corpo: { ativo } }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["usuarios"] }),
  });
}
