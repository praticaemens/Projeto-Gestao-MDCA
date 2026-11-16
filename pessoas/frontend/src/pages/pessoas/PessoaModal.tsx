import { useState } from "react";
import { Field, Input, Modal, papelNaTela } from "@/components/ui";
import { useAlterarPapel, useCriarUsuario, useEditarUsuario } from "@/api/usuarios";
import { ErroDaApi } from "@/types/api";
import { PAPEIS, type Papel } from "@/types/sessao";
import { TAMANHO_MINIMO_SENHA, type EdicaoDePessoa, type Usuario } from "@/types/usuario";

/** Onde mostrar o erro do backend: reage pelo `codigo`, a mensagem é a do servidor. */
function interpretar(erro: unknown): { campo?: "email" | "senha"; mensagem: string } {
  if (!(erro instanceof ErroDaApi)) return { mensagem: "Não foi possível salvar. Tente de novo." };
  if (erro.codigo === "email_ja_cadastrado" || erro.codigo === "email_invalido") {
    return { campo: "email", mensagem: erro.message };
  }
  if (erro.codigo === "senha_invalida") return { campo: "senha", mensagem: erro.message };
  if (erro.semPermissao) return { mensagem: "Só a administração pode alterar pessoas." };
  return { mensagem: erro.message };
}

/**
 * Nova pessoa (sem `pessoa`) ou edição (com `pessoa`). Papel é concedido ou
 * revogado um por vez, como o backend: `POST/DELETE /usuarios/{id}/papeis`.
 */
export function PessoaModal({
  pessoa,
  onFechar,
  onSalvo,
}: {
  pessoa?: Usuario;
  onFechar: () => void;
  onSalvo: (mensagem: string) => void;
}) {
  const criar = useCriarUsuario();
  const editar = useEditarUsuario();
  const alterarPapel = useAlterarPapel();

  const [nome, setNome] = useState(pessoa?.nome ?? "");
  const [email, setEmail] = useState(pessoa?.email ?? "");
  const [senha, setSenha] = useState("");
  const [nascimento, setNascimento] = useState(pessoa?.nascimento ?? "");
  const [papeisNovos, setPapeisNovos] = useState<Papel[]>([]);
  const [erro, setErro] = useState<{ campo?: "email" | "senha"; mensagem: string } | null>(null);

  const papeisAtuais: Papel[] = pessoa ? pessoa.papeis : papeisNovos;
  const ocupado = criar.isPending || editar.isPending;

  function alternar(papel: Papel, marcado: boolean) {
    setErro(null);
    if (!pessoa) {
      setPapeisNovos((p) => (marcado ? [...p, papel] : p.filter((x) => x !== papel)));
      return;
    }
    alterarPapel.mutate(
      { id: pessoa.id, papel: papel, conceder: marcado },
      { onError: (e) => setErro(interpretar(e)) },
    );
  }

  function salvar() {
    setErro(null);
    if (!nome.trim() || !email.trim()) {
      setErro({ mensagem: "Informe o nome e o e-mail." });
      return;
    }
    if (!pessoa) {
      if (!senha) {
        setErro({ campo: "senha", mensagem: "Informe a senha inicial." });
        return;
      }
      criar.mutate(
        {
          nome: nome.trim(),
          email: email.trim(),
          senha,
          papeis: papeisNovos,
          ...(nascimento ? { nascimento } : {}),
        },
        {
          onSuccess: () => onSalvo(`${nome.trim()} cadastrada.`),
          onError: (e) => setErro(interpretar(e)),
        },
      );
      return;
    }
    const corpo: EdicaoDePessoa = {};
    if (nome.trim() !== pessoa.nome) corpo.nome = nome.trim();
    if (email.trim() !== pessoa.email) corpo.email = email.trim();
    if (nascimento !== (pessoa.nascimento ?? "")) corpo.nascimento = nascimento || null;
    if (Object.keys(corpo).length === 0) {
      onFechar();
      return;
    }
    editar.mutate(
      { id: pessoa.id, corpo },
      {
        onSuccess: () => onSalvo(`Dados de ${nome.trim()} atualizados.`),
        onError: (e) => setErro(interpretar(e)),
      },
    );
  }

  return (
    <Modal
      title={pessoa ? "Editar pessoa" : "Nova pessoa"}
      variant="primario"
      confirmLabel="Salvar"
      cancelLabel={pessoa ? "Fechar" : "Cancelar"}
      confirmDisabled={ocupado}
      onCancel={onFechar}
      onConfirm={salvar}
      width={520}
    >
      <div className="pessoas-form">
        <Field label="Nome">{(c) => <Input value={nome} onChange={(e) => setNome(e.target.value)} {...c} />}</Field>
        <Field label="E-mail" error={erro?.campo === "email" ? erro.mensagem : undefined}>
          {(c) => (
            <Input
              type="email"
              mono
              value={email}
              error={erro?.campo === "email"}
              onChange={(e) => setEmail(e.target.value)}
              {...c}
            />
          )}
        </Field>
        {!pessoa && (
          <Field
            label="Senha inicial"
            help={`Mínimo de ${TAMANHO_MINIMO_SENHA} caracteres. A pessoa pode trocá-la depois em Configurações.`}
            error={erro?.campo === "senha" ? erro.mensagem : undefined}
          >
            {(c) => (
              <Input
                type="password"
                autoComplete="new-password"
                value={senha}
                error={erro?.campo === "senha"}
                onChange={(e) => setSenha(e.target.value)}
                {...c}
              />
            )}
          </Field>
        )}
        <Field label="Nascimento" optional>
          {(c) => <Input type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} {...c} />}
        </Field>
        <fieldset className="pessoas-form__papeis">
          <legend className="ds-field__label">Papéis</legend>
          {PAPEIS.map((papel) => (
            <label key={papel} className="pessoas-form__papel">
              <input
                type="checkbox"
                checked={papeisAtuais.includes(papel)}
                disabled={alterarPapel.isPending}
                onChange={(e) => alternar(papel, e.target.checked)}
              />
              {papelNaTela(papel).label}
            </label>
          ))}
          {pessoa && <span className="ds-caption">Cada papel é concedido ou revogado na hora.</span>}
        </fieldset>
        {erro && !erro.campo && (
          <p role="alert" className="ds-text-danger">
            {erro.mensagem}
          </p>
        )}
      </div>
    </Modal>
  );
}
