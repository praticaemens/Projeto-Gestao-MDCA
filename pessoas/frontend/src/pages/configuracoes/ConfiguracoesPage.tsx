import { Card, Icon, PageHeader, Tag, papelNaTela } from "@/components/ui";
import { useSessao } from "@/auth/useSessao";
import { useDensidade, useTema } from "@/hooks/useTema";
import { TrocarSenhaCard } from "./TrocarSenhaCard";
import { PedirAcessoCard } from "./PedirAcessoCard";

/**
 * Perfil, troca de senha, pedido de acesso a outro portal e aparência.
 * Foto de perfil, edição do próprio nome e notificações ficam de fora (sem backend).
 */
export default function ConfiguracoesPage() {
  const { usuario } = useSessao();
  const [tema, setTema] = useTema();
  const [densidade, setDensidade] = useDensidade();
  if (!usuario) return null;

  return (
    <div className="ds-page">
      <PageHeader title="Configurações" subtitle="Sua conta e a aparência do sistema." />
      <Card pad>
        <h2 className="ds-t3">Meu perfil</h2>
        <dl className="ds-dl">
          <dt>Nome</dt>
          <dd>{usuario.nome}</dd>
          <dt>E-mail</dt>
          <dd className="mono">{usuario.email}</dd>
          <dt>Papéis</dt>
          <dd>
            <span className="ds-tag-lista">
              {usuario.papeis.map((papel) => (
                <Tag key={papel} {...papelNaTela(papel)} />
              ))}
            </span>
          </dd>
        </dl>
        <p className="ds-caption">
          Para mudar nome, e-mail ou papéis, fale com a administração — toda alteração de acesso
          fica registrada na trilha de auditoria.
        </p>
      </Card>

      <TrocarSenhaCard />
      <PedirAcessoCard meuId={usuario.id} />

      <Card pad>
        <h2 className="ds-t3">Aparência</h2>
        <dl className="ds-dl">
          <dt>Tema</dt>
          <dd>
            <div className="ds-seg" role="group" aria-label="Tema">
              {(
                [
                  { chave: "light", icone: "sun", label: "Claro" },
                  { chave: "system", icone: "monitor", label: "Sistema" },
                  { chave: "dark", icone: "moon", label: "Escuro" },
                ] as const
              ).map((o) => (
                <button
                  key={o.chave}
                  type="button"
                  className="ds-seg__item"
                  aria-pressed={tema === o.chave}
                  onClick={() => setTema(o.chave)}
                >
                  <Icon name={o.icone} size={14} /> {o.label}
                </button>
              ))}
            </div>
          </dd>
          <dt>Densidade</dt>
          <dd>
            <div className="ds-seg" role="group" aria-label="Densidade">
              {(
                [
                  { chave: "padrao", icone: "rows-3", label: "Padrão" },
                  { chave: "compacta", icone: "rows-2", label: "Compacta" },
                ] as const
              ).map((o) => (
                <button
                  key={o.chave}
                  type="button"
                  className="ds-seg__item"
                  aria-pressed={densidade === o.chave}
                  onClick={() => setDensidade(o.chave)}
                >
                  <Icon name={o.icone} size={14} /> {o.label}
                </button>
              ))}
            </div>
          </dd>
        </dl>
        <p className="ds-caption">Fica salvo só neste navegador; não é dado pessoal.</p>
      </Card>
    </div>
  );
}
