import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, Card, Field, Input } from "@/components/ui";
import { useLogin } from "@/api/sessao";
import { useSessao } from "@/auth/useSessao";
import logo from "@/assets/logo.svg";
import { ErroDaApi } from "@/types/api";

/**
 * TELA DE LOGIN — porta de entrada única do sistema MDCA.
 *
 * Compartilhada com o portal do financeiro: a autenticação é do módulo
 * `pessoas` (spec 001, tabelas no schema `pessoas`). Não existe segunda
 * tela de login, nem segunda tabela de usuário.
 * Ver docs/GUIA_FRONTEND.md, "A tela de login é compartilhada".
 *
 * O que esta tela NÃO faz, nunca:
 *  - conferir senha no navegador (o protótipo fazia: `conta.senha !== senha`);
 *  - dizer se o e-mail existe — a mensagem de erro é sempre a mesma;
 *  - guardar e-mail, senha ou token no armazenamento do navegador.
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
    <main className="login">
      <Card className="login__card">
        <div className="login__marca">
          <img src={logo} alt="MDCA" width={137} height={50} className="login__logo-img" />
          <p className="ds-caption">Entre com sua conta institucional.</p>
        </div>

        <form onSubmit={handleSubmit(enviar)} className="login__form" noValidate>
          <Field label="E-mail" error={errors.email?.message}>
            {(campos) => (
              <Input type="email" autoComplete="username" error={Boolean(errors.email)} {...campos} {...register("email")} />
            )}
          </Field>

          <Field label="Senha" error={errors.senha?.message}>
            {(campos) => (
              <Input
                type="password"
                autoComplete="current-password"
                error={Boolean(errors.senha)}
                {...campos}
                {...register("senha")}
              />
            )}
          </Field>

          {mutacao.isError && (
            <p role="alert" className="login__erro">
              {mensagemDeFalha(mutacao.error)}
            </p>
          )}

          <Button type="submit" full disabled={mutacao.isPending}>
            {mutacao.isPending ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </Card>
    </main>
  );
}

/**
 * Credencial errada e e-mail inexistente devolvem a MESMA frase — diferenciar
 * as duas transforma o login numa consulta de quem trabalha aqui.
 *
 * Mas **só se chama de credencial errada o que o backend disse ser**. Antes,
 * qualquer falha caía nessa mensagem: numa configuração errada de ambiente, a
 * tela acusava a senha de quem estava tentando entrar, e o problema real
 * ficava escondido. Foi exatamente o que aconteceu em 2026-10-01, quando o
 * `VITE_API_URL` não entrou no build e o app passou a chamar a si mesmo.
 */
function mensagemDeFalha(erro: unknown): string {
  if (!(erro instanceof ErroDaApi)) return "Não foi possível entrar. Tente de novo em instantes.";
  if (erro.excedeuTentativas) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (erro.codigo === "credenciais_invalidas") return "E-mail ou senha incorretos.";
  if (erro.codigo === "rede_indisponivel" || erro.codigo === "resposta_invalida") {
    return erro.message;
  }
  return "Não foi possível entrar. Tente de novo em instantes.";
}
