import { useState, type FormEvent } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useTrocarSenha } from "@/api/sessao";
import { ErroDaApi } from "@/types/api";
import { TAMANHO_MINIMO_SENHA } from "@/types/usuario";

type Erro = { campo?: "atual" | "nova" | "confirmacao"; mensagem: string };

function interpretar(erro: unknown): Erro {
  if (!(erro instanceof ErroDaApi)) return { mensagem: "Não foi possível trocar a senha. Tente de novo." };
  if (erro.codigo === "senha_atual_incorreta") return { campo: "atual", mensagem: "A senha atual está incorreta." };
  if (erro.codigo === "senha_invalida") return { campo: "nova", mensagem: erro.message };
  if (erro.excedeuTentativas) {
    return { mensagem: "Muitas tentativas. Espere alguns minutos e tente de novo." };
  }
  if (erro.naoAutenticado) return { mensagem: "Sua sessão expirou. Entre de novo." };
  if (erro.status === 422) return { mensagem: erro.message };
  return { mensagem: "Não foi possível trocar a senha. Tente de novo." };
}

/** A senha só existe no estado desta tela e no corpo do POST; nunca é exibida nem registrada. */
export function TrocarSenhaCard() {
  const trocar = useTrocarSenha();
  const avisar = useAviso();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<Erro | null>(null);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!atual) return setErro({ campo: "atual", mensagem: "Informe a senha atual." });
    if (!nova) return setErro({ campo: "nova", mensagem: "Informe a nova senha." });
    if (nova !== confirmacao) {
      return setErro({ campo: "confirmacao", mensagem: "A confirmação não é igual à nova senha." });
    }
    trocar.mutate(
      { senhaAtual: atual, senhaNova: nova },
      {
        onSuccess: () => {
          setAtual("");
          setNova("");
          setConfirmacao("");
          avisar("Senha alterada.");
        },
        onError: (err) => setErro(interpretar(err)),
      },
    );
  }

  const de = (campo: NonNullable<Erro["campo"]>) => (erro?.campo === campo ? erro.mensagem : undefined);

  return (
    <Card pad>
      <h2 className="ds-t3">Trocar senha</h2>
      <form className="config-form" onSubmit={enviar} noValidate>
        <Field label="Senha atual" error={de("atual")}>
          {(c) => (
            <Input type="password" autoComplete="current-password" value={atual} error={Boolean(de("atual"))} onChange={(e) => setAtual(e.target.value)} {...c} />
          )}
        </Field>
        <Field label="Nova senha" help={`Mínimo de ${TAMANHO_MINIMO_SENHA} caracteres.`} error={de("nova")}>
          {(c) => (
            <Input type="password" autoComplete="new-password" value={nova} error={Boolean(de("nova"))} onChange={(e) => setNova(e.target.value)} {...c} />
          )}
        </Field>
        <Field label="Confirmar nova senha" error={de("confirmacao")}>
          {(c) => (
            <Input type="password" autoComplete="new-password" value={confirmacao} error={Boolean(de("confirmacao"))} onChange={(e) => setConfirmacao(e.target.value)} {...c} />
          )}
        </Field>
        {erro && !erro.campo && (
          <p role="alert" className="ds-text-danger">
            {erro.mensagem}
          </p>
        )}
        <div>
          <Button type="submit" disabled={trocar.isPending}>
            Trocar senha
          </Button>
        </div>
      </form>
    </Card>
  );
}
