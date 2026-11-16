import { Link } from "react-router-dom";
import { Card } from "@/components/ui";
import { useEventos } from "@/api/eventos";
import { useProjetos } from "@/api/projetos";
import { formatarData } from "@/types/formatar";
import { hojeIso } from "@/pages/calendario/modelo";

const QUANTOS = 5;

/** Próximos eventos, de hoje em diante. O backend já limita aos projetos que a pessoa enxerga. */
export function EventosFuturos({ habilitado }: { habilitado: boolean }) {
  const hoje = hojeIso();
  const eventos = useEventos({ de: hoje }, habilitado);
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const nomeDoProjeto = new Map((projetos.data?.itens ?? []).map((p) => [p.id, p.nome]));

  // Confere de novo no cliente: o que vier de ontem não é "futuro".
  const proximos = (eventos.data ?? [])
    .filter((e) => e.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)
    .slice(0, QUANTOS);

  return (
    <Card pad>
      <h2 className="ds-t3">Eventos futuros</h2>
      {!habilitado ? (
        <p className="ds-text-secondary">Seu perfil não acessa o calendário.</p>
      ) : eventos.error ? (
        <p className="ds-text-secondary" role="alert">
          Não foi possível carregar os eventos.
        </p>
      ) : eventos.isPending ? (
        <p className="ds-text-secondary">Carregando…</p>
      ) : proximos.length === 0 ? (
        <p className="ds-text-secondary">Nenhum evento marcado daqui para frente.</p>
      ) : (
        <ul className="ds-eventos-futuros">
          {proximos.map((e) => (
            <li key={e.id} className="ds-eventos-futuros__item">
              <span className="ds-eventos-futuros__data">{formatarData(e.data)}</span>
              <span className="ds-body">{e.titulo}</span>
              <span className="ds-text-secondary">{nomeDoProjeto.get(e.projetoId) ?? "—"}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="ds-body">
        <Link to="/calendario">Abrir calendário</Link>
      </p>
    </Card>
  );
}
