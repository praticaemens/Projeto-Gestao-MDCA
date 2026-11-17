import { Icon, Tag, STATUS_DE_CICLO } from "@/components/ui";
import { TIPO_NA_TELA, type Ciclo, type Projeto } from "@/types/projeto";
import { formatarData } from "@/types/formatar";

/**
 * Cartão de projeto do Painel (portado do `ProjectCard` do protótipo).
 * Sem imagem de capa, contagem de crianças nem próximo evento: o backend
 * ainda não tem esses dados, e o cartão não os inventa (specs 004, 005, 009).
 */
export function ProjetoCard({
  projeto,
  ciclo,
  eixo,
  aoAbrir,
}: {
  projeto: Projeto;
  /** Ciclo mais relevante do projeto, escolhido pela tela. */
  ciclo?: Ciclo;
  eixo?: string;
  aoAbrir: () => void;
}) {
  const capa = projeto.ativo ? projeto.tipo : "inativo";
  return (
    <button type="button" className="ds-projeto-card" onClick={aoAbrir}>
      <div className={`ds-projeto-card__capa ds-projeto-card__capa--${capa}`}>
        <Icon name="folder" size={22} />
      </div>
      <div className="ds-projeto-card__corpo">
        <span className="ds-projeto-card__nome">{projeto.nome}</span>
        <span className="ds-tag-lista">
          <Tag tone="neutral" label={TIPO_NA_TELA[projeto.tipo]} />
          {!projeto.ativo && <Tag tone="neutral" label="Inativo" />}
          {ciclo && <Tag {...STATUS_DE_CICLO[ciclo.status]} />}
        </span>
        {eixo && <span className="ds-projeto-card__linha">Eixo: {eixo}</span>}
        <span className="ds-projeto-card__linha">
          <Icon name="calendar" size={14} />
          {ciclo
            ? `${ciclo.ano} · ${formatarData(ciclo.dataInicio)} a ${formatarData(ciclo.dataFim)} · ${ciclo.vagas} vagas`
            : "Nenhum ciclo cadastrado"}
        </span>
      </div>
    </button>
  );
}
