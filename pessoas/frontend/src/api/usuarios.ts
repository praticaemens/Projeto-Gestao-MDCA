import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Usuario } from "@/types/usuario";

/**
 * Recurso `usuarios` (spec 001). Ver a nota em `projetos.ts`: as rotas
 * seguem o contrato, mas o backend ainda não as implementou.
 */

export const chaveUsuarios = (parametros: ParametrosDePagina) => ["usuarios", parametros] as const;

export function useUsuarios(parametros: ParametrosDePagina = {}, habilitado = true) {
  return useQuery({
    enabled: habilitado,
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
