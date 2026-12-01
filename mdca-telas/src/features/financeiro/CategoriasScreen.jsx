import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { cancelada, mensagemDeErro } from "../../api/cliente.js";
import { listarCategorias } from "../../api/financeiro.js";
import { DataTable } from "../../components/DataTable.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { col, sp, type } from "../../design/tokens.js";
import "./financeiro-categorias.css";

const TIPOS = { entrada: "Entrada", saida: "Saída", item: "Item (inventário)" };
const nomeRepetido = (erro) => erro?.status === 409 && erro.codigo === "nome_repetido";

function FormularioCategoria({ acao, categoria, erro, gravando, onCancelar, onGravar, onEditarNome }) {
  const [nome, setNome] = useState(categoria?.nome ?? "");
  const [tipo, setTipo] = useState("saida");
  const erroNomeId = useId();
  const criando = acao === "criar";
  const inativando = acao === "inativar";
  const conflito = nomeRepetido(erro);

  function confirmar() {
    if (inativando) onGravar({ ativa: false });
    else onGravar(criando ? { nome, tipo } : { nome });
  }

  return (
    <Modal
      title={inativando ? "Inativar categoria" : criando ? "Nova categoria" : "Renomear categoria"}
      message={inativando ? `Inativar “${categoria.nome}”? Os lançamentos existentes manterão esta categoria.` : undefined}
      confirmLabel={gravando ? "Salvando…" : inativando ? "Inativar" : "Salvar categoria"}
      variant={inativando ? "destrutivo" : "primario"}
      confirmDisabled={gravando || (!inativando && !nome.trim())}
      onCancel={onCancelar}
      onConfirm={confirmar}
    >
      {erro && !conflito && (
        <p role="alert" style={{ ...type.corpo, color: col.danger, margin: 0 }}>{mensagemDeErro(erro)}</p>
      )}
      {!inativando && (
        <Field label="Nome" error={conflito && <span id={erroNomeId} role="alert">{mensagemDeErro(erro)}</span>}>
          <input
            autoFocus aria-label="Nome" aria-invalid={!!conflito} aria-describedby={conflito ? erroNomeId : undefined}
            className="mdca-focus" style={inputStyle(!!conflito)} value={nome} maxLength={80} disabled={gravando}
            onChange={(e) => { setNome(e.target.value); if (conflito) onEditarNome(); }}
          />
        </Field>
      )}
      {criando && (
        <Field label="Tipo">
          <select aria-label="Tipo" className="mdca-focus" style={inputStyle(false)} value={tipo} disabled={gravando} onChange={(e) => setTipo(e.target.value)}>
            {Object.entries(TIPOS).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
          </select>
        </Field>
      )}
    </Modal>
  );
}

function GestaoCategorias({ onGravar }) {
  const [incluirInativas, setIncluirInativas] = useState(false);
  const [itens, setItens] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [falhaConsulta, setFalhaConsulta] = useState(null);
  const [semAcesso, setSemAcesso] = useState(false);
  const [formulario, setFormulario] = useState(null);
  const [erroGravacao, setErroGravacao] = useState(null);
  const [gravando, setGravando] = useState(false);
  const consultaRef = useRef(0);
  const gravandoRef = useRef(false);
  const montada = useRef(false);

  const consultar = useCallback((inativas, aposGravacao = false) => {
    const consulta = ++consultaRef.current;
    listarCategorias(inativas).then(
      (lista) => { if (consulta === consultaRef.current) setItens(lista); },
      (erro) => {
        if (consulta !== consultaRef.current || cancelada(erro)) return;
        if (erro.status === 403) setSemAcesso(true);
        else setFalhaConsulta({ aposGravacao });
      },
    ).finally(() => {
      if (consulta === consultaRef.current) setCarregando(false);
    });
  }, []);

  useEffect(() => {
    montada.current = true;
    consultar(false);
    return () => {
      montada.current = false;
      consultaRef.current += 1;
    };
  }, [consultar]);

  function atualizarLista(inativas, aposGravacao) {
    setCarregando(true);
    setFalhaConsulta(null);
    consultar(inativas, aposGravacao);
  }

  function abrirFormulario(acao, categoria) {
    setErroGravacao(null);
    setFormulario({ acao, categoria });
  }

  async function gravar(dados) {
    if (gravandoRef.current) return;
    gravandoRef.current = true;
    setGravando(true);
    setErroGravacao(null);
    try {
      const salva = await onGravar(formulario.acao, formulario.categoria?.id, dados);
      if (!salva || !montada.current) return;
      setFormulario(null);
      setItens((atuais) => {
        const restantes = (atuais ?? []).filter(({ id }) => id !== salva.id);
        return [...restantes, salva].sort((a, b) => a.tipo.localeCompare(b.tipo) || a.id - b.id);
      });
      atualizarLista(incluirInativas, true);
    } catch (erro) {
      if (!montada.current || cancelada(erro)) return;
      if (erro.status === 403) {
        consultaRef.current += 1;
        setSemAcesso(true);
      } else setErroGravacao(erro);
    } finally {
      gravandoRef.current = false;
      if (montada.current) setGravando(false);
    }
  }

  if (semAcesso) return <CategoriasRestritas />;

  const colunas = [
    { key: "nome", label: "Nome" },
    { key: "tipo", label: "Tipo", render: (categoria) => TIPOS[categoria.tipo] },
    { key: "ativa", label: "Situação", render: (categoria) => categoria.ativa ? "Ativa" : "Inativa" },
    { key: "acoes", label: "Ações", acao: true, sortable: false, render: (categoria) => (
      <div className="financeiro-categorias-acoes">
        <Button small variant="secundario" aria={{ "aria-label": `Renomear ${categoria.nome}` }} disabled={!!formulario} onClick={() => abrirFormulario("renomear", categoria)}>Renomear</Button>
        {categoria.ativa && <Button small variant="destrutivo" aria={{ "aria-label": `Inativar ${categoria.nome}` }} disabled={!!formulario} onClick={() => abrirFormulario("inativar", categoria)}>Inativar</Button>}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Categorias">
        <label className="financeiro-categorias-filtro">
          <input
            type="checkbox" checked={incluirInativas} disabled={!!formulario}
            onChange={(e) => { setIncluirInativas(e.target.checked); atualizarLista(e.target.checked); }}
          />
          Mostrar inativas
        </label>
        <Button icon={Plus} disabled={!!formulario} onClick={() => abrirFormulario("criar")}>Nova categoria</Button>
      </PageHeader>
      {carregando && <p role="status">Carregando categorias…</p>}
      {falhaConsulta && (
        <ErrorBanner
          message={falhaConsulta.aposGravacao ? "Categoria salva. Não foi possível atualizar a lista." : "Não foi possível carregar as categorias financeiras."}
          onRetry={() => atualizarLista(incluirInativas, falhaConsulta.aposGravacao)}
        />
      )}
      {itens && (
        <DataTable
          rows={itens.filter((categoria) => incluirInativas || categoria.ativa)}
          columns={colunas} searchPlaceholder="Buscar categoria" searchKeys={["nome"]}
          emptyPrimeiro="Nenhuma categoria financeira." footerLabel="categorias"
        />
      )}
      {formulario && (
        <FormularioCategoria
          {...formulario} erro={erroGravacao} gravando={gravando}
          onCancelar={() => { if (!gravandoRef.current) setFormulario(null); }}
          onGravar={gravar}
          onEditarNome={() => setErroGravacao(null)}
        />
      )}
    </>
  );
}

function CategoriasRestritas() {
  return (
    <>
      <PageHeader title="Categorias" />
      <Card padding={sp.s4}>
        <RestrictedState texto="Acesso negado à gestão de categorias financeiras. Fale com quem administra o sistema." />
      </Card>
    </>
  );
}

export function CategoriasScreen({ permitido, onGravar }) {
  return (
    <div className="financeiro-categorias">
      {permitido ? <GestaoCategorias onGravar={onGravar} /> : <CategoriasRestritas />}
    </div>
  );
}
