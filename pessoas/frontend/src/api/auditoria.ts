import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina } from "@/types/api";
import type { FiltroDeAuditoria, RegistroDeAuditoria } from "@/types/auditoria";

/**
 * Recurso `auditoria` (spec 001, US-03). Só leitura, e só `admin` e
 * `coordenacao` — o backend devolve 403 para os outros papéis. Não existe
 * escrita aqui, e nem vai existir: ninguém edita nem apaga auditoria (RN14).
 *
 * A paginação é do servidor: a trilha cresce para sempre, então a tela
 * nunca baixa tudo para filtrar no navegador.
 */
export function useAuditoria(filtro: FiltroDeAuditoria) {
  return useQuery({
    queryKey: ["auditoria", filtro],
    queryFn: () => requisitar<Pagina<RegistroDeAuditoria>>(`/auditoria${query({ ...filtro })}`),
    // Trocar de página não pisca a tabela vazia enquanto a próxima chega.
    placeholderData: keepPreviousData,
  });
}
