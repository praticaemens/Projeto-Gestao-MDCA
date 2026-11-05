import { useState, useEffect, useRef } from "react";
import logo2 from "./assets/logo2.jpeg";
import { PALETA_CLARA, PALETA_ESCURA, col, cssVars, type, sp, radius, shadow } from "./design/tokens.js";
import { isoDe, isoDeDM, hoje } from "./lib/datas.js";
import { CONTAS_INICIAIS, PROJETOS_INICIAIS, CRIANCAS_INICIAIS } from "./demo/gestao.js";
import { CONTAS_FINANCEIRAS_INICIAIS, LANCAMENTOS_INICIAIS, CATEGORIAS_DEMO } from "./demo/financeiro.js";
import { aoExpirarSessao, cancelada, mensagemDeErro } from "./api/cliente.js";
import * as apiFinanceiro from "./api/financeiro.js";
import { ATENDIMENTOS_INICIAIS } from "./demo/psicologia.js";
import { EVENTOS_INICIAIS } from "./demo/calendario.js";
import { DensityContext } from "./components/DensityContext.js";
import { Button, Field } from "./components/ui.jsx";
import { inputStyle } from "./components/inputStyle.js";
import { PERFIS, PerfilTag } from "./components/status.jsx";
import { ErrorBanner, Toast } from "./components/feedback.jsx";
import { Modal } from "./components/Modal.jsx";
import { NovoLancamentoModal, SidePanelLancamento, PainelFinanceiro, LancamentosScreen, PrestacaoContasScreen } from "./features/financeiro/index.js";
import { NovaPessoaModal, PessoasScreen, EquipeScreen, NovoProjetoModal, ConfigProjetoModal, AdicionarAoProjetoModal, ProjetosScreen, ProjetoDetalhe, PainelAdm, CriancasScreen, NovaCriancaModal, SolicitacoesScreen, SolicitarAcessoScreen } from "./features/gestao/index.js";
import { NovoAtendimentoModal, AtendimentosScreen, FichaEvolucaoScreen, FichasScreen } from "./features/psicologia/index.js";
import { CalendarioScreen, NovoEventoModal, MarcarCalendarioVisto } from "./features/calendario/CalendarioScreen.jsx";
import { eventosAniversario, chaveFiltro, VISTO_KEY, vistoInicial, FILTROS_KEY, filtrosIniciais } from "./features/calendario/modelo.js";
import { ConfiguracoesScreen } from "./features/configuracoes/ConfiguracoesScreen.jsx";
import { prepararFotoPerfil } from "./features/configuracoes/foto.js";
import { NAV, Sidebar, Topbar } from "./components/navigation.jsx";
import {
  Moon, Sun,
} from "lucide-react";

/* =================================================================
   TEMA (claro / escuro) — a escolha fica salva no navegador
==================================================================*/
const TEMA_KEY = "mdca-tema";
function temaInicial() {
  try {
    const salvo = localStorage.getItem(TEMA_KEY);
    if (salvo === "dark" || salvo === "light") return salvo;
  } catch { /* armazenamento indisponível: segue a preferência do sistema */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}



/* =================================================================
   LOGIN
==================================================================*/
function LoginScreen({ contas, onLogin, onLoginApi, aviso, tema, onAlternarTema }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(aviso);
  const [enviando, setEnviando] = useState(false);
  // A conta de demonstração do Financeiro deu lugar à conta real; as demais seguem
  // entrando aqui, inclusive quem recebeu acesso ao Financeiro dentro da demonstração.
  const contasDemo = contas.filter((c) => c.perfil !== "financeiro");

  async function entrar(e) {
    e.preventDefault();
    if (enviando) return;
    const conta = contasDemo.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
    if (conta) {
      if (conta.senha !== senha) { setErro("Senha incorreta. Confira e tente novamente."); return; }
      setErro(null);
      onLogin(conta);
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      await onLoginApi(email, senha);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setEnviando(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: col.secSoft, padding: sp.s5, position: "relative" }}>
      <button
        type="button" className="mdca-focus" onClick={onAlternarTema}
        aria-label={tema === "dark" ? "Ativar modo claro" : "Ativar modo escuro"} title={tema === "dark" ? "Modo claro" : "Modo escuro"}
        style={{ position: "absolute", top: sp.s4, right: sp.s4, width: 40, height: 40, borderRadius: radius.r2, border: `1px solid ${col.n200}`, background: col.sec, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        {tema === "dark" ? <Sun size={18} color={col.n700} /> : <Moon size={18} color={col.n700} />}
      </button>
      <div style={{ width: 380, maxWidth: "100%", display: "flex", flexDirection: "column", gap: sp.s5, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: sp.s3 }}>
          <img src={logo2} alt="MDCA" width={140} height={140} style={{ display: "block", objectFit: "contain", borderRadius: radius.r3 }} />
          <div style={{ textAlign: "center" }}>
            <div style={{ ...type.corpoCompacto, color: col.n500 }}>Cada portal exige a conta correspondente</div>
          </div>
        </div>

        <div style={{ width: "100%", background: col.sec, padding: sp.s5, borderRadius: radius.r3, boxShadow: shadow.s1, border: `1px solid ${col.n100}` }}>
          {mode === "login" && (
            <form onSubmit={entrar} style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erro && <ErrorBanner message={erro} onRetry={() => setErro(null)} />}
              <Field label="E-mail">
                <input className="mdca-focus" style={inputStyle(!!erro)} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@mdca.org.br" />
              </Field>
              <Field label="Senha">
                <input className="mdca-focus" type="password" style={inputStyle(!!erro)} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="••••••••" />
              </Field>
              <Button variant="primario" type="submit" full>Entrar</Button>
              <button type="button" onClick={() => setMode("recover")} style={{ background: "none", border: "none", color: col.g700, cursor: "pointer", ...type.corpoCompacto, alignSelf: "center" }}>Esqueci minha senha</button>
            </form>
          )}
          {mode === "recover" && (
            // Ainda não há envio de link de redefinição: dizer isso, em vez de simular o envio.
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              <p style={{ ...type.corpoCompacto, color: col.n600, margin: 0 }}>A redefinição de senha ainda não é feita por aqui. Peça a quem administra o sistema para redefinir a sua senha.</p>
              <Button variant="secundario" full onClick={() => setMode("login")}>Voltar para o login</Button>
            </div>
          )}
        </div>

        <div style={{ width: "100%", background: col.sec, border: `1px solid ${col.n100}`, borderRadius: radius.r3, padding: sp.s4 }}>
          <div style={{ ...type.rotulo, color: col.n500, marginBottom: sp.s3 }}>Portais de demonstração · senha mdca</div>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
            {contasDemo.slice(0, 2).map((c) => (
              <button
                key={c.id} className="mdca-focus"
                onClick={() => { setEmail(c.email); setSenha("mdca"); setErro(null); setMode("login"); }}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, padding: "8px 10px", borderRadius: radius.r2, border: `1px solid ${col.n100}`, background: col.n25, cursor: "pointer", textAlign: "left" }}
              >
                <span style={{ ...type.corpoCompacto, color: col.n700 }}>{c.email}</span>
                <PerfilTag perfil={c.perfil} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =================================================================
   APP
==================================================================*/
export default function App() {
  const [contas, setContas] = useState(CONTAS_INICIAIS);
  const [usuario, setUsuario] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [portal, setPortal] = useState(null);
  const [section, setSection] = useState(null);

  const [projetos, setProjetos] = useState(PROJETOS_INICIAIS);
  const [contasFinanceiras, setContasFinanceiras] = useState(CONTAS_FINANCEIRAS_INICIAIS);
  const [lancamentos, setLancamentos] = useState(LANCAMENTOS_INICIAIS);
  const [atendimentos, setAtendimentos] = useState(ATENDIMENTOS_INICIAIS);
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [criancas, setCriancas] = useState(CRIANCAS_INICIAIS);
  const [eventos, setEventos] = useState(EVENTOS_INICIAIS);
  const [fichasPreenchidas, setFichasPreenchidas] = useState([]);

  const [projetoAberto, setProjetoAberto] = useState(null);
  const [fichaProjeto, setFichaProjeto] = useState(null); // projeto da ficha de evolução em edição
  const [, setFichas] = useState([]);
  const [lancamentoAberto, setLancamentoAberto] = useState(null);
  const [modal, setModal] = useState(null); // {tipo, payload}
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [desfazer, setDesfazer] = useState(null);
  const [avisoLogin, setAvisoLogin] = useState(null);
  const salvando = useRef(false);
  const contasEmCriacao = useRef(new Set());
  const [categorias, setCategorias] = useState(CATEGORIAS_DEMO);
  const [prestacao, setPrestacao] = useState({ estado: "ok", relatorio: null });
  // Cada entrada e saída abre uma sessão nova. Resposta que chega depois da troca é descartada.
  const sessaoRef = useRef(0);
  const daSessao = () => { const id = sessaoRef.current; return () => id === sessaoRef.current; };
  // Estado da demonstração guardado enquanto a conta real usa o app; volta intacto na saída.
  const demoGuardado = useRef(null);

  const [showConfig, setShowConfig] = useState(false);
  const [configTab, setConfigTab] = useState("perfil");
  const [density, setDensity] = useState("padrao");
  const [tema, setTema] = useState(temaInicial);
  const [calOcultos, setCalOcultos] = useState(filtrosIniciais);
  const [calVisto, setCalVisto] = useState(vistoInicial); // por usuário: assinatura dos itens de hoje já vistos

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    try { localStorage.setItem(TEMA_KEY, tema); } catch { /* sem armazenamento: o tema vale só nesta sessão */ }
  }, [tema]);
  const alternarTema = () => setTema((t) => (t === "dark" ? "light" : "dark"));

  const marcarCalendarioVisto = (assinatura) => {
    if (!usuario || calVisto[usuario.id] === assinatura) return;
    const novo = { ...calVisto, [usuario.id]: assinatura };
    setCalVisto(novo);
    try { localStorage.setItem(VISTO_KEY, JSON.stringify(novo)); } catch { /* idem */ }
  };

  const mudarCalOcultos = (lista) => {
    setCalOcultos(lista);
    try { localStorage.setItem(FILTROS_KEY, JSON.stringify(lista)); } catch { /* idem */ }
  };

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const showToast = (message, undo) => setToast({ message, undo: !!undo });

  useEffect(() => {
    aoExpirarSessao(() => {
      logout();
      setAvisoLogin("Sua sessão terminou. Entre novamente.");
    });
    return () => aoExpirarSessao(null);
  }, []);

  const portais = usuario ? usuario.acessos : [];
  const ehAdm = usuario?.acessos.includes("administrativo");
  const podeFinanceiro = usuario?.acessos.includes("financeiro");
  // Conta real traz `permissoes` da API; sem isso, é uma sessão de demonstração.
  const sessaoApi = !!usuario?.permissoes;
  const podeLancar = podeFinanceiro && (usuario?.permissoes?.lancar ?? true);
  const podePrestacao = ehAdm || !!usuario?.permissoes?.prestacaoContas;
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente").length;

  function atualizarConta(id, patch) {
    setContas((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setUsuario((u) => (u && u.id === id ? { ...u, ...patch } : u));
  }

  function trocarSenha(atual, nova) {
    if (usuario.senha !== atual) return false;
    atualizarConta(usuario.id, { senha: nova });
    showToast("Senha atualizada.");
    return true;
  }

  function login(conta) {
    const atual = contas.find((c) => c.id === conta.id) || conta;
    setUsuario(atual);
    const primeiro = atual.acessos[0];
    setPortal(primeiro);
    setSection(NAV[primeiro].items[0].key);
    setProjetoAberto(null);
    setShowConfig(false);
  }

  async function entrarPelaApi(email, senha) {
    const id = ++sessaoRef.current;
    const carga = await apiFinanceiro.entrar(email, senha);
    if (id !== sessaoRef.current) return;
    demoGuardado.current = { contas, projetos, contasFinanceiras, lancamentos, atendimentos, criancas, eventos, solicitacoes, fichasPreenchidas };
    setProjetos(carga.projetos);
    setContasFinanceiras(carga.contasFinanceiras);
    setLancamentos(carga.lancamentos);
    setCategorias(carga.categorias);
    setPrestacao({ estado: "ok", relatorio: null });
    // Pessoas, crianças, eventos e atendimentos de demonstração não pertencem aos projetos reais.
    setContas([carga.usuario]); setAtendimentos([]); setCriancas([]); setEventos([]); setSolicitacoes([]); setFichasPreenchidas([]);
    setAvisoLogin(null);
    setUsuario(carga.usuario);
    setPortal("financeiro");
    setSection(NAV.financeiro.items[0].key);
    setProjetoAberto(null);
    setShowConfig(false);
  }

  function logout() {
    sessaoRef.current += 1;
    salvando.current = false;
    contasEmCriacao.current.clear();
    apiFinanceiro.sair();
    setUsuario(null); setPortal(null); setSection(null); setProjetoAberto(null); setFichaProjeto(null); setLancamentoAberto(null);
    setModal(null); setConfirm(null); setDesfazer(null); setToast(null);
    // Saída da demonstração não mexe em nada: pedidos e acessos concedidos continuam para a próxima conta.
    const demo = demoGuardado.current;
    if (!demo) return;
    demoGuardado.current = null;
    setContas(demo.contas); setProjetos(demo.projetos); setContasFinanceiras(demo.contasFinanceiras); setLancamentos(demo.lancamentos);
    setAtendimentos(demo.atendimentos); setCriancas(demo.criancas); setEventos(demo.eventos); setSolicitacoes(demo.solicitacoes); setFichasPreenchidas(demo.fichasPreenchidas);
    setCategorias(CATEGORIAS_DEMO); setPrestacao({ estado: "ok", relatorio: null });
  }

  function navegar(p, s) { setPortal(p); setSection(s); setProjetoAberto(null); setFichaProjeto(null); setShowConfig(false); }

  function salvarFicha(ficha) {
    setFichas((l) => [ficha, ...l]);
    setFichaProjeto(null);
    showToast("Ficha de evolução salva.");
  }

  /* ---- lançamentos ---- */
  async function criarLancamento(novo) {
    if (sessaoApi) {
      if (salvando.current) return;
      salvando.current = true;
      const ativa = daSessao();
      try {
        const { lancamento, erroComprovante } = await apiFinanceiro.criarLancamento(novo);
        if (!ativa()) return;
        setLancamentos((l) => [lancamento, ...l]);
        setModal(null);
        showToast(erroComprovante ? `Lançamento registrado, mas o comprovante não foi enviado: ${mensagemDeErro(erroComprovante)}` : "Lançamento registrado.");
      } catch (erro) {
        if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
      } finally {
        if (ativa()) salvando.current = false;
      }
      return;
    }
    setLancamentos((l) => [novo, ...l]);
    setModal(null);
    showToast("Lançamento registrado.");
  }
  async function salvarLancamento(up) {
    if (sessaoApi) {
      if (salvando.current) return;
      salvando.current = true;
      const ativa = daSessao();
      try {
        const { lancamento, erroComprovante } = await apiFinanceiro.salvarLancamento(up, lancamentoAberto);
        if (!ativa()) return;
        setLancamentos((l) => l.map((x) => (x.id === lancamento.id ? lancamento : x)));
        setLancamentoAberto(null);
        showToast(erroComprovante ? `Alterações salvas, mas o comprovante não foi atualizado: ${mensagemDeErro(erroComprovante)}` : "Alterações salvas.");
      } catch (erro) {
        if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
      } finally {
        if (ativa()) salvando.current = false;
      }
      return;
    }
    setLancamentos((l) => l.map((x) => (x.id === up.id ? up : x)));
    setLancamentoAberto(null);
    showToast("Alterações salvas.");
  }

  async function baixarComprovante(lancamento) {
    const ativa = daSessao();
    try {
      await apiFinanceiro.baixarComprovante(lancamento.id, lancamento.comprovante.nome);
    } catch (erro) {
      if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
    }
  }
  async function garantirContas(projetoId) {
    if (!sessaoApi || !podeLancar) return;
    const id = projetoId ? Number(projetoId) : null;
    if (contasFinanceiras.some((conta) => conta.projetoId === id) || contasEmCriacao.current.has(id)) return;
    contasEmCriacao.current.add(id);
    const ativa = daSessao();
    try {
      const novas = await apiFinanceiro.criarContasPadrao(id);
      if (ativa()) setContasFinanceiras((l) => [...l.filter((conta) => conta.projetoId !== id), ...novas]);
    } catch (erro) {
      if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
    } finally {
      if (ativa()) contasEmCriacao.current.delete(id);
    }
  }

  /* ---- prestação de contas: na sessão integrada, o total vem do servidor ---- */
  const verPrestacao = sessaoApi && podePrestacao && portal === "financeiro" && section === "prestacao";
  async function carregarPrestacao() {
    const ativa = daSessao();
    try {
      const relatorio = await apiFinanceiro.buscarPrestacaoContas();
      if (ativa()) setPrestacao({ estado: "ok", relatorio });
    } catch (erro) {
      if (!ativa() || cancelada(erro)) return;
      setPrestacao({ estado: erro.status === 403 ? "sem_acesso" : "erro", relatorio: null });
    }
  }
  // Recarrega ao abrir a tela e depois de cada mudança nos lançamentos. O estado só
  // muda quando a resposta chega (depois do await): é sincronização com o servidor.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => { if (verPrestacao) carregarPrestacao(); }, [verPrestacao, lancamentos]);

  /* ---- pessoas ---- */
  function salvarPessoa(p) {
    setContas((c) => (c.some((x) => x.id === p.id) ? c.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...c, p]));
    setUsuario((u) => (u && u.id === p.id ? { ...u, ...p } : u));
    setModal(null);
    showToast(`${p.nome} salvo.`);
  }

  /* ---- crianças ---- */
  function salvarCrianca(c) {
    setCriancas((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c]));
    setModal(null);
    showToast(`${c.nome} salva.`);
  }

  /* ---- adicionar ao projeto ---- */
  function adicionarCriancasAoProjeto(projeto, ids) {
    setCriancas((l) => l.map((c) => (ids.includes(c.id) ? { ...c, projetoId: projeto.id } : c)));
    setModal(null);
    showToast(ids.length > 1 ? `${ids.length} crianças adicionadas ao projeto.` : "Criança adicionada ao projeto.");
  }
  function adicionarPessoasAoProjeto(projeto, ids) {
    const vincular = (c) => (ids.includes(c.id) ? { ...c, projetos: [...new Set([...(c.projetos || []), projeto.id])] } : c);
    setContas((cs) => cs.map(vincular));
    setUsuario((u) => (u ? vincular(u) : u));
    setModal(null);
    showToast(ids.length > 1 ? `${ids.length} funcionários adicionados ao projeto.` : "Funcionário adicionado ao projeto.");
  }

  /* ---- remover do projeto (com "Desfazer") ---- */
  function removerCriancaDoProjeto(crianca, projeto) {
    setDesfazer({ tipo: "criancaProjeto", dados: [{ id: crianca.id, projetoId: projeto.id }] });
    setCriancas((l) => l.map((c) => (c.id === crianca.id ? { ...c, projetoId: null } : c)));
    showToast(`${crianca.nome} saiu do projeto.`, true);
  }
  function removerPessoaDoProjeto(pessoa, projeto) {
    setDesfazer({ tipo: "pessoaProjeto", dados: [{ id: pessoa.id, projetoId: projeto.id }] });
    const desvincular = (c) => (c.id === pessoa.id ? { ...c, projetos: (c.projetos || []).filter((x) => x !== projeto.id) } : c);
    setContas((cs) => cs.map(desvincular));
    setUsuario((u) => (u ? desvincular(u) : u));
    showToast(`${pessoa.nome} saiu do projeto.`, true);
  }

  /* ---- foto de perfil ---- */
  async function alterarFoto(arquivo) {
    if (!arquivo.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    if (arquivo.size > 5 * 1024 * 1024) { showToast("A foto deve ter no máximo 5 MB."); return; }
    try {
      const foto = await prepararFotoPerfil(arquivo);
      atualizarConta(usuario.id, { foto });
      showToast("Foto de perfil atualizada.");
    } catch {
      showToast("Não foi possível ler a imagem.");
    }
  }
  function removerFoto() {
    atualizarConta(usuario.id, { foto: undefined });
    showToast("Foto de perfil removida.");
  }

  /* ---- capa dos projetos ---- */
  function alterarCapa(projeto, arquivo) {
    const definir = (imagem) => setProjetos((l) => l.map((x) => (x.id === projeto.id ? { ...x, imagem } : x)));
    if (!arquivo) { definir(undefined); showToast("Imagem de capa removida."); return; }
    if (!arquivo.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    if (arquivo.size > 3 * 1024 * 1024) { showToast("A imagem deve ter no máximo 3 MB."); return; }
    const leitor = new FileReader();
    leitor.onload = () => { definir(leitor.result); showToast("Imagem de capa atualizada."); };
    leitor.onerror = () => showToast("Não foi possível ler a imagem.");
    leitor.readAsDataURL(arquivo);
  }

  function salvarProjeto(p) {
    setProjetos((l) => l.map((x) => (x.id === p.id ? p : x)));
    setProjetoAberto((a) => (a && a.id === p.id ? p : a));
    setModal(null);
    showToast("Configurações do projeto salvas.");
  }

  function salvarFichaPreenchida(f) {
    setFichasPreenchidas((l) => (l.some((x) => x.id === f.id) ? l : [f, ...l])); // fichas salvas não são editáveis
    showToast("Ficha salva e associada.");
  }

  /* ---- solicitações ---- */
  function solicitarAcesso(acesso, justificativa) {
    setSolicitacoes((s) => [
      { id: Date.now(), data: hoje(), nome: usuario.nome, email: usuario.email, acesso, justificativa, status: "Pendente" },
      ...s,
    ]);
    showToast("Solicitação enviada à coordenação administrativa.");
  }
  function aprovarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Aprovado" } : x)));
    setContas((cs) => cs.map((c) => (c.email === s.email && !c.acessos.includes(s.acesso) ? { ...c, acessos: [...c.acessos, s.acesso] } : c)));
    showToast(`Acesso ${PERFIS[s.acesso]?.label || s.acesso} liberado para ${s.nome}.`);
  }
  function recusarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Recusado" } : x)));
    showToast("Solicitação recusada.");
  }

  /* ---- exclusões ---- */
  async function confirmarExclusao() {
    const { tipo, alvo } = confirm;
    if (tipo === "lancamento") {
      if (sessaoApi) {
        const ativa = daSessao();
        try {
          await apiFinanceiro.excluirLancamento(alvo.id);
        } catch (erro) {
          if (!ativa() || cancelada(erro)) return;
          setConfirm(null);
          showToast(mensagemDeErro(erro));
          return;
        }
        if (!ativa()) return;
      }
      setDesfazer({ tipo, dados: [alvo] });
      setLancamentos((l) => l.filter((x) => x.id !== alvo.id));
      setLancamentoAberto(null);
      showToast("Lançamento excluído.", true);
    } else if (tipo === "pessoa") {
      if (alvo.id === usuario.id) { setConfirm(null); showToast("Você não pode remover a própria conta."); return; }
      setDesfazer({ tipo, dados: [alvo] });
      setContas((c) => c.filter((x) => x.id !== alvo.id));
      showToast(`${alvo.nome} removido.`, true);
    } else if (tipo === "evento") {
      setDesfazer({ tipo, dados: [alvo] });
      setEventos((l) => l.filter((x) => x.id !== alvo.id));
      showToast("Evento excluído.", true);
    }
    setConfirm(null);
  }
  async function undo() {
    if (!desfazer) return;
    if (desfazer.tipo === "lancamento" && sessaoApi) {
      const ativa = daSessao();
      try {
        const restaurado = await apiFinanceiro.restaurarLancamento(desfazer.dados[0].id);
        if (!ativa()) return;
        setLancamentos((l) => [...l, restaurado].sort((a, b) => a.id - b.id));
      } catch (erro) {
        if (!ativa() || cancelada(erro)) return;
        setDesfazer(null);
        showToast(mensagemDeErro(erro));
        return;
      }
    } else if (desfazer.tipo === "lancamento") setLancamentos((l) => [...l, ...desfazer.dados].sort((a, b) => a.id - b.id));
    if (desfazer.tipo === "pessoa") setContas((c) => [...c, ...desfazer.dados]);
    if (desfazer.tipo === "evento") setEventos((l) => [...l, ...desfazer.dados]);
    if (desfazer.tipo === "criancaProjeto") {
      setCriancas((l) => l.map((c) => { const d = desfazer.dados.find((x) => x.id === c.id); return d ? { ...c, projetoId: d.projetoId } : c; }));
    }
    if (desfazer.tipo === "pessoaProjeto") {
      const revincular = (c) => { const d = desfazer.dados.find((x) => x.id === c.id); return d ? { ...c, projetos: [...new Set([...(c.projetos || []), d.projetoId])] } : c; };
      setContas((cs) => cs.map(revincular));
      setUsuario((u) => (u ? revincular(u) : u));
    }
    setDesfazer(null); setToast(null);
  }

  if (!usuario) return (
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", minHeight: "100vh" }}>
      <GlobalStyle />
      <LoginScreen contas={contas} onLogin={login} onLoginApi={entrarPelaApi} aviso={avisoLogin} tema={tema} onAlternarTema={alternarTema} />
    </div>
  );

  // Caminho no topo (ex.: Administrativo > Home > Projeto): cada etapa anterior é um atalho para voltar
  const itemAtual = NAV[portal].items.find((i) => i.key === section);
  const abrirProjetoDaFicha = () => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); };
  const crumbs = showConfig
    ? [{ label: "Configurações" }]
    : [
        { label: NAV[portal].label, onClick: () => navegar(portal, NAV[portal].items[0].key) },
        { label: itemAtual?.label || "", onClick: () => navegar(portal, section) },
        ...(fichaProjeto
          ? [{ label: fichaProjeto.nome, onClick: abrirProjetoDaFicha }, { label: "Nova ficha de evolução" }]
          : projetoAberto ? [{ label: projetoAberto.nome }] : []),
      ];

  const projetosDoUsuario = projetos.filter((p) => (usuario.projetos || []).includes(p.id));
  const projetosCalendario = ehAdm ? projetos : projetosDoUsuario;
  const idsCalendario = projetosCalendario.map((p) => p.id);
  const eventosCalendario = [
    ...eventos,
    ...atendimentos.map((a) => ({ id: `at${a.id}`, data: isoDeDM(a.data), titulo: `Atendimento — ${a.crianca}`, projetoId: a.projetoId, tipo: "atendimento" })),
    ...(podeFinanceiro || ehAdm ? lancamentos.map((l) => ({ id: `lc${l.id}`, data: l.dataISO || isoDeDM(l.data), titulo: l.descricao, projetoId: l.projetoId, tipo: "lancamento" })) : []),
  ].filter((e) => idsCalendario.includes(e.projetoId));

  // Bolinha vermelha no menu "Calendário": há algo marcado para hoje entre os itens que o usuário deixou visíveis
  const hojeIsoApp = isoDe(new Date());
  // Some quando o usuário abre o calendário e volta se aparecer algo novo para hoje.
  const itensHoje = [...eventosCalendario, ...eventosAniversario(criancas, contas, [new Date().getFullYear()])]
    .filter((e) => e.data === hojeIsoApp && !calOcultos.includes(chaveFiltro(e)));
  const assinaturaHoje = itensHoje.length ? `${hojeIsoApp}#${itensHoje.map((e) => e.id).sort().join(",")}` : "";
  const eventoHoje = assinaturaHoje !== "" && calVisto[usuario.id] !== assinaturaHoje;

  return (
    <DensityContext.Provider value={{ density, setDensity }}>
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: col.n900, minHeight: "100vh", background: col.secSoft }}>
      <GlobalStyle />
      <div style={{ display: "flex", height: "100vh" }}>
        <Sidebar collapsed={collapsed} portais={portais} portal={portal} section={section} onNavigate={navegar} pendentes={ehAdm ? pendentes : 0} eventoHoje={eventoHoje} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Topbar
            crumbs={crumbs} collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)}
            usuario={usuario} pendentes={ehAdm ? pendentes : 0} onLogout={logout}
            onVerSolicitacoes={ehAdm ? () => navegar("administrativo", "solicitacoes") : undefined}
            onAbrirPerfil={() => { setConfigTab("perfil"); setShowConfig(true); }}
            onAbrirConfig={() => { setConfigTab("preferencias"); setShowConfig(true); }}
            tema={tema} onAlternarTema={alternarTema}
          />

          <div style={{ flex: 1, overflowY: "auto" }}>
            {showConfig && (
              <ConfiguracoesScreen
                usuario={usuario} aba={configTab} onMudarAba={setConfigTab}
                onSalvarPerfil={(nome) => { atualizarConta(usuario.id, { nome }); showToast("Perfil atualizado."); }}
                density={density} onMudarDensidade={setDensity}
                tema={tema} onMudarTema={setTema}
                onAlterarFoto={alterarFoto} onRemoverFoto={removerFoto}
                notificacoes={usuario.notificacoesEmail ?? true}
                onToggleNotificacoes={() => atualizarConta(usuario.id, { notificacoesEmail: !(usuario.notificacoesEmail ?? true) })}
                onTrocarSenha={trocarSenha}
              />
            )}
            {/* ---------------- FINANCEIRO ---------------- */}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "painel" && (
              <PainelFinanceiro nome={usuario.nome} demonstrativo={!sessaoApi} lancamentos={lancamentos} projetos={projetos} onVerLancamentos={() => navegar("financeiro", "lancamentos")} onAbrirLancamento={setLancamentoAberto} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "lancamentos" && (
              <LancamentosScreen lancamentos={lancamentos} projetos={projetos} categorias={categorias} contasFinanceiras={contasFinanceiras} podeLancar={podeLancar} onOpen={setLancamentoAberto} onNovo={() => setModal({ tipo: "lancamento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen projetos={projetos} lancamentos={lancamentos} pessoas={contas} onAbrir={setProjetoAberto} onNovo={() => setModal({ tipo: "projeto" })} onToast={showToast} podeCriar={ehAdm} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "prestacao" && (
              <PrestacaoContasScreen
                lancamentos={lancamentos} permitido={podePrestacao && prestacao.estado !== "sem_acesso"} onToast={showToast}
                relatorio={sessaoApi ? prestacao.relatorio || { itens: [] } : undefined}
                // Sem relatório ainda, e sem erro: a primeira carga está a caminho.
                estado={!sessaoApi ? "ok" : prestacao.estado === "ok" && !prestacao.relatorio ? "carregando" : prestacao.estado}
                onTentarNovamente={() => { setPrestacao({ estado: "ok", relatorio: null }); carregarPrestacao(); }}
                solicitado={solicitacoes.some((s) => s.email === usuario.email && s.acesso === "administrativo" && s.status === "Pendente")}
                // Pedido de acesso só existe na demonstração; conta real é orientada a falar com a administração.
                onSolicitar={sessaoApi ? undefined : () => solicitarAcesso("administrativo", "Acesso à prestação de contas")}
                textoSemAcesso={sessaoApi ? "Seu perfil não inclui a prestação de contas. Para ter acesso, fale com quem administra o portal financeiro." : undefined}
              />
            )}

            {/* ---------------- ADMINISTRATIVO ---------------- */}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "painel" && (
              <PainelAdm nome={usuario.nome} projetos={projetos} onAbrirProjeto={setProjetoAberto} onNovoProjeto={() => setModal({ tipo: "projeto" })} onAlterarCapa={alterarCapa} />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "pessoas" && (
              <PessoasScreen
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa" })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "funcionarios" && (
              <EquipeScreen
                titulo="Funcionários" perfis={["financeiro", "administrativo"]} mostrarPerfil botao="Cadastrar funcionário"
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "administrativo", acessos: ["administrativo"], projetos: [] } })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "psicologos" && (
              <EquipeScreen
                titulo="Psicólogos" perfis={["psicologo"]} botao="Cadastrar psicólogo"
                pessoas={contas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "psicologo", acessos: ["psicologia"], projetos: [] } })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "criancas" && (
              <CriancasScreen
                criancas={criancas} projetos={projetos} onToast={showToast}
                onNova={() => setModal({ tipo: "crianca" })}
                onEditar={(c) => setModal({ tipo: "crianca", payload: c })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && section === "solicitacoes" && (
              <SolicitacoesScreen solicitacoes={solicitacoes} onAprovar={aprovarSolicitacao} onRecusar={recusarSolicitacao} onToast={showToast} />
            )}

            {/* ---------------- PSICOLOGIA ---------------- */}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "atendimentos" && (
              <AtendimentosScreen atendimentos={atendimentos} projetos={projetos} onNovo={() => setModal({ tipo: "atendimento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "meusprojetos" && (
              <ProjetosScreen titulo="Meus projetos" projetos={projetosDoUsuario} lancamentos={podeFinanceiro || ehAdm ? lancamentos : []} pessoas={contas} onAbrir={setProjetoAberto} onToast={showToast} podeCriar={false} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && section === "acesso" && (
              <SolicitarAcessoScreen usuario={usuario} solicitacoes={solicitacoes} onSolicitar={solicitarAcesso} />
            )}

            {/* ---------------- CALENDÁRIO E FICHAS ---------------- */}
            {!showConfig && !fichaProjeto && !projetoAberto && section === "calendario" && (
              <>
              <MarcarCalendarioVisto assinatura={assinaturaHoje} onVisto={marcarCalendarioVisto} />
              <CalendarioScreen eventos={eventosCalendario} projetos={projetosCalendario} criancas={criancas} pessoas={contas} ocultos={calOcultos} onMudarOcultos={mudarCalOcultos} onNovo={() => setModal({ tipo: "evento" })} />
              </>
            )}
            {!showConfig && !fichaProjeto && !projetoAberto && section === "fichas" && (
              <FichasScreen fichas={fichasPreenchidas} criancas={criancas} pessoas={contas} onSalvar={salvarFichaPreenchida} onToast={showToast} />
            )}

            {/* ---------------- FICHA DE EVOLUÇÃO ---------------- */}
            {!showConfig && fichaProjeto && (
              <FichaEvolucaoScreen
                projeto={fichaProjeto}
                onVoltarPainel={() => { setFichaProjeto(null); setProjetoAberto(null); }}
                onVoltarProjeto={() => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); }}
                onSalvar={(f) => { salvarFicha(f); setProjetoAberto(fichaProjeto); }}
              />
            )}

            {/* ---------------- DETALHE DE PROJETO ---------------- */}
            {!showConfig && !fichaProjeto && projetoAberto && (
              <ProjetoDetalhe
                projeto={projetoAberto}
                lancamentos={podeFinanceiro || ehAdm ? lancamentos : []}
                contasFinanceiras={contasFinanceiras}
                pessoas={contas} atendimentos={atendimentos}
                criancas={ehAdm || usuario.acessos.includes("psicologia") ? criancas : null} eventos={eventos}
                onAdicionarCrianca={ehAdm ? (p) => setModal({ tipo: "addCriancaProjeto", payload: p }) : undefined}
                onAdicionarFuncionario={ehAdm ? (p) => setModal({ tipo: "addFuncionarioProjeto", payload: p }) : undefined}
                onAdicionarEvento={(p) => setModal({ tipo: "evento", payload: p })}
                onRemoverCrianca={ehAdm ? removerCriancaDoProjeto : undefined}
                onRemoverFuncionario={ehAdm ? removerPessoaDoProjeto : undefined}
                onRemoverEvento={(e) => setConfirm({ tipo: "evento", alvo: e })}
                onVoltar={() => setProjetoAberto(null)}
                onAbrirLancamento={setLancamentoAberto}
                onNovoLancamento={(p) => setModal({ tipo: "lancamento", payload: p })}
                onNovaFicha={portal === "administrativo" ? setFichaProjeto : undefined}
                onConfigurar={ehAdm ? (p) => setModal({ tipo: "configProjeto", payload: p }) : undefined}
                onToast={showToast}
                podeLancar={podeLancar}
              />
            )}
          </div>
        </div>

        {lancamentoAberto && (
          <SidePanelLancamento
            record={lancamentoAberto} projetos={projetos} categorias={categorias} contasFinanceiras={contasFinanceiras} podeEditar={podeLancar}
            onClose={() => setLancamentoAberto(null)} onSave={salvarLancamento}
            onProjetoEscolhido={garantirContas} onBaixarComprovante={baixarComprovante}
            onRequestDelete={(r) => setConfirm({ tipo: "lancamento", alvo: r })}
          />
        )}

        {modal?.tipo === "lancamento" && (
          <NovoLancamentoModal projetos={projetos} categorias={categorias} contasFinanceiras={contasFinanceiras} projetoInicial={modal.payload} onProjetoEscolhido={garantirContas} onCancel={() => setModal(null)} onCreate={criarLancamento} />
        )}
        {modal?.tipo === "pessoa" && (
          <NovaPessoaModal projetos={projetos} pessoa={modal.payload} onCancel={() => setModal(null)} onSave={salvarPessoa} />
        )}
        {modal?.tipo === "crianca" && (
          <NovaCriancaModal projetos={projetos} crianca={modal.payload} projetoInicial={modal.projetoInicial} onCancel={() => setModal(null)} onSave={salvarCrianca} />
        )}
        {modal?.tipo === "addCriancaProjeto" && (
          <AdicionarAoProjetoModal
            titulo="Adicionar criança ao projeto"
            mensagem={`Escolha quem entra em "${modal.payload.nome}". Cada criança fica em um projeto por vez, então quem já está em outro será movida para este.`}
            itens={criancas.filter((c) => c.projetoId !== modal.payload.id).map((c) => ({ id: c.id, nome: c.nome, sub: `Hoje em: ${projetos.find((p) => p.id === c.projetoId)?.nome || "nenhum projeto"}` }))}
            vazio="Todas as crianças cadastradas já estão neste projeto."
            rotuloCriar="Cadastrar nova criança neste projeto"
            onCriarNovo={() => setModal({ tipo: "crianca", projetoInicial: modal.payload.id })}
            onCancel={() => setModal(null)} onConfirm={(ids) => adicionarCriancasAoProjeto(modal.payload, ids)}
          />
        )}
        {modal?.tipo === "addFuncionarioProjeto" && (
          <AdicionarAoProjetoModal
            titulo="Adicionar funcionário ao projeto"
            mensagem={`Escolha quem passa a participar de "${modal.payload.nome}".`}
            itens={contas.filter((p) => !(p.projetos || []).includes(modal.payload.id)).map((p) => ({ id: p.id, nome: p.nome, sub: PERFIS[p.perfil]?.label }))}
            vazio="Todos os funcionários cadastrados já estão neste projeto."
            rotuloCriar="Cadastrar novo funcionário neste projeto"
            onCriarNovo={() => setModal({ tipo: "pessoa", payload: { nome: "", email: "", perfil: "administrativo", acessos: ["administrativo"], projetos: [modal.payload.id] } })}
            onCancel={() => setModal(null)} onConfirm={(ids) => adicionarPessoasAoProjeto(modal.payload, ids)}
          />
        )}
        {modal?.tipo === "projeto" && (
          <NovoProjetoModal onCancel={() => setModal(null)} onCreate={(p) => {
            setProjetos((l) => [...l, p]);
            setContasFinanceiras((l) => [...l, ...["Conta corrente", "Poupança", "Caixa"].map((tipo, indice) => ({ id: p.id * 10 + indice + 1, projetoId: p.id, nome: `${tipo} — ${p.nome}` }))]);
            setModal(null); showToast("Projeto criado.");
          }} />
        )}
        {modal?.tipo === "configProjeto" && (
          <ConfigProjetoModal projeto={modal.payload} onCancel={() => setModal(null)} onSave={salvarProjeto} onToast={showToast} />
        )}
        {modal?.tipo === "evento" && (
          <NovoEventoModal projetos={modal.payload ? [modal.payload] : projetosCalendario} onCancel={() => setModal(null)} onCreate={(e) => { setEventos((l) => [...l, e]); setModal(null); showToast("Evento criado."); }} />
        )}
        {modal?.tipo === "atendimento" && (
          <NovoAtendimentoModal
            projetos={projetosDoUsuario.length ? projetosDoUsuario : projetos} usuario={usuario}
            onCancel={() => setModal(null)}
            onCreate={(a) => { setAtendimentos((l) => [a, ...l]); setModal(null); showToast("Atendimento registrado."); }}
          />
        )}

        {confirm && (
          <Modal
            title={confirm.tipo === "lancamento" ? "Excluir este lançamento?" : confirm.tipo === "evento" ? `Excluir o evento "${confirm.alvo.titulo}"?` : `Remover ${confirm.alvo.nome}?`}
            message={confirm.tipo === "evento" ? "O evento sai do calendário. Você poderá desfazer logo em seguida." : confirm.tipo === "lancamento" ? "O lançamento sai da lista e dos totais. Você poderá desfazer logo em seguida." : "Você poderá desfazer logo em seguida."}
            confirmLabel={confirm.tipo === "lancamento" || confirm.tipo === "evento" ? "Excluir" : "Remover"}
            onCancel={() => setConfirm(null)} onConfirm={confirmarExclusao}
          />
        )}

        <Toast toast={toast} onUndo={undo} />
      </div>
    </div>
    </DensityContext.Provider>
  );
}

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
      :root, :root[data-theme="light"] { ${cssVars(PALETA_CLARA)} color-scheme: light; }
      :root[data-theme="dark"] { ${cssVars(PALETA_ESCURA)} color-scheme: dark; }
      body { background: var(--c-secSoft); transition: background 160ms; }
      .mdca-root * { box-sizing: border-box; }
      .mdca-root button { color: inherit; font-family: inherit; }
      .mdca-focus:focus-visible { outline: 2px solid ${col.g400}; outline-offset: 2px; }
      input:focus, select:focus { outline: none; border-color: ${col.g400} !important; box-shadow: 0 0 0 2px ${col.g100}; }
      .mdca-root input:-webkit-autofill,
      .mdca-root input:-webkit-autofill:hover,
      .mdca-root input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 40px ${col.n0} inset !important;
        -webkit-text-fill-color: ${col.n900} !important;
        caret-color: ${col.n900};
      }
      .mdca-card-hover { transition: box-shadow 140ms cubic-bezier(.4,0,.2,1), border-color 140ms cubic-bezier(.4,0,.2,1); }
      .mdca-card-hover[role="button"]:hover { border-color: ${col.g200} !important; box-shadow: ${shadow.s2}; }
      .mdca-crumb:hover { color: #FFFFFF !important; text-decoration: underline; }
      .mdca-option:hover { background: ${col.n50} !important; }
      .mdca-skeleton { background: linear-gradient(90deg, ${col.n100} 25%, ${col.n50} 37%, ${col.n100} 63%); background-size: 400% 100%; animation: mdca-pulse 1.6s ease-in-out infinite; }
      @keyframes mdca-pulse { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
      .mdca-panel-in { animation: mdca-panel 260ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-panel { from { transform: translateX(24px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      .mdca-modal-in { animation: mdca-modal 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-modal { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      .mdca-toast-in { animation: mdca-toast 200ms cubic-bezier(.2,0,0,1); }
      @keyframes mdca-toast { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .mdca-panel-in, .mdca-modal-in, .mdca-toast-in { animation: none; } }
    `}</style>
  );
}
