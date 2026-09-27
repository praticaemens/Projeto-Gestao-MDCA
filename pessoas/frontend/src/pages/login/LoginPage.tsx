import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation, useNavigate } from "react-router-dom";
import { useLogin } from "@/api/sessao";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";

/**
 * TELA DE LOGIN — porta de entrada única do sistema MDCA.
 *
 * Esta tela é COMPARTILHADA com o portal do financeiro: a autenticação
 * (usuário, senha, papel) é do módulo `pessoas` — é a spec 001 e as tabelas
 * vivem no schema `pessoas`. O financeiro consome o mesmo endpoint e o mesmo
 * token; não existe segunda tela de login, nem segunda tabela de usuário.
 * Ver docs/GUIA_FRONTEND.md, seção "A tela de login é compartilhada".
 *
 * O que esta tela NÃO faz, nunca:
 *  - conferir senha no navegador (o protótipo de telas fazia; foi de propósito
 *    que isso não veio junto);
 *  - dizer se o e-mail existe — mensagem de erro é sempre a mesma;
 *  - guardar e-mail, senha ou token em localStorage.
 */

const esquema = z.object({
  email: z.string().min(1, "Informe seu e-mail.").email("E-mail inválido."),
  senha: z.string().min(1, "Informe sua senha."),
});

type Campos = z.infer<typeof esquema>;

export default function LoginPage() {
  const { entrar } = useSessao();
  const navegar = useNavigate();
  const local = useLocation();
  const mutacao = useLogin();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Campos>({ resolver: zodResolver(esquema) });

  function enviar(campos: Campos) {
    mutacao.mutate(campos, {
      onSuccess: (resposta) => {
        entrar(resposta);
        const de = (local.state as { de?: string } | null)?.de;
        navegar(de ?? "/", { replace: true });
      },
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutro-50 p-4">
      <div className="w-full max-w-sm rounded-r3 bg-neutro-0 p-8 shadow-s2">
        <h1 className="font-titulo text-t2 text-verde-700">MDCA</h1>
        <p className="mt-1 text-legenda text-neutro-500">Entre com sua conta institucional.</p>

        <form onSubmit={handleSubmit(enviar)} className="mt-6 flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1">
            <label htmlFor="email" className="text-rotulo tracking-wide text-neutro-600 uppercase">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              aria-invalid={Boolean(errors.email)}
              className="rounded-r2 border border-neutro-200 px-3 py-2 text-corpo"
              {...register("email")}
            />
            {errors.email && (
              <span role="alert" className="text-legenda text-perigo">
                {errors.email.message}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="senha" className="text-rotulo tracking-wide text-neutro-600 uppercase">
              Senha
            </label>
            <input
              id="senha"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.senha)}
              className="rounded-r2 border border-neutro-200 px-3 py-2 text-corpo"
              {...register("senha")}
            />
            {errors.senha && (
              <span role="alert" className="text-legenda text-perigo">
                {errors.senha.message}
              </span>
            )}
          </div>

          {mutacao.isError && (
            <p role="alert" className="rounded-r2 bg-perigo-fundo px-3 py-2 text-legenda text-perigo">
              {mensagemDeFalha(mutacao.error)}
            </p>
          )}

          <button
            type="submit"
            disabled={mutacao.isPending}
            className="rounded-r2 bg-verde-500 px-4 py-2 text-destaque text-neutro-0 disabled:opacity-60"
          >
            {mutacao.isPending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}

/**
 * Credencial errada e e-mail inexistente devolvem a MESMA frase — diferenciar
 * as duas transforma a tela de login numa consulta de "quem trabalha aqui".
 */
function mensagemDeFalha(erro: unknown): string {
  if (erro instanceof ErroDaApi) {
    if (erro.excedeuTentativas) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
    if (erro.codigo === "rede_indisponivel") return erro.message;
  }
  return "E-mail ou senha incorretos.";
}
