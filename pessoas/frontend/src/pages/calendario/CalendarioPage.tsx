import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Card, ErrorBanner, Icon, IconButton, Modal, PageHeader, RestrictedState, Tag } from "@/components/ui";
import { useCancelarEvento, useCriarEvento, useEventos, useReativarEvento } from "@/api/eventos";
import { useProjetos } from "@/api/projetos";
import { useCriancas } from "@/api/criancas";
import { useUsuarios } from "@/api/usuarios";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import { formatarData } from "@/types/formatar";
import type { Evento, NovoEvento } from "@/types/evento";
import type { Usuario } from "@/types/usuario";
import { NovoEventoModal } from "./NovoEventoModal";
import {
  CAMADA_ANIV_CRIANCAS,
  CAMADA_ANIV_EQUIPE,
  aniversariosDaEquipe,
  aniversariosDeCriancas,
  camadaDoProjeto,
  celulasDoMes,
  hojeIso,
  isoDe,
  itemDeEvento,
  type ItemDoCalendario,
  type TipoDeItem,
} from "./modelo";

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ROTULO_DO_TIPO: Record<TipoDeItem, string> = {
  evento: "Evento",
  aniversarioCrianca: "Aniversário de criança",
  aniversarioEquipe: "Aniversário da equipe",
};

function mensagemDeErro(e: unknown): string {
  if (e instanceof ErroDaApi && e.semPermissao) {
    return "Só a coordenação ou a equipe do projeto mexe nos eventos dele.";
  }
  return e instanceof Error ? e.message : "Algo deu errado. Tente de novo.";
}

export default function CalendarioPage() {
  const { usuario } = useSessao();
  const [params, setParams] = useSearchParams();
  const filtroProjeto = Number(params.get("projeto")) || undefined;

  const [referencia, setReferencia] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selecionado, setSelecionado] = useState(hojeIso);
  // Camadas desligadas. Aniversários começam desligados (dado de menor, decisão do produto).
  const [ocultas, setOcultas] = useState<Set<string>>(() => new Set([CAMADA_ANIV_CRIANCAS, CAMADA_ANIV_EQUIPE]));
  const [modalAberto, setModalAberto] = useState(params.get("novo") === "1");
  const [aCancelar, setACancelar] = useState<Evento | null>(null);
  const [desfazer, setDesfazer] = useState<Evento | null>(null);
  const [erroDeAcao, setErroDeAcao] = useState<string>();

  const celulas = useMemo(() => celulasDoMes(referencia), [referencia]);
  const de = isoDe(celulas[0]!);
  const ate = isoDe(celulas[41]!);

  const eventos = useEventos({ de, ate });
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const criancas = useCriancas();
  const podeVerEquipe = usuario?.permissoes?.verEquipe === true;
  const equipe = useUsuarios({ pagina: 1, tamanho: 100 }, podeVerEquipe);

  const criar = useCriarEvento();
  const cancelar = useCancelarEvento();
  const reativar = useReativarEvento();

  const nomeDoProjeto = useMemo(
    () => new Map((projetos.data?.itens ?? []).map((p) => [p.id, p.nome])),
    [projetos.data],
  );
  const projetosAtivos = (projetos.data?.itens ?? []).filter((p) => p.ativo);

  const porDia = useMemo(() => {
    const anos = [...new Set([celulas[0]!.getFullYear(), celulas[41]!.getFullYear()])];
    const itens: ItemDoCalendario[] = [
      ...(eventos.data ?? []).map(itemDeEvento),
      ...aniversariosDeCriancas(criancas.data ?? [], anos),
      ...(podeVerEquipe
        ? aniversariosDaEquipe((equipe.data?.itens ?? []) as (Usuario & { nascimento?: string | null })[], anos)
        : []),
    ];
    const mapa = new Map<string, ItemDoCalendario[]>();
    for (const item of itens) {
      if (ocultas.has(item.camada)) continue;
      if (filtroProjeto !== undefined && item.projetoId !== filtroProjeto) continue;
      mapa.set(item.data, [...(mapa.get(item.data) ?? []), item]);
    }
    return mapa;
  }, [celulas, eventos.data, criancas.data, equipe.data, podeVerEquipe, ocultas, filtroProjeto]);

  const hoje = hojeIso();
  const doDia = porDia.get(selecionado) ?? [];
  const mesPorExtenso = referencia.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  // Só a primeira letra maiúscula ("Novembro de 2026"); `text-transform: capitalize` poria "De".
  const tituloDoMes = mesPorExtenso.charAt(0).toLocaleUpperCase("pt-BR") + mesPorExtenso.slice(1);

  const mover = (n: number) => setReferencia((r) => new Date(r.getFullYear(), r.getMonth() + n, 1));
  const alternar = (chave: string) =>
    setOcultas((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });

  function abrirModal() {
    setErroDeAcao(undefined);
    criar.reset();
    setModalAberto(true);
  }
  function fecharModal() {
    setModalAberto(false);
    if (params.has("novo")) {
      const novo = new URLSearchParams(params);
      novo.delete("novo");
      setParams(novo, { replace: true });
    }
  }
  function limparProjeto() {
    const novo = new URLSearchParams(params);
    novo.delete("projeto");
    setParams(novo, { replace: true });
  }

  function aoCriar(dados: NovoEvento) {
    criar.mutate(dados, {
      onSuccess: (e) => {
        setSelecionado(e.data);
        const [a, m] = e.data.split("-").map(Number) as [number, number];
        setReferencia(new Date(a, m - 1, 1));
        fecharModal();
      },
    });
  }

  function confirmarCancelamento() {
    if (!aCancelar) return;
    const alvo = aCancelar;
    setErroDeAcao(undefined);
    cancelar.mutate(alvo.id, {
      onSuccess: () => {
        setDesfazer(alvo);
        setACancelar(null);
      },
      onError: (e) => {
        setErroDeAcao(mensagemDeErro(e));
        setACancelar(null);
      },
    });
  }

  function desfazerCancelamento() {
    if (!desfazer) return;
    reativar.mutate(desfazer.id, {
      onSuccess: () => setDesfazer(null),
      onError: (e) => setErroDeAcao(mensagemDeErro(e)),
    });
  }

  const semPermissao = eventos.error instanceof ErroDaApi && eventos.error.semPermissao;

  return (
    <div className="ds-page">
      <PageHeader title="Calendário" subtitle="Eventos dos projetos.">
        <Button icon="calendar-plus" onClick={abrirModal}>
          Novo evento
        </Button>
      </PageHeader>

      {filtroProjeto !== undefined && (
        <div className="ds-cal-filtro">
          <Tag tone="info">Projeto: {nomeDoProjeto.get(filtroProjeto) ?? `#${filtroProjeto}`}</Tag>
          <button type="button" className="ds-link-btn" onClick={limparProjeto}>
            Ver todos os projetos
          </button>
        </div>
      )}

      {erroDeAcao && <ErrorBanner message={erroDeAcao} />}
      {desfazer && (
        <div className="ds-cal-aviso" role="status">
          <span>Evento “{desfazer.titulo}” cancelado.</span>
          <Button small variant="terciario" icon="arrow-counter" onClick={desfazerCancelamento} disabled={reativar.isPending}>
            Desfazer
          </Button>
        </div>
      )}

      {semPermissao ? (
        <RestrictedState texto="Seu perfil não tem acesso ao calendário." />
      ) : eventos.error ? (
        <ErrorBanner message="Não foi possível carregar os eventos." onRetry={() => void eventos.refetch()} />
      ) : (
        <div className="ds-cal-layout">
          <div className="ds-cal-principal">
            <div className="ds-cal-barra">
              <IconButton icon="chevron-left" label="Mês anterior" onClick={() => mover(-1)} />
              <IconButton icon="chevron-right" label="Próximo mês" onClick={() => mover(1)} />
              <h2 className="ds-t2 ds-cal-mes">{tituloDoMes}</h2>
              <Button
                small
                variant="secundario"
                onClick={() => {
                  const d = new Date();
                  setReferencia(new Date(d.getFullYear(), d.getMonth(), 1));
                  setSelecionado(hoje);
                }}
              >
                Hoje
              </Button>
            </div>

            <div className="ds-cal-grade" role="grid" aria-label={`Calendário de ${tituloDoMes}`}>
              {DIAS_DA_SEMANA.map((d) => (
                <div key={d} className="ds-cal-cab" role="columnheader">
                  {d}
                </div>
              ))}
              {celulas.map((d) => {
                const iso = isoDe(d);
                const lista = porDia.get(iso) ?? [];
                const classes = [
                  "ds-cal-dia",
                  d.getMonth() !== referencia.getMonth() && "ds-cal-dia--fora",
                  iso === selecionado && "ds-cal-dia--sel",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={iso}
                    type="button"
                    role="gridcell"
                    className={classes}
                    aria-pressed={iso === selecionado}
                    aria-label={`${formatarData(iso)}, ${lista.length} ${lista.length === 1 ? "item" : "itens"}`}
                    onClick={() => setSelecionado(iso)}
                  >
                    <span className={iso === hoje ? "ds-cal-num ds-cal-num--hoje" : "ds-cal-num"}>{d.getDate()}</span>
                    {lista.slice(0, 2).map((i) => (
                      <span key={i.chave} className={`ds-cal-chip ds-cal-chip--${i.tipo}`}>
                        {i.tipo !== "evento" && <Icon name="calendar" size={11} />}
                        <span className="ds-cal-chip__txt">{i.rotulo}</span>
                      </span>
                    ))}
                    {lista.length > 2 && <span className="ds-cal-mais">+{lista.length - 2} mais</span>}
                  </button>
                );
              })}
            </div>

            <Card pad>
              <h3 className="ds-t3">{formatarData(selecionado)}</h3>
              {eventos.isPending ? (
                <p className="ds-text-secondary">Carregando…</p>
              ) : doDia.length === 0 ? (
                <p className="ds-text-secondary">Nenhum evento neste dia.</p>
              ) : (
                <ul className="ds-cal-detalhes">
                  {doDia.map((i) => (
                    <li key={i.chave} className="ds-cal-detalhe">
                      <span className={`ds-cal-etiqueta ds-cal-chip--${i.tipo}`}>{ROTULO_DO_TIPO[i.tipo]}</span>
                      <span className="ds-body">{i.rotulo}</span>
                      {i.evento && (
                        <span className="ds-text-secondary ds-cal-projeto">
                          {nomeDoProjeto.get(i.evento.projetoId) ?? "—"}
                        </span>
                      )}
                      {i.evento && (
                        <Button
                          small
                          variant="terciario"
                          icon="x-circle"
                          onClick={() => {
                            setErroDeAcao(undefined);
                            setACancelar(i.evento!);
                          }}
                        >
                          Cancelar evento
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <aside aria-label="Camadas do calendário" className="ds-cal-camadas">
            <Card pad>
              <h3 className="ds-t3">Exibir no calendário</h3>
              <p className="ds-cal-grupo">Projetos</p>
              {projetosAtivos.length === 0 && <p className="ds-text-secondary">Nenhum projeto disponível.</p>}
              {projetosAtivos.map((p) => (
                <label key={p.id} className="ds-cal-camada">
                  <input
                    type="checkbox"
                    checked={!ocultas.has(camadaDoProjeto(p.id))}
                    onChange={() => alternar(camadaDoProjeto(p.id))}
                  />
                  {p.nome}
                </label>
              ))}
              <p className="ds-cal-grupo">Aniversários</p>
              <label className="ds-cal-camada">
                <input
                  type="checkbox"
                  checked={!ocultas.has(CAMADA_ANIV_CRIANCAS)}
                  onChange={() => alternar(CAMADA_ANIV_CRIANCAS)}
                />
                Aniversários de crianças
              </label>
              {podeVerEquipe && (
                <label className="ds-cal-camada">
                  <input
                    type="checkbox"
                    checked={!ocultas.has(CAMADA_ANIV_EQUIPE)}
                    onChange={() => alternar(CAMADA_ANIV_EQUIPE)}
                  />
                  Aniversários da equipe
                </label>
              )}
              <p className="ds-text-secondary ds-cal-nota">
                Aniversário de criança mostra só o primeiro nome, dia e mês.
              </p>
            </Card>
          </aside>
        </div>
      )}

      {modalAberto && projetos.data && (
        <NovoEventoModal
          projetos={projetosAtivos}
          dataInicial={selecionado}
          projetoInicial={filtroProjeto}
          enviando={criar.isPending}
          erro={criar.error ? mensagemDeErro(criar.error) : undefined}
          aoCancelar={fecharModal}
          aoCriar={aoCriar}
        />
      )}

      {aCancelar && (
        <Modal
          title="Cancelar evento"
          message={`“${aCancelar.titulo}” sai do calendário. Dá para desfazer logo depois.`}
          confirmLabel="Cancelar evento"
          cancelLabel="Voltar"
          onCancel={() => setACancelar(null)}
          onConfirm={confirmarCancelamento}
          confirmDisabled={cancelar.isPending}
        />
      )}
    </div>
  );
}
