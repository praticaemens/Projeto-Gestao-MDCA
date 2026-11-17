import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ATIVO_NA_TELA, Button, Card, ErrorBanner, Icon, PageHeader, Tag } from "@/components/ui";
import { useCriancas } from "@/api/criancas";
import { useProjetos } from "@/api/projetos";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import { formatarData } from "@/types/formatar";
import { FichasDoDono } from "@/pages/fichas/FichasDoDono";
import { ModalDeAcao, type AcaoEmCrianca } from "./CriancaModais";
import { idadeEmAnos, iniciais, nomeDoProjeto } from "./util";

/**
 * Perfil da criança. Não existe `GET /criancas/{id}`: a criança sai da lista
 * (com inativas, para o perfil de uma desativada continuar abrindo).
 */
export default function CriancaPerfilPage() {
  const { id } = useParams();
  const idValido = id !== undefined && /^\d+$/.test(id);
  const criancaId = idValido ? Number(id) : undefined;
  const criancas = useCriancas(true);
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const { usuario } = useSessao();
  const podeGerir = Boolean(usuario?.permissoes?.gerir);
  const [acao, setAcao] = useState<AcaoEmCrianca | null>(null);

  const voltar = (
    <Link to="/criancas" className="ds-link-btn">
      <Icon name="arrow-left" size={14} /> Voltar para crianças
    </Link>
  );

  if (!idValido) {
    return (
      <div className="ds-page">
        {voltar}
        <p>Identificador de criança inválido.</p>
      </div>
    );
  }
  if (criancas.error) {
    const semPermissao = criancas.error instanceof ErroDaApi && criancas.error.semPermissao;
    return (
      <div className="ds-page">
        {voltar}
        <ErrorBanner
          message={semPermissao ? "Você não tem acesso a esta criança." : "Não foi possível carregar a criança."}
          onRetry={semPermissao ? undefined : () => void criancas.refetch()}
        />
      </div>
    );
  }
  if (criancas.isPending) return <p className="ds-page ds-text-secondary">Carregando…</p>;

  const crianca = criancas.data.find((c) => c.id === criancaId);
  if (!crianca) {
    return (
      <div className="ds-page">
        {voltar}
        <p>Criança não encontrada.</p>
      </div>
    );
  }

  const idade = idadeEmAnos(crianca.nascimento);
  const lista = projetos.data?.itens ?? [];

  return (
    <div className="ds-page">
      {voltar}
      <PageHeader title={crianca.nome} subtitle={<Tag {...ATIVO_NA_TELA[crianca.ativo ? "true" : "false"]} />}>
        {podeGerir && (
          <>
            <Button variant="secundario" icon="pencil" onClick={() => setAcao("editar")}>
              Editar
            </Button>
            {crianca.ativo ? (
              <>
                <Button variant="secundario" icon="folder" onClick={() => setAcao("projeto")}>
                  Mudar projeto
                </Button>
                <Button variant="secundario" icon="power" onClick={() => setAcao("desativar")}>
                  Desativar
                </Button>
              </>
            ) : (
              <Button icon="undo" onClick={() => setAcao("reativar")}>
                Reativar
              </Button>
            )}
          </>
        )}
      </PageHeader>

      <Card>
        <div className="ds-perfil-crianca">
          <div className="ds-avatar-crianca" aria-hidden="true">
            {iniciais(crianca.nome)}
          </div>
          <dl className="ds-dl">
            <dt>Nascimento</dt>
            <dd>
              {formatarData(crianca.nascimento)}
              {idade !== null && ` (${idade} anos)`}
            </dd>
            <dt>Responsável</dt>
            <dd>{crianca.responsavel}</dd>
            <dt>Projeto</dt>
            <dd>{nomeDoProjeto(crianca, lista)}</dd>
            <dt>Situação</dt>
            <dd>{crianca.ativo ? "Ativa" : "Inativa"}</dd>
          </dl>
        </div>
      </Card>

      <Card>
        <section className="ds-perfil-crianca__fichas">
          <h2 className="ds-t2">Fichas</h2>
          <p className="ds-body ds-text-secondary">Fichas de acompanhamento desta criança.</p>
          <FichasDoDono alvo="crianca" id={crianca.id} nome={crianca.nome} />
        </section>
      </Card>

      {acao && <ModalDeAcao acao={acao} crianca={crianca} projetos={lista} onFechar={() => setAcao(null)} />}
    </div>
  );
}
