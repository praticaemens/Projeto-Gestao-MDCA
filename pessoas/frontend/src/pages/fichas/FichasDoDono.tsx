import { Link } from "react-router-dom";
import { ErrorBanner, Icon } from "@/components/ui";
import { useFichas } from "@/api/fichas";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import { formatarData } from "@/types/formatar";
import { modelosDisponiveis } from "./disponiveis";
import { modeloPorChave, type AlvoDeFicha } from "./modelos";

/**
 * Fichas de UM dono (criança, pessoa ou projeto), para o perfil e a página do
 * projeto. Só metadado: o conteúdo abre em `/fichas?ver=<id>`, que é leitura.
 * O backend decide o que cada pessoa recebe em `GET /fichas`; aqui só se
 * filtra o que ele devolveu. Ficha é imutável: não há editar nem excluir.
 *
 * Ids de criança, de pessoa e de projeto têm numerações diferentes, por isso o
 * filtro sempre confere o `alvo` do modelo antes do id.
 */
export function FichasDoDono({ alvo, id, nome }: { alvo: AlvoDeFicha; id: number; nome: string }) {
  const { usuario } = useSessao();
  const fichas = useFichas();
  const parametro = alvo; // crianca | pessoa | projeto, o mesmo nome do filtro em /fichas

  const doDono = (fichas.data ?? []).filter((f) => {
    if (modeloPorChave(f.modelo)?.alvo !== alvo) return false;
    return alvo === "projeto" ? f.projetoId === id : f.alvos.includes(id);
  });
  const podePreencher = modelosDisponiveis(usuario?.permissoes).filter((m) => m.alvo === alvo);

  const semPermissao = fichas.error instanceof ErroDaApi && fichas.error.semPermissao;

  return (
    <section className="fichas-do-dono" aria-label={`Fichas de ${nome}`}>
      {fichas.error ? (
        <ErrorBanner
          message={semPermissao ? "Você não tem acesso às fichas." : "Não foi possível carregar as fichas."}
          onRetry={semPermissao ? undefined : () => void fichas.refetch()}
        />
      ) : fichas.isPending ? (
        <p className="ds-body ds-text-secondary">Carregando fichas…</p>
      ) : doDono.length === 0 ? (
        <p className="ds-body ds-text-secondary">Nenhuma ficha que você possa ver.</p>
      ) : (
        <ul className="fichas-do-dono__lista">
          {doDono.map((f) => (
            <li key={f.id}>
              <span>{modeloPorChave(f.modelo)?.titulo ?? f.modelo}</span>
              <span className="ds-caption ds-text-secondary">{formatarData(f.criadoEm)}</span>
              <Link to={`/fichas?ver=${f.id}`} className="ds-link-btn">
                Abrir
              </Link>
            </li>
          ))}
        </ul>
      )}
      {podePreencher.length > 0 && (
        <div className="fichas-do-dono__acoes">
          {podePreencher.map((m) => (
            <Link
              key={m.chave}
              to={`/fichas?novo=${m.chave}&${parametro}=${id}`}
              className="ds-btn ds-btn--secondary ds-btn--small"
            >
              <Icon name="plus" size={14} /> {`Preencher ${m.titulo}`}
            </Link>
          ))}
        </div>
      )}
      <Link to={`/fichas?${parametro}=${id}`} className="ds-link-btn">
        Ver todas as fichas de {nome}
      </Link>
    </section>
  );
}
