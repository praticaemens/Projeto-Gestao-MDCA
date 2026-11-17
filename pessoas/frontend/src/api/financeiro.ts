import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { baixarArquivo, enviarArquivo, query, requisitar } from "@/api/cliente";
import type {
  CategoriaFinanceira,
  ContaFinanceira,
  Lancamento,
  OpcoesFinanceiro,
  PaginaLancamentos,
  PrestacaoDeContas,
  ProjetoFinanceiro,
  ResumoDoPainel,
  SerieDoPainel,
  UsuarioFinanceiro,
} from "@/types/financeiro";

/**
 * Recurso do portal financeiro.
 *
 * FRONTEIRA: este arquivo é o ÚNICO ponto deste app que fala com o backend do
 * outro time (`servico: "financeiro"`). Nada aqui toca o schema `pessoas`, e
 * nada do módulo pessoas é modelado aqui — estes hooks só consomem a API
 * publicada pelo financeiro, do mesmo jeito que qualquer cliente externo
 * faria. Ver `../../CONTRATO-PROJETO-CICLO.md`.
 *
 * O token é o mesmo do resto do app: emitido pelo backend de pessoas no login
 * e revalidado pelo backend do financeiro a cada requisição, que reconfere
 * `ativo` e papéis. Se a coordenação desativa alguém no pessoas, o acesso cai
 * no financeiro na mesma hora, sem esperar o token expirar.
 */

const fin = "financeiro" as const;

/**
 * Quem o backend do financeiro diz que você é, e o que ele diz que você pode.
 * As permissões vêm do servidor; o frontend só usa isso para não mostrar um
 * caminho que daria 403 de qualquer forma. Quem autoriza é o backend.
 */
export function useEuNoFinanceiro(habilitado = true) {
  return useQuery({
    queryKey: ["financeiro", "eu"],
    queryFn: () => requisitar<UsuarioFinanceiro>("/auth/eu", { servico: fin }),
    enabled: habilitado,
    retry: false,
  });
}

export function useProjetosFinanceiros() {
  return useQuery({
    queryKey: ["financeiro", "projetos"],
    queryFn: () => requisitar<ProjetoFinanceiro[]>("/projetos", { servico: fin }),
  });
}

export function useContasFinanceiras() {
  return useQuery({
    queryKey: ["financeiro", "contas"],
    queryFn: () => requisitar<ContaFinanceira[]>("/contas-financeiras", { servico: fin }),
  });
}

/**
 * Catálogo do domínio (status, fontes, formas de pagamento, categorias).
 * Vem do banco de propósito: na revisão do PR #13 o protótipo mantinha essas
 * listas fixas dentro da tela, e um formulário oferecia categorias que o banco
 * não tinha. Muda pouco, então vale cache longo.
 */
export function useOpcoesFinanceiras() {
  return useQuery({
    queryKey: ["financeiro", "opcoes"],
    queryFn: () => requisitar<OpcoesFinanceiro>("/opcoes", { servico: fin }),
    staleTime: 30 * 60 * 1000,
  });
}

export function useCategoriasFinanceiras() {
  return useQuery({
    queryKey: ["financeiro", "categorias"],
    queryFn: () => requisitar<CategoriaFinanceira[]>("/categorias", { servico: fin }),
  });
}

export interface FiltroLancamentos {
  pagina?: number;
  tamanho?: number;
  projetoId?: number;
  tipo?: string;
  status?: string;
  de?: string;
  ate?: string;
  busca?: string;
}

export function useLancamentos(filtro: FiltroLancamentos = {}) {
  return useQuery({
    queryKey: ["financeiro", "lancamentos", filtro],
    queryFn: () =>
      requisitar<PaginaLancamentos>(
        `/lancamentos${query({ tamanho: 100, pagina: 1, ...filtro })}`,
        { servico: fin },
      ),
  });
}

export function useResumoDoPainel(parametros: { projetoId?: number; ano?: number; mes?: number } = {}) {
  return useQuery({
    queryKey: ["financeiro", "painel", "resumo", parametros],
    queryFn: () =>
      requisitar<ResumoDoPainel>(`/painel/resumo${query({ ...parametros })}`, { servico: fin }),
  });
}

export function useSerieDoPainel(parametros: { projetoId?: number; ano?: number; granularidade?: string } = {}) {
  return useQuery({
    queryKey: ["financeiro", "painel", "serie", parametros],
    queryFn: () =>
      requisitar<SerieDoPainel>(`/painel/serie${query({ ...parametros })}`, { servico: fin }),
  });
}

export function usePrestacaoDeContas(parametros: { projetoId?: number; de?: string; ate?: string } = {}) {
  return useQuery({
    queryKey: ["financeiro", "prestacao", parametros],
    queryFn: () =>
      requisitar<PrestacaoDeContas>(`/prestacao-contas${query({ ...parametros })}`, { servico: fin }),
  });
}

/** Invalida tudo que um lançamento novo ou alterado desatualiza. */
function aoMudarLancamento(cliente: ReturnType<typeof useQueryClient>) {
  return () => {
    void cliente.invalidateQueries({ queryKey: ["financeiro", "lancamentos"] });
    void cliente.invalidateQueries({ queryKey: ["financeiro", "painel"] });
    void cliente.invalidateQueries({ queryKey: ["financeiro", "prestacao"] });
    void cliente.invalidateQueries({ queryKey: ["financeiro", "projetos"] });
    void cliente.invalidateQueries({ queryKey: ["financeiro", "contas"] });
  };
}

export function useCriarLancamento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (novo: Record<string, unknown>) =>
      requisitar<Lancamento>("/lancamentos", { metodo: "POST", corpo: novo, servico: fin }),
    onSuccess: aoMudarLancamento(cliente),
  });
}

export function useEditarLancamento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, mudancas }: { id: number; mudancas: Record<string, unknown> }) =>
      requisitar<Lancamento>(`/lancamentos/${id}`, {
        metodo: "PATCH",
        corpo: mudancas,
        servico: fin,
      }),
    onSuccess: aoMudarLancamento(cliente),
  });
}

/**
 * Anexa ou substitui o comprovante. `multipart/form-data`, campo `arquivo` —
 * é o que o backend deles documenta no OpenAPI.
 *
 * Fica separado de criar/editar porque o arquivo é opcional e pode falhar
 * sozinho: o lançamento já gravou, e perder o comprovante não pode desfazer
 * o lançamento. Quem chama trata os dois erros em separado.
 */
export function useAnexarComprovante() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, arquivo }: { id: number; arquivo: File }) =>
      enviarArquivo<Lancamento>(`/lancamentos/${id}/comprovante`, arquivo, {
        metodo: "PUT",
        servico: fin,
      }),
    onSuccess: aoMudarLancamento(cliente),
  });
}

export function useRemoverComprovante() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      requisitar<Lancamento>(`/lancamentos/${id}/comprovante`, {
        metodo: "DELETE",
        servico: fin,
      }),
    onSuccess: aoMudarLancamento(cliente),
  });
}

/**
 * Baixa o comprovante já gravado.
 *
 * Não é `useQuery`: baixar é um gesto do usuário, não um estado da tela, e
 * guardar o binário no cache do TanStack seguraria o arquivo em memória sem
 * motivo. O object URL é revogado logo depois.
 */
export async function baixarComprovante(id: number, nome: string): Promise<void> {
  const blob = await baixarArquivo(`/lancamentos/${id}/comprovante`, { servico: fin });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * RN: lançamento não some do banco — `DELETE` marca `excluido_em` e existe
 * `/restaurar`. O rótulo na tela é "Excluir" porque é o que a tesouraria
 * chama disso, mas o histórico fica.
 */
export function useExcluirLancamento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      requisitar<void>(`/lancamentos/${id}`, { metodo: "DELETE", servico: fin }),
    onSuccess: aoMudarLancamento(cliente),
  });
}

export function useRestaurarLancamento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      requisitar<Lancamento>(`/lancamentos/${id}/restaurar`, { metodo: "POST", servico: fin }),
    onSuccess: aoMudarLancamento(cliente),
  });
}
