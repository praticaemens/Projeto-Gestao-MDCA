import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSessao } from "@/auth/useSessao";
import type { Papel } from "@/types/sessao";

/**
 * Envolve as rotas que exigem login. Sem sessão, manda para /login
 * guardando de onde veio, para voltar depois de entrar.
 *
 * `papeis` filtra a NAVEGAÇÃO, não o dado. O backend recusa de novo.
 */
export function RotaProtegida({ papeis }: { papeis?: Papel[] }) {
  const { autenticado, temPapel } = useSessao();
  const local = useLocation();

  if (!autenticado) return <Navigate to="/login" state={{ de: local.pathname }} replace />;
  if (papeis && !temPapel(...papeis)) return <Navigate to="/" replace />;

  return <Outlet />;
}
