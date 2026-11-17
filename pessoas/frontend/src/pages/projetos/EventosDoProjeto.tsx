import { Link } from "react-router-dom";
import { DataTable, ErrorBanner, type Coluna } from "@/components/ui";
import { useEventos } from "@/api/eventos";
import type { Evento } from "@/types/evento";
import { formatarData } from "@/types/formatar";

/** AAAA-MM-DD de hoje, no fuso do navegador. */
function hoje(): string {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** Seção "Próximos eventos". Criar e ver tudo acontece no calendário, que lê `?projeto=`. */
export function EventosDoProjeto({
  projetoId,
  podeGerir,
}: {
  projetoId: number;
  podeGerir: boolean;
}) {
  const eventos = useEventos({ de: hoje() });
  const doProjeto = (eventos.data ?? [])
    .filter((e) => e.projetoId === projetoId)
    .sort((a, b) => a.data.localeCompare(b.data));

  const colunas: Coluna<Evento>[] = [
    { key: "data", label: "Data", render: (e) => formatarData(e.data), sortValue: (e) => e.data },
    { key: "titulo", label: "Evento" },
  ];

  return (
    <section className="ds-secao" aria-labelledby="projeto-eventos">
      <div className="ds-secao__cabecalho">
        <h2 id="projeto-eventos" className="ds-t3">
          Próximos eventos
        </h2>
        <div className="ds-secao__acoes">
          <Link to={`/calendario?projeto=${projetoId}`} className="ds-link-btn">
            Ver no calendário
          </Link>
          {podeGerir && (
            <Link
              to={`/calendario?projeto=${projetoId}&novo=1`}
              className="ds-btn ds-btn--primary ds-btn--small"
            >
              Novo evento
            </Link>
          )}
        </div>
      </div>
      {eventos.error ? (
        <ErrorBanner
          message="Não foi possível carregar os eventos."
          onRetry={() => void eventos.refetch()}
        />
      ) : (
        <DataTable
          urlNs="eventos-projeto"
          rows={doProjeto}
          getId={(e) => e.id}
          loading={eventos.isPending}
          columns={colunas}
          searchPlaceholder="Buscar evento"
          emptyPrimeiro="Nenhum evento marcado para este projeto."
          footerLabel="eventos"
        />
      )}
    </section>
  );
}
