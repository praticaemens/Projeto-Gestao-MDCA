import { useEffect, useRef, useState } from "react";
import { Download, Printer } from "lucide-react";
import { buscarAuditoria, listarTodaAuditoria } from "../../api/financeiro.js";
import { cancelada } from "../../api/cliente.js";
import { exportCSV } from "../../lib/csv.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { EmptyState, ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { Button, Card, PageHeader } from "../../components/ui.jsx";
import { sp } from "../../design/tokens.js";
import "./financeiro-auditoria.css";

const TAMANHO_DA_PAGINA = 10;
const formatoData = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });

const autor = (evento) => evento.usuarioNome || (evento.usuarioId == null ? "Autor não informado" : `Usuário #${evento.usuarioId}`);
const entidade = (evento) => `${evento.entidade} #${evento.entidadeId}`;
const nomesEntidade = { lancamento: "Lançamento", conta_financeira: "Conta financeira", categoria: "Categoria", comprovante: "Comprovante", item: "Item", usuario_papel: "Acesso" };
const nomesAcao = {
  criar: ["Criado", "criar"], editar: ["Editado", "editar"], excluir: ["Excluído", "excluir"],
  restaurar: ["Restaurado", "restaurar"], baixar: ["Baixa registrada", "editar"],
  anexar_comprovante: ["Comprovante anexado", "criar"], remover_comprovante: ["Comprovante removido", "excluir"],
  conceder_acesso: ["Acesso concedido", "criar"], revogar_acesso: ["Acesso revogado", "excluir"],
  inativar: ["Inativado", "editar"], remover: ["Removido", "excluir"],
};
const nomesCampo = {
  tipo: "Tipo", valor: "Valor", data: "Data", vencimento: "Vencimento", descricao: "Descrição",
  categoria_id: "Categoria", status: "Situação", projeto_id: "Projeto", ciclo_id: "Ciclo",
  conta_financeira_id: "Conta financeira", fonte_recurso: "Fonte de recursos", forma_pagamento: "Forma de pagamento",
  contato_nome: "Contato", contato_documento: "Documento do contato", doador_anonimo: "Doador anônimo",
  observacoes: "Observações", nf_pendente: "Nota fiscal pendente", excluido_em: "Excluído em",
  comprovante: "Comprovante", nome: "Nome", ativa: "Ativa", quantidade: "Quantidade", valor_unitario: "Valor unitário",
  data_aquisicao: "Data de aquisição", numero_patrimonio: "Número de patrimônio", localizacao: "Localização",
  responsavel_id: "Responsável", valor_residual: "Valor residual", taxa_depreciacao_anual: "Taxa de depreciação anual",
  vida_util_meses: "Vida útil (meses)", data_baixa: "Data da baixa", tipo_baixa: "Tipo da baixa", motivo_baixa: "Motivo da baixa",
  observacao_baixa: "Observação da baixa", tipo_doador: "Classificação do doador",
};
const camposMonetarios = new Set(["valor", "valor_unitario", "valor_residual"]);
const camposData = new Set(["data", "vencimento", "data_aquisicao", "data_baixa"]);
const rotuloCampo = (campo) => nomesCampo[campo] || campo.replaceAll("_", " ").replace(/^\p{L}/u, (letra) => letra.toLocaleUpperCase("pt-BR"));
function valorAuditoria(campo, valor) {
  if (valor == null) return "—";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (camposMonetarios.has(campo) && Number.isFinite(Number(valor))) {
    return fmtBRL(Number(valor));
  }
  if (camposData.has(campo) && /^\d{4}-\d{2}-\d{2}$/.test(String(valor))) {
    const [ano, mes, dia] = String(valor).split("-");
    return `${dia}/${mes}/${ano}`;
  }
  return typeof valor === "object" ? JSON.stringify(valor) : String(valor);
}

function Horario({ iso }) {
  return <time dateTime={iso}>{formatoData.format(new Date(iso))}</time>;
}

function Acao({ valor }) {
  const [texto, estilo] = nomesAcao[valor] || [valor.replaceAll("_", " "), "editar"];
  return <span className={`financeiro-auditoria-acao ${estilo}`}>{texto}</span>;
}

function AvisoSemAcesso() {
  return (
    <Card>
      <RestrictedState texto="Acesso negado à auditoria financeira. Fale com quem administra o sistema." />
    </Card>
  );
}

function resumoAlteracoes(evento) {
  const antes = evento.antes || {};
  const depois = evento.depois || {};
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(depois)])];
  if (!campos.length) return "—";
  return campos
    .map((campo) => `${rotuloCampo(campo)}: ${valorAuditoria(campo, antes[campo])} -> ${valorAuditoria(campo, depois[campo])}`)
    .join(" | ");
}

const COLUNAS_CSV = [
  { key: "id", label: "ID" },
  { key: "ocorridoEm", label: "Data e hora", csv: (e) => formatoData.format(new Date(e.ocorridoEm)) },
  { key: "autor", label: "Autor", csv: (e) => autor(e) },
  { key: "acao", label: "Ação", csv: (e) => nomesAcao[e.acao]?.[0] || e.acao.replaceAll("_", " ") },
  { key: "entidade", label: "Entidade", csv: (e) => nomesEntidade[e.entidade] || e.entidade },
  { key: "registro", label: "Registro", csv: (e) => entidade(e) },
  { key: "alteracoes", label: "Alterações", csv: (e) => resumoAlteracoes(e) },
];

function DetalheAuditoria({ evento, onFechar }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current.focus(); }, []);
  const antes = evento.antes || {};
  const depois = evento.depois || {};
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(depois)])];

  return (
    <Card padding={sp.s4}>
      <section aria-label={`Evento #${evento.id}`}>
        <div className="financeiro-auditoria-barra">
          <div className="financeiro-auditoria-detalhe-titulo">
            <span className="financeiro-auditoria-identificador">Evento #{evento.id}</span>
            <h2 id="auditoria-detalhe-titulo" ref={titulo} tabIndex={-1}>{nomesAcao[evento.acao]?.[0] || evento.acao.replaceAll("_", " ")} · {nomesEntidade[evento.entidade] || evento.entidade}</h2>
          </div>
          <div className="financeiro-auditoria-detalhe-acoes">
            <Button variant="secundario" onClick={onFechar}>Fechar detalhe</Button>
          </div>
        </div>
        <dl className="financeiro-auditoria-metadados">
          <div><dt>Autor</dt><dd>{autor(evento)}</dd></div>
          <div><dt>Data e hora</dt><dd><Horario iso={evento.ocorridoEm} /></dd></div>
          <div><dt>Ação</dt><dd><Acao valor={evento.acao} /></dd></div>
          <div><dt>Registro</dt><dd>{entidade(evento)}</dd></div>
        </dl>
        <section className="financeiro-auditoria-alteracoes" aria-label="Alterações registradas">
          <h3>Alterações registradas</h3>
          {campos.length === 0 ? <p>Os valores deste evento não estão disponíveis.</p> : (
            <div className="financeiro-auditoria-diferencas">
              <table aria-label="Valores anteriores e posteriores">
                <thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Depois</th></tr></thead>
                <tbody>{campos.map((campo) => (
                  <tr key={campo}>
                    <th scope="row">{rotuloCampo(campo)}</th>
                    <td><span className="financeiro-auditoria-valor antes">{valorAuditoria(campo, antes[campo])}</span></td>
                    <td><span className="financeiro-auditoria-valor depois">{valorAuditoria(campo, depois[campo])}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </Card>
  );
}

function ConsultaAuditoria() {
  const [consulta, setConsulta] = useState({ pagina: 1 });
  const [resultado, setResultado] = useState(null);
  const [evento, setEvento] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [erroExportacao, setErroExportacao] = useState(null);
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

  async function exportarCsv() {
    if (exportando || !resultado?.dados?.total) return;
    setExportando(true);
    setErroExportacao(null);
    try {
      const todos = await listarTodaAuditoria();
      exportCSV(todos, COLUNAS_CSV, "auditoria-financeira.csv");
    } catch (e) {
      if (!cancelada(e)) setErroExportacao("Não foi possível exportar a auditoria financeira.");
    } finally {
      setExportando(false);
    }
  }

  const totalDisponivel = resultado?.dados?.total ?? 0;

  return (
    <>
      <PageHeader title="Auditoria" subtitle="Acompanhe alterações, lançamentos e acessos no Financeiro.">
        {resultado?.dados && (
          <div className="financeiro-auditoria-acoes-topo">
            <Button variant="secundario" icon={Download} disabled={totalDisponivel === 0 || exportando} onClick={exportarCsv}>
              {exportando ? "Exportando…" : "Exportar CSV"}
            </Button>
            <Button variant="secundario" icon={Printer} onClick={() => window.print()}>
              Imprimir
            </Button>
          </div>
        )}
      </PageHeader>
      {erroExportacao && <ErrorBanner message={erroExportacao} onRetry={exportarCsv} />}
      {!resultado && <Card padding={sp.s4}><p role="status">Carregando auditoria…</p></Card>}
      {resultado?.erro?.status === 403 && <AvisoSemAcesso />}
      {resultado?.erro && resultado.erro.status !== 403 && (
        <ErrorBanner message="Não foi possível carregar a auditoria financeira." onRetry={() => carregarPagina(consulta.pagina)} />
      )}
      {resultado?.dados && (() => {
        const { itens, total, pagina, tamanho } = resultado.dados;
        const paginas = Math.max(1, Math.ceil(total / tamanho));
        return (
          <>
            <div hidden={evento !== null}>
              <Card>
                <div className="financeiro-auditoria-barra financeiro-auditoria-total">
                  <div><strong>Total de eventos: {total.toLocaleString("pt-BR")}</strong></div>
                </div>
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
                            <td><Acao valor={item.acao} /></td>
                            <td><span className="financeiro-auditoria-entidade">{nomesEntidade[item.entidade] || item.entidade}</span><small>#{item.entidadeId}</small></td>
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
      })()}
    </>
  );
}

export function AuditoriaScreen({ permitido }) {
  return (
    <div className="financeiro-auditoria">
      {permitido ? <ConsultaAuditoria /> : (
        <>
          <PageHeader title="Auditoria" subtitle="Acompanhe alterações, lançamentos e acessos no Financeiro." />
          <AvisoSemAcesso />
        </>
      )}
    </div>
  );
}
