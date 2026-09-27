import { useMutation } from "@tanstack/react-query";
import { requisitar } from "@/api/cliente";
import type { RespostaLogin, UsuarioLogado } from "@/types/sessao";

/**
 * Um arquivo por recurso da API. Este é o do recurso `auth`.
 * Regra: o arquivo exporta HOOKS (useX), não Promises cruas — assim a tela
 * nunca gerencia loading/erro na mão.
 */

export interface CredenciaisLogin {
  email: string;
  senha: string;
}

async function login(credenciais: CredenciaisLogin): Promise<RespostaLogin> {
  return requisitar<RespostaLogin>("/auth/login", {
    metodo: "POST",
    corpo: credenciais,
    semAutenticacao: true,
  });
}

export function useLogin() {
  return useMutation({ mutationFn: login });
}

/** Confere se o token ainda vale e devolve o usuário atual. */
export async function buscarUsuarioAtual(): Promise<UsuarioLogado> {
  return requisitar<UsuarioLogado>("/auth/eu");
}
