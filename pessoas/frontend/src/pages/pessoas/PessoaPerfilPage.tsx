import { Link, useParams } from "react-router-dom";
import { ATIVO_NA_TELA, Card, ErrorBanner, Icon, PageHeader, Tag, papelNaTela } from "@/components/ui";
import { useProjetos, useTodosOsMembros } from "@/api/projetos";
import { useUsuarios } from "@/api/usuarios";
import { FichasDoDono } from "@/pages/fichas/FichasDoDono";
import { ErroDaApi } from "@/types/api";
import { formatarData } from "@/types/formatar";
import { PAPEL_NO_PROJETO_NA_TELA } from "@/types/projeto";

/**
 * Perfil de uma pessoa da equipe (portado do `PerfilPagina` do protótipo).
 * Não existe `GET /usuarios/{id}`: a pessoa sai da lista. Mostra os dados da
 * conta, os projetos de que participa e as fichas dela. Sem foto: o backend
 * não tem upload.
 */
export default function PessoaPerfilPage() {
  const { id } = useParams();
  const idValido = id !== undefined && /^\d+$/.test(id);
  const pessoaId = idValido ? Number(id) : undefined;
  const usuarios = useUsuarios({ pagina: 1, tamanho: 100 });
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const membros = useTodosOsMembros();

  const voltar = (
    <Link to="/pessoas" className="ds-link-btn">
      <Icon name="arrow-left" size={14} /> Voltar para pessoas
    </Link>
  );

  if (usuarios.error) {
    const semPermissao = usuarios.error instanceof ErroDaApi && usuarios.error.semPermissao;
    return (
      <div className="ds-page">
        {voltar}
        <ErrorBanner
          message={
            semPermissao
              ? "Só a administração e a coordenação veem o perfil das pessoas."
              : "Não foi possível carregar a pessoa."
          }
          onRetry={semPermissao ? undefined : () => void usuarios.refetch()}
        />
      </div>
    );
  }
  if (usuarios.isPending) return <p className="ds-page ds-text-secondary">Carregando…</p>;

  const pessoa = idValido ? usuarios.data.itens.find((u) => u.id === pessoaId) : undefined;
  if (!pessoa) {
    return (
      <div className="ds-page">
        {voltar}
        <p>Pessoa não encontrada.</p>
      </div>
    );
  }

  const nomeDoProjeto = new Map((projetos.data?.itens ?? []).map((p) => [p.id, p.nome]));
  const participacoes = (membros.data ?? []).filter((m) => m.usuarioId === pessoa.id);

  return (
    <div className="ds-page">
      {voltar}
      <PageHeader title={pessoa.nome} subtitle={pessoa.email} />

      <Card pad>
        <dl className="ds-dl">
          <dt>Situação</dt>
          <dd>
            <Tag {...ATIVO_NA_TELA[pessoa.ativo ? "true" : "false"]} />
          </dd>
          <dt>Papéis</dt>
          <dd>
            <span className="ds-tag-lista">
              {pessoa.papeis.length === 0 ? "—" : pessoa.papeis.map((p) => <Tag key={p} {...papelNaTela(p)} />)}
            </span>
          </dd>
          <dt>Nascimento</dt>
          <dd>{pessoa.nascimento ? formatarData(pessoa.nascimento) : "—"}</dd>
          <dt>Cadastro</dt>
          <dd>{formatarData(pessoa.criadoEm)}</dd>
        </dl>
      </Card>

      <section className="ds-secao" aria-label="Projetos da pessoa">
        <h2 className="ds-t3">Projetos</h2>
        {membros.error ? (
          <ErrorBanner message="Não foi possível carregar os projetos." onRetry={() => void membros.refetch()} />
        ) : participacoes.length === 0 ? (
          <p className="ds-body ds-text-secondary">Esta pessoa não está na equipe de nenhum projeto.</p>
        ) : (
          <ul className="fichas-do-dono__lista">
            {participacoes.map((m) => (
              <li key={m.projetoId}>
                <Link to={`/projetos/${m.projetoId}`} className="ds-link-btn">
                  {nomeDoProjeto.get(m.projetoId) ?? `Projeto ${m.projetoId}`}
                </Link>
                <span className="ds-caption ds-text-secondary">
                  {PAPEL_NO_PROJETO_NA_TELA[m.papelNoProjeto as keyof typeof PAPEL_NO_PROJETO_NA_TELA] ?? m.papelNoProjeto}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ds-secao" aria-label="Fichas da pessoa">
        <h2 className="ds-t3">Fichas</h2>
        <FichasDoDono alvo="pessoa" id={pessoa.id} nome={pessoa.nome} />
      </section>
    </div>
  );
}
