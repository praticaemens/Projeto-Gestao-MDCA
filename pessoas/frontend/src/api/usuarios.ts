import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Papel } from "@/types/sessao";
import type { EdicaoDePessoa, NovaPessoa, Usuario } from "@/types/usuario";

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

/** Criar pessoa (US-02, só admin). Os papéis pedidos são concedidos na mesma transação. */
export function useCriarUsuario() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (corpo: NovaPessoa) => requisitar<Usuario>("/usuarios", { metodo: "POST", corpo }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["usuarios"] }),
  });
}

/** Editar nome, e-mail e nascimento. Só muda o que vier no corpo. */
export function useEditarUsuario() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, corpo }: { id: number; corpo: EdicaoDePessoa }) =>
      requisitar<Usuario>(`/usuarios/${id}`, { metodo: "PATCH", corpo }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["usuarios"] }),
  });
}

/** Conceder (POST) ou revogar (DELETE) UM papel. Revogar papel não apaga a pessoa. */
export function useAlterarPapel() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, papel, conceder }: { id: number; papel: Papel; conceder: boolean }) =>
      conceder
        ? requisitar<Usuario>(`/usuarios/${id}/papeis`, { metodo: "POST", corpo: { codigo: papel } })
        : requisitar<Usuario>(`/usuarios/${id}/papeis/${encodeURIComponent(papel)}`, { metodo: "DELETE" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["usuarios"] }),
  });
}
