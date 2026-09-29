import { Card, PageHeader, Tag, PAPEL_NA_TELA } from "@/components/ui";
import { useSessao } from "@/auth/useSessao";

/**
 * Perfil de quem está logado. A troca de senha e a edição do próprio nome
 * ficam de fora até existirem os endpoints correspondentes na spec 001 —
 * o protótipo alterava um objeto em memória, o que não se traduz em nada
 * aqui.
 */
export default function ConfiguracoesPage() {
  const { usuario } = useSessao();
  if (!usuario) return null;

  return (
    <div className="ds-page">
      <PageHeader title="Meu perfil" subtitle="Dados da sua conta." />
      <Card pad>
        <dl className="ds-dl">
          <dt>Nome</dt>
          <dd>{usuario.nome}</dd>
          <dt>E-mail</dt>
          <dd className="mono">{usuario.email}</dd>
          <dt>Papéis</dt>
          <dd>
            <span className="ds-tag-lista">
              {usuario.papeis.map((papel) => (
                <Tag key={papel} {...PAPEL_NA_TELA[papel]} />
              ))}
            </span>
          </dd>
        </dl>
        <p className="ds-caption">
          Para mudar nome, e-mail ou papéis, fale com a administração — toda alteração de acesso
          fica registrada na trilha de auditoria.
        </p>
      </Card>
    </div>
  );
}
