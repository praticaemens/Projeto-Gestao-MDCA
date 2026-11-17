import { useEffect, useRef, useState } from "react";
import { buscarAuditoria } from "../../api/financeiro.js";
import { cancelada } from "../../api/cliente.js";
import { EmptyState, ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { Button, Card, PageHeader } from "../../components/ui.jsx";
import { sp } from "../../design/tokens.js";
import "./financeiro-auditoria.css";

const TAMANHO_DA_PAGINA = 10;
const formatoData = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });

const autor = (evento) => evento.usuarioNome || (evento.usuarioId == null ? "Autor não informado" : `Usuário #${evento.usuarioId}`);
const entidade = (evento) => `${evento.entidade} #${evento.entidadeId}`;

function Horario({ iso }) {
  return <time dateTime={iso}>{formatoData.format(new Date(iso))}</time>;
}

function AvisoSemAcesso() {
  return (
    <Card>
      <RestrictedState texto="Acesso negado à auditoria financeira. Fale com quem administra o sistema." />
    </Card>
  );
}

function DetalheAuditoria({ evento, onFechar }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current.focus(); }, []);

  return (
    <Card padding={sp.s4}>
      <section aria-labelledby="auditoria-detalhe-titulo">
        <div className="financeiro-auditoria-barra">
          <h2 id="auditoria-detalhe-titulo" ref={titulo} tabIndex={-1}>Evento #{evento.id}</h2>
          <Button variant="secundario" onClick={onFechar}>Fechar detalhe</Button>
        </div>
        <dl className="financeiro-auditoria-metadados">
          <div><dt>Autor</dt><dd>{autor(evento)}</dd></div>
          <div><dt>Data e hora</dt><dd><Horario iso={evento.ocorridoEm} /></dd></div>
          <div><dt>Ação</dt><dd>{evento.acao}</dd></div>
          <div><dt>Entidade</dt><dd>{entidade(evento)}</dd></div>
        </dl>
        <div className="financeiro-auditoria-estados">
          {[["Antes", evento.antes], ["Depois", evento.depois]].map(([rotulo, dados]) => (
            <section key={rotulo} aria-label={rotulo}>
              <h3>{rotulo}</h3>
              {dados == null ? <p>Estado indisponível.</p> : <pre>{JSON.stringify(dados, null, 2)}</pre>}
            </section>
          ))}
        </div>
      </section>
    </Card>
  );
}

function ConsultaAuditoria() {
  const [consulta, setConsulta] = useState({ pagina: 1 });
  const [resultado, setResultado] = useState(null);
  const [evento, setEvento] = useState(null);
  const botaoDeOrigem = useRef(null);

  useEffect(() => {
    let ativa = true;
    buscarAuditoria(consulta.pagina, TAMANHO_DA_PAGINA).then(
      (dados) => { if (ativa) setResultado({ dados }); },
      (erro) => { if (ativa && !cancelada(erro)) setResultado({ erro }); },
    );
    return () => { ativa = false; };
  }, [consulta]);

  function carregarPagina(pagina) {
    setResultado(null);
    setEvento(null);
    setConsulta({ pagina });
  }

  useEffect(() => {
    if (!evento && botaoDeOrigem.current) {
      botaoDeOrigem.current.focus();
      botaoDeOrigem.current = null;
    }
  }, [evento]);

  if (!resultado) return <Card padding={sp.s4}><p role="status">Carregando auditoria…</p></Card>;
  if (resultado.erro?.status === 403) return <AvisoSemAcesso />;
  if (resultado.erro) return <ErrorBanner message="Não foi possível carregar a auditoria financeira." onRetry={() => carregarPagina(consulta.pagina)} />;

  const { itens, total, pagina, tamanho } = resultado.dados;
  const paginas = Math.max(1, Math.ceil(total / tamanho));

  return (
    <>
      <div hidden={evento !== null}>
        <Card>
          <div className="financeiro-auditoria-barra financeiro-auditoria-total"><span>Total de eventos: {total}</span></div>
          {total === 0 ? <EmptyState title="Nenhum evento de auditoria financeira." /> : (
            <div className="financeiro-auditoria-tabela">
              <table aria-label="Eventos da auditoria financeira">
                <thead>
                  <tr>
                    {["Data e hora", "Autor", "Ação", "Entidade", "Detalhe"].map((coluna) => <th key={coluna} scope="col">{coluna}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {itens.map((item) => (
                    <tr key={item.id}>
                      <td><Horario iso={item.ocorridoEm} /></td>
                      <td>{autor(item)}</td>
                      <td>{item.acao}</td>
                      <td>{entidade(item)}</td>
                      <td>
                        <Button variant="secundario" small onClick={(e) => {
                          botaoDeOrigem.current = e.currentTarget;
                          setEvento(item);
                        }}>Ver evento #{item.id}</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <nav aria-label="Paginação da auditoria" className="financeiro-auditoria-barra financeiro-auditoria-paginacao">
            <Button variant="secundario" disabled={pagina <= 1} onClick={() => carregarPagina(pagina - 1)}>Anterior</Button>
            <span role="status">Página {pagina} de {paginas}</span>
            <Button variant="secundario" disabled={pagina >= paginas} onClick={() => carregarPagina(pagina + 1)}>Próxima</Button>
          </nav>
        </Card>
      </div>
      {evento && <DetalheAuditoria evento={evento} onFechar={() => setEvento(null)} />}
    </>
  );
}

export function AuditoriaScreen({ permitido }) {
  return (
    <div className="financeiro-auditoria">
      <PageHeader title="Auditoria" />
      {permitido ? <ConsultaAuditoria /> : <AvisoSemAcesso />}
    </div>
  );
}
