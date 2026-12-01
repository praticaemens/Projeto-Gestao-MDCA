import { useEffect, useMemo, useState } from "react";
import { cancelada, mensagemDeErro } from "../../api/cliente.js";
import { concederAcesso, listarAcessos, revogarAcesso } from "../../api/financeiro.js";
import { DataTable } from "../../components/DataTable.jsx";
import { ErrorBanner, RestrictedState } from "../../components/feedback.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Modal } from "../../components/Modal.jsx";
import { Button, Card, Field, PageHeader } from "../../components/ui.jsx";
import { col, sp, type } from "../../design/tokens.js";

const PAPEIS = [
  // `valor` e o codigo do papel no banco e NAO muda; `rotulo` e o que se le.
  { valor: "tesouraria", rotulo: "Financeiro" },
  { valor: "diretoria", rotulo: "Diretoria" },
];

function EditorAcesso({ contas, acesso, erro, gravando, usuarioIdAtual, onCancelar, onGravar }) {
  const [usuarioId, setUsuarioId] = useState(acesso ? String(acesso.usuarioId) : "");
  const [papeis, setPapeis] = useState(acesso?.papeis ?? ["tesouraria"]);
  const lista = contas.filter((conta) => conta.ativo !== false);
  const atual = lista.find((conta) => String(conta.id) === usuarioId);
  const semConta = !acesso && lista.length === 0;

  function alternarPapel(papel) {
    setPapeis((atuais) => atuais.includes(papel) ? atuais.filter((item) => item !== papel) : [...atuais, papel]);
  }

  return (
    <Modal
      title={acesso ? `Acesso financeiro — ${acesso.nome}` : "Conceder acesso financeiro"}
      confirmLabel={gravando ? "Salvando…" : "Salvar acesso"}
      confirmDisabled={gravando || !usuarioId || papeis.length === 0}
      onCancel={onCancelar}
      onConfirm={() => onGravar(Number(usuarioId), papeis)}
    >
      {!acesso && (
        <Field label="Conta ativa">
          <select aria-label="Conta ativa" className="mdca-focus" style={inputStyle(false)} value={usuarioId} disabled={gravando || semConta} onChange={(evento) => setUsuarioId(evento.target.value)}>
            <option value="">Selecione uma conta</option>
            {lista.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome} — {conta.email}</option>)}
          </select>
          {semConta && <span style={{ ...type.legenda, color: col.n500 }}>Não há contas ativas disponíveis.</span>}
        </Field>
      )}
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: sp.s2 }}>
        <legend style={{ ...type.destaque, color: col.n900, marginBottom: sp.s2 }}>Papéis do Financeiro</legend>
        {PAPEIS.map(({ valor, rotulo }) => (
          <label key={valor} style={{ display: "flex", alignItems: "center", gap: sp.s2, ...type.corpoCompacto, color: col.n700 }}>
            <input type="checkbox" checked={papeis.includes(valor)} disabled={gravando || atual?.id === usuarioIdAtual} onChange={() => alternarPapel(valor)} />
            {rotulo}
          </label>
        ))}
      </fieldset>
      {erro && <p role="alert" style={{ ...type.corpo, color: col.danger, margin: 0 }}>{mensagemDeErro(erro)}</p>}
    </Modal>
  );
}

function AcessosRestritos() {
  return (
    <div style={{ display: "grid", gap: sp.s4, padding: sp.s5 }}>
      <PageHeader title="Acessos financeiros" />
      <Card padding={sp.s4}>
        <RestrictedState texto="Acesso negado à gestão dos papéis financeiros. Fale com quem administra o sistema." />
      </Card>
    </div>
  );
}

export function AcessosFinanceirosScreen({ contas = [], permitido, usuarioId }) {
  const [acessos, setAcessos] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [formulario, setFormulario] = useState(null);
  const [revogando, setRevogando] = useState(null);
  const [gravando, setGravando] = useState(false);

  async function carregar() {
    setCarregando(true);
    setErro(null);
    try { setAcessos(await listarAcessos()); }
    catch (falha) { if (!cancelada(falha)) setErro(falha); }
    finally { setCarregando(false); }
  }

  useEffect(() => {
    if (!permitido) return undefined;
    let ativa = true;
    listarAcessos().then(
      (lista) => { if (ativa) setAcessos(lista); },
      (falha) => { if (ativa && !cancelada(falha)) setErro(falha); },
    ).finally(() => { if (ativa) setCarregando(false); });
    return () => { ativa = false; };
  }, [permitido]);

  const contasAtivas = useMemo(() => contas.filter((conta) => conta.ativo !== false), [contas]);
  const porUsuario = useMemo(() => new Map((acessos || []).map((acesso) => [acesso.usuarioId, acesso])), [acessos]);
  const linhas = contasAtivas
    .map((conta) => ({ ...conta, acesso: porUsuario.get(conta.id) }))
    .filter((conta) => conta.acesso);

  async function salvar(id, papeis) {
    setGravando(true);
    try {
      const salvo = await concederAcesso(id, papeis);
      setAcessos((atuais) => [...(atuais || []).filter((item) => item.usuarioId !== id), salvo]);
      setFormulario(null);
    } catch (falha) { if (!cancelada(falha)) setFormulario((atual) => ({ ...atual, erro: falha })); }
    finally { setGravando(false); }
  }

  async function confirmarRevogacao() {
    if (!revogando) return;
    setGravando(true);
    try {
      await revogarAcesso(revogando.usuarioId);
      setAcessos((atuais) => (atuais || []).filter((item) => item.usuarioId !== revogando.usuarioId));
      setRevogando(null);
    } catch (falha) { if (!cancelada(falha)) setErro(falha); }
    finally { setGravando(false); }
  }

  if (!permitido) return <AcessosRestritos />;

  const colunas = [
    { key: "nome", label: "Conta", render: (conta) => <span>{conta.nome}<br /><small>{conta.email}</small></span> },
    { key: "papeis", label: "Papéis financeiros", render: (conta) => conta.acesso.papeis.map((papel) => PAPEIS.find((p) => p.valor === papel)?.rotulo || papel).join(", ") },
    { key: "acoes", label: "Ações", acao: true, sortable: false, render: (conta) => (
      <div style={{ display: "flex", flexWrap: "wrap", gap: sp.s2 }}>
        <Button small variant="secundario" disabled={gravando || conta.id === usuarioId} aria={{ "aria-label": `Alterar acesso de ${conta.nome}` }} onClick={() => setFormulario({ acesso: conta.acesso, erro: null })}>Alterar</Button>
        <Button small variant="destrutivo" disabled={gravando || conta.id === usuarioId} aria={{ "aria-label": `Revogar acesso de ${conta.nome}` }} onClick={() => setRevogando(conta.acesso)}>Revogar</Button>
        {conta.id === usuarioId && <span style={{ ...type.legenda, color: col.n500, alignSelf: "center" }}>Seu próprio acesso não pode ser alterado.</span>}
      </div>
    ) },
  ];

  return (
    <div style={{ display: "grid", gap: sp.s4, padding: sp.s5 }}>
      <PageHeader title="Acessos financeiros">
        <Button disabled={!!formulario || !!revogando} onClick={() => setFormulario({ acesso: null, erro: null })}>Conceder acesso</Button>
      </PageHeader>
      {erro && <ErrorBanner message={mensagemDeErro(erro)} onRetry={carregar} />}
      {carregando && <p role="status">Carregando acessos financeiros…</p>}
      {acessos && <DataTable rows={linhas} columns={colunas} getId={(conta) => conta.id} searchPlaceholder="Buscar conta" searchKeys={["nome", "email"]} footerLabel="contas" emptyPrimeiro="Nenhuma conta ativa tem papéis financeiros." />}
      {formulario && <EditorAcesso contas={contasAtivas} acesso={formulario.acesso} erro={formulario.erro} gravando={gravando} usuarioIdAtual={usuarioId} onCancelar={() => { if (!gravando) setFormulario(null); }} onGravar={salvar} />}
      {revogando && (
        <Modal title={`Revogar acesso de ${revogando.nome}?`} message="Os demais papéis da conta, mantidos por Pessoas, serão preservados." confirmLabel={gravando ? "Revogando…" : "Revogar acesso"} variant="destrutivo" confirmDisabled={gravando} onCancel={() => { if (!gravando) setRevogando(null); }} onConfirm={confirmarRevogacao}>
          {erro && <p role="alert" style={{ ...type.corpo, color: col.danger, margin: 0 }}>{mensagemDeErro(erro)}</p>}
        </Modal>
      )}
    </div>
  );
}
