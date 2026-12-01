import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type {
  AprovacaoDeVerba,
  CategoriaDoPedido,
  NovoPedidoVerba,
  PaginaPedidosVerba,
  PedidoVerba,
  StatusPedidoVerba,
} from "@/types/financeiro";

/**
 * Pedidos de verba — API do FINANCEIRO (`servico: "financeiro"`), como o resto
 * do portal (ver api/financeiro.ts). É o elo entre os dois módulos: quem
 * trabalha no projeto pede por aqui; tesouraria, diretoria ou admin decide, e
 * a aprovação vira lançamento `A pagar` no financeiro.
 *
 * Quem vê e quem decide é o backend do financeiro, a cada requisição (inclusive
 * o recorte "só os projetos de que você é membro").
 */

const fin = "financeiro" as const;
const BASE = "/pedidos-verba";

export interface FiltroPedidos {
  status?: StatusPedidoVerba;
  projeto?: number;
  /** `"true"`: só os pedidos que a própria pessoa fez. */
  meus?: "true";
  pagina?: number;
  tamanho?: number;
}

export function usePedidosVerba(filtro: FiltroPedidos = {}, habilitado = true) {
  return useQuery({
    queryKey: ["financeiro", "pedidos-verba", filtro],
    queryFn: () =>
      requisitar<PaginaPedidosVerba>(`${BASE}${query({ tamanho: 100, ...filtro })}`, { servico: fin }),
    enabled: habilitado,
    // 403 (perfil sem pedido de verba) não é falha passageira: sem nova tentativa.
    retry: false,
  });
}

export function useCategoriasDoPedido() {
  return useQuery({
    queryKey: ["financeiro", "pedidos-verba", "categorias"],
    queryFn: () => requisitar<CategoriaDoPedido[]>(`${BASE}/categorias`, { servico: fin }),
    staleTime: 30 * 60 * 1000,
  });
}

/** Aprovar cria lançamento: invalida também o que o portal mostra deles. */
function aoMudar(cliente: ReturnType<typeof useQueryClient>) {
  return () => {
    void cliente.invalidateQueries({ queryKey: ["financeiro"] });
  };
}

export function useCriarPedidoVerba() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (novo: NovoPedidoVerba) =>
      requisitar<PedidoVerba>(BASE, { metodo: "POST", corpo: novo, servico: fin }),
    onSuccess: aoMudar(cliente),
  });
}

export function useAprovarPedidoVerba() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...corpo }: AprovacaoDeVerba & { id: number }) =>
      requisitar<PedidoVerba>(`${BASE}/${id}/aprovar`, { metodo: "POST", corpo, servico: fin }),
    onSuccess: aoMudar(cliente),
  });
}

export function useRejeitarPedidoVerba() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: number; motivo: string }) =>
      requisitar<PedidoVerba>(`${BASE}/${id}/rejeitar`, { metodo: "POST", corpo: { motivo }, servico: fin }),
    onSuccess: aoMudar(cliente),
  });
}

export function useCancelarPedidoVerba() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      requisitar<PedidoVerba>(`${BASE}/${id}/cancelar`, { metodo: "POST", corpo: {}, servico: fin }),
    onSuccess: aoMudar(cliente),
  });
}
