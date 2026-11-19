import { Navigate, Outlet } from "react-router-dom";
import { useEuNoFinanceiro } from "@/api/financeiro";

/**
 * Portão das rotas `/financeiro/*`.
 *
 * Quem decide NÃO são os papéis deste módulo: é o backend do financeiro, em
 * `/auth/eu` → `permissoes.ver`. Um `tesouraria` daqui pode ter sido revogado
 * lá, e o contrário também vale — a lista de papéis é compartilhada, a regra
 * de quem entra no portal é deles.
 *
 * Falha fechada: 403, erro de rede ou resposta que não chegou mandam de volta
 * ao painel. Enquanto a resposta não chega, a rota não renderiza nem redireciona
 * — senão quem TEM acesso seria expulso no primeiro carregamento, antes de a
 * pergunta ter sido respondida.
 *
 * Isto esconde a TELA. O dado continua protegido pelo backend, que recusa de
 * novo a cada requisição.
 */
export function RotaDoFinanceiro() {
  const { data, isPending } = useEuNoFinanceiro();

  if (isPending) return <p className="ds-page ds-text-secondary">Carregando…</p>;
  if (!data?.permissoes.ver) return <Navigate to="/" replace />;

  return <Outlet />;
}
