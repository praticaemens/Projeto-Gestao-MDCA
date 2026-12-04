import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import logo2 from "./assets/logo2.jpeg";
import { PALETA_CLARA, PALETA_ESCURA, col, cssVars, type, sp, radius, shadow } from "./design/tokens.js";
import { dataLocalISO, isoDe } from "./lib/datas.js";
import { aoExpirarSessao, cancelada, ErroDaApi, mensagemDeErro } from "./api/cliente.js";
import * as apiFinanceiro from "./api/financeiro.js";
import { avaliarExcessoOrcamento, payloadAvaliacaoLancamento, devePedirConfirmacao } from "./api/orcamento.js";
import * as apiPessoas from "./api/pessoas.js";
import { PAPEIS as PAPEIS_API, ROTULO_PAPEL } from "./api/pessoas.js";
import { DensityContext } from "./components/DensityContext.js";
import { Button, Field, PageHeader } from "./components/ui.jsx";
import { inputStyle } from "./components/inputStyle.js";
import { PERFIS } from "./components/status.jsx";
import { ErrorBanner, Toast } from "./components/feedback.jsx";
import { Modal } from "./components/Modal.jsx";
import { NovoLancamentoModal, SidePanelLancamento, LancamentosScreen, PrestacaoContasScreen, AuditoriaScreen, CategoriasScreen, AcessosFinanceirosScreen } from "./features/financeiro/index.js";
import { InventarioScreen } from "./features/financeiro/InventarioScreen.jsx";
import { OrcamentoScreen, AlertaExcessoOrcamento } from "./features/financeiro/OrcamentoScreen.jsx";
import { PatrimonioScreen } from "./features/financeiro/PatrimonioScreen.jsx";
import { DoacoesScreen } from "./features/financeiro/DoacoesScreen.jsx";
import { TransparenciaPublica } from "./features/financeiro/TransparenciaPublica.jsx";
import { NovaPessoaModal, PessoasScreen, EquipeScreen, NovoProjetoModal, ConfigProjetoModal, AdicionarAoProjetoModal, ProjetosScreen, ProjetoDetalhe, ROTULO_DAS_ABAS, PainelAdm, CriancasScreen, NovaCriancaModal, SolicitacoesScreen, SolicitarAcessoScreen } from "./features/gestao/index.js";
import { NovoAtendimentoModal, AtendimentosScreen, AnamneseScreen, FichaEvolucaoScreen, FichasScreen } from "./features/psicologia/index.js";

/* Sob demanda: o painel e a unica tela que usa `recharts`, que com o `d3`
   junto pesa 466 KB — quase metade do que o site baixava. Quem entra no
   portal administrativo ou na psicologia nunca precisa desse codigo, e agora
   nao o baixa. Chega junto com a primeira visita ao painel financeiro. */
const PainelFinanceiro = lazy(() =>
  import("./features/financeiro/PainelFinanceiro.jsx").then((m) => ({ default: m.PainelFinanceiro })),
);
import { CalendarioScreen, NovoEventoModal, MarcarCalendarioVisto } from "./features/calendario/CalendarioScreen.jsx";
import { eventosAniversario, chaveFiltro, VISTO_KEY, vistoInicial, FILTROS_KEY, filtrosIniciais } from "./features/calendario/modelo.js";
import { ConfiguracoesScreen } from "./features/configuracoes/ConfiguracoesScreen.jsx";
import { PerfilScreen } from "./features/perfil/PerfilScreen.jsx";
import { fotosIniciais, FOTOS_KEY, chaveDe, esquecerPerfisLocais, fotosDaPessoa } from "./features/fotos/modelo.js";
import * as apiFotos from "./api/fotos.js";
import { comprimirImagem } from "./lib/comprimirImagem.js";
import { chamadasIniciais, CHAMADAS_KEY, montarChamada } from "./features/chamada/modelo.js";
import { lerLocal, gravarLocal } from "./lib/armazenamentoLocal.js";
import { FICHAS } from "./features/psicologia/fichas.js";
import { NAV, Sidebar, Topbar } from "./components/navigation.jsx";
import { menuDaConta, SEM_PORTAL } from "./lib/portais.js";
import {
  Moon, Sun, Eye, EyeOff,
} from "lucide-react";

/* =================================================================
   TEMA (claro / escuro) — a escolha fica salva no navegador
==================================================================*/
const TEMA_KEY = "mdca-tema";
const ANIVERSARIO_KEY = "mdca-aniversario-no-calendario";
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
function LoginScreen({ onLoginApi, aviso, tema, onAlternarTema }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(aviso);
  const [enviando, setEnviando] = useState(false);
  // Comeca escondida, sempre. Mostrar e escolha de quem digita, a cada vez.
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    if (enviando) return;
    if (!email.trim() || !senha) { setErro("Informe o e-mail e a senha."); return; }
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
            <div style={{ ...type.corpoCompacto, color: col.n500 }}>Entre com a conta que a administração criou para você</div>
          </div>
        </div>

        <div style={{ width: "100%", background: col.sec, padding: sp.s5, borderRadius: radius.r3, boxShadow: shadow.s1, border: `1px solid ${col.n100}` }}>
          {mode === "login" && (
            <form onSubmit={entrar} style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erro && <ErrorBanner message={erro} onRetry={() => setErro(null)} />}
              <Field label="E-mail">
                <input className="mdca-focus" type="email" autoComplete="username" style={inputStyle(!!erro)} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@mdca.org.br" />
              </Field>
              <Field label="Senha">
                {/* O olho fica DENTRO do campo: `position: relative` no entorno e
                    `paddingRight` no input para o texto nao passar por baixo do botao. */}
                <div style={{ position: "relative" }}>
                  <input
                    className="mdca-focus"
                    type={senhaVisivel ? "text" : "password"}
                    autoComplete="current-password"
                    style={{ ...inputStyle(!!erro), paddingRight: 44 }}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="••••••••"
                  />
                  {/* `type="button"` nao e detalhe: dentro de um <form>, o padrao
                      e `submit`, e clicar no olho tentaria entrar. */}
                  <button
                    type="button"
                    className="mdca-focus"
                    onClick={() => setSenhaVisivel((v) => !v)}
                    aria-label={senhaVisivel ? "Ocultar senha" : "Mostrar senha"}
                    aria-pressed={senhaVisivel}
                    title={senhaVisivel ? "Ocultar senha" : "Mostrar senha"}
                    style={{
                      position: "absolute", right: 4, top: 0, bottom: 0, width: 36,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      background: "none", border: "none", padding: 0, cursor: "pointer",
                      borderRadius: radius.r1,
                    }}
                  >
                    {senhaVisivel ? <EyeOff size={18} color={col.n500} /> : <Eye size={18} color={col.n500} />}
                  </button>
                </div>
              </Field>
              <Button variant="primario" type="submit" full disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</Button>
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
        <a href="#/transparencia" className="mdca-focus" style={{ ...type.corpoCompacto, color: col.g700 }}>Consultar transparência pública</a>
      </div>
    </div>
  );
}

/* =================================================================
   APP
==================================================================*/
const CATEGORIAS_VAZIAS = { entrada: [], saida: [] };
const ENDERECO_CADASTROS_FINANCEIROS = "#/administrativo/cadastros-e-padroes/financeiro";

export default function App() {
  const [contas, setContas] = useState([]); // pessoas que a conta pode ver
  const [usuario, setUsuario] = useState(null);
  // `true` so quando ha token guardado: sem isso a tela de login piscaria um
  // "Retomando sessao" para quem nunca entrou.
  const [retomandoSessao, setRetomandoSessao] = useState(() => apiPessoas.temTokenGuardado());
  const [collapsed, setCollapsed] = useState(false);
  const [portalInterno, setPortal] = useState(null);
  const [secaoInterna, setSection] = useState(null);
  const [cadastrosFinanceiros, setCadastrosFinanceiros] = useState(() => window.location.hash === ENDERECO_CADASTROS_FINANCEIROS);
  const [transparenciaPublica, setTransparenciaPublica] = useState(() => window.location.hash === "#/transparencia");
  const portal = cadastrosFinanceiros ? "administrativo" : portalInterno;
  const section = cadastrosFinanceiros ? "cadastros-padroes" : secaoInterna;

  const [projetos, setProjetos] = useState([]);
  const [projetosFinanceiros, setProjetosFinanceiros] = useState([]);
  const [eixos, setEixos] = useState([]);
  const [contasFinanceiras, setContasFinanceiras] = useState([]);
  const [lancamentos, setLancamentos] = useState([]);
  const [atendimentos, setAtendimentos] = useState([]);
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [criancas, setCriancas] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [fichasPreenchidas, setFichasPreenchidas] = useState([]);
  // Capas de projeto: só neste navegador (não há armazenamento de arquivo no backend).
  /* Fotos de perfil e capa vem do banco. `urlsDeFoto` (ref) e a fonte da
     verdade para REVOGAR os object URLs; `fotosRemotas` e so o retrato que
     dispara o render. Separados porque revogar dentro de um `setState` seria
     efeito colateral num updater, que o React pode chamar duas vezes. */
  const urlsDeFoto = useRef({});
  const [fotosRemotas, setFotosRemotas] = useState({});
  const [alvosComFoto, setAlvosComFoto] = useState(() => new Set());
  // Uma tentativa de download por chave, por sessao. Sem isto, uma foto que
  // falha vira laco de requisicoes — `fotoDe` roda a cada render.
  const fotosTentadas = useRef(new Set());

  const [projetoAberto, setProjetoAberto] = useState(null);
  // Aba aberta no detalhe do projeto (vai para o caminho do topo). Guarda de qual projeto é: ao abrir outro, volta a "lancamentos".
  const [abaEscolhida, setAbaEscolhida] = useState({ projetoId: null, aba: "lancamentos" });
  const abaProjeto = abaEscolhida.projetoId === projetoAberto?.id ? abaEscolhida.aba : "lancamentos";
  const setAbaProjeto = (aba) => setAbaEscolhida({ projetoId: projetoAberto?.id ?? null, aba });
  const [perfilAberto, setPerfilAberto] = useState(null); // { tipo: "crianca" | "pessoa", id }
  // Fotos e chamadas: só neste navegador (o backend ainda não guarda arquivos nem chamadas).
  const [fotos, setFotos] = useState(fotosIniciais);
  const [contatos, setContatos] = useState({});
  const [chamadas, setChamadas] = useState(chamadasIniciais);
  // Quem pediu para o aniversário aparecer no calendário geral. Começa vazio: ninguém aparece sem pedir.
  const [aniversariosNoCalendario, setAniversariosNoCalendario] = useState(() => { const l = lerLocal(ANIVERSARIO_KEY, []); return Array.isArray(l) ? l : []; });
  const [fichaProjeto, setFichaProjeto] = useState(null); // projeto da ficha de evolução em edição
  const [lancamentoAberto, setLancamentoAberto] = useState(null);
  const [orcamentoPendente, setOrcamentoPendente] = useState(null);
  const [confirmandoOrcamento, setConfirmandoOrcamento] = useState(false);
  const [modal, setModal] = useState(null); // {tipo, payload}
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [desfazer, setDesfazer] = useState(null);
  const [avisoLogin, setAvisoLogin] = useState(null);
  const salvando = useRef(false);
  const contasEmCriacao = useRef(new Set());
  const [categorias, setCategorias] = useState(CATEGORIAS_VAZIAS);
  const [categoriasDetalhe, setCategoriasDetalhe] = useState([]);
  const [erroOpcoesCategoria, setErroOpcoesCategoria] = useState(null);
  const consultaOpcoesRef = useRef(0);
  const [prestacao, setPrestacao] = useState({ estado: "ok", relatorio: null });
  const [mesPrestacao, setMesPrestacao] = useState(() => dataLocalISO().slice(0, 7));
  const consultaPrestacaoRef = useRef(0);
  // Cada entrada e saída abre uma sessão nova. Resposta que chega depois da troca é descartada.
  const sessaoRef = useRef(0);
  const daSessao = () => { const id = sessaoRef.current; return () => id === sessaoRef.current; };

  const [showConfig, setShowConfig] = useState(false);
  const [configTab, setConfigTab] = useState("perfil");
  const [density, setDensity] = useState("padrao");
  const [tema, setTema] = useState(temaInicial);
  const [calOcultos, setCalOcultos] = useState(filtrosIniciais);
  const [calVisto, setCalVisto] = useState(vistoInicial); // por usuário: assinatura dos itens de hoje já vistos

  useEffect(() => {
    function acompanharEndereco() {
      const abrirCadastrosFinanceiros = window.location.hash === ENDERECO_CADASTROS_FINANCEIROS;
      setCadastrosFinanceiros(abrirCadastrosFinanceiros);
      setTransparenciaPublica(window.location.hash === "#/transparencia");
      if (abrirCadastrosFinanceiros) {
        setProjetoAberto(null);
        setFichaProjeto(null);
        setShowConfig(false);
      }
    }
    window.addEventListener("hashchange", acompanharEndereco);
    return () => window.removeEventListener("hashchange", acompanharEndereco);
  }, []);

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
  const showToast = useCallback((message, undo) => setToast({ message, undo: !!undo }), []);

  useEffect(() => {
    aoExpirarSessao(() => {
      logout();
      setAvisoLogin("Sua sessão terminou. Entre novamente.");
    });
    return () => aoExpirarSessao(null);
  }, []);

  const perm = usuario?.permissoes || {};
  const portais = usuario ? usuario.portais : [];
  const nav = usuario ? usuario.nav : NAV;
  const gestao = !!perm.gerir; // admin e coordenação: todos os projetos
  const podeFinanceiro = portais.includes("financeiro");
  const podeLancar = podeFinanceiro && !!usuario?.financeiro?.lancar;
  const podePrestacao = !!usuario?.financeiro?.prestacaoContas;
  const secaoCadastros = portal === "administrativo" && section === "cadastros-padroes";
  const podeAdministrarCategorias = usuario?.financeiro?.administrar === true;
  const pendentes = perm.administrar ? solicitacoes.filter((s) => s.status === "Pendente").length : 0;
  const papeisPermitidos = perm.administrar ? PAPEIS_API : [];

  /** Chama a API de **pessoas** e só aplica a resposta se a sessão ainda for
      a mesma. Todos os chamadores são `apiPessoas.*`.

      Não limpe estado do financeiro aqui. Já esteve: um 403 de pessoas — o
      que uma coordenação leva ao tentar renomear alguém — esvaziava
      lançamentos, contas, projetos e prestação do portal financeiro, que ela
      pode ver, e só voltava com novo login. Cada caminho do financeiro limpa
      o próprio estado no 403 dele (`criarLancamento`, `carregarPrestacao`);
      a recusa de um módulo não derruba a tela do outro. */
  async function executar(acao, aoConcluir) {
    const ativa = daSessao();
    try {
      const resultado = await acao();
      if (!ativa()) return false;
      aoConcluir?.(resultado);
      return true;
    } catch (erro) {
      if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
      return false;
    }
  }

  async function trocarSenha(atual, nova) {
    try {
      await apiPessoas.trocarSenha(atual, nova);
      showToast("Senha atualizada.");
      return null;
    } catch (erro) {
      return cancelada(erro) ? null : mensagemDeErro(erro);
    }
  }

  function salvarPerfil(nome) {
    if (!perm.administrar) { showToast("Para mudar o nome, fale com quem administra o sistema."); return; }
    const original = contas.find((c) => c.id === usuario.id) || usuario;
    executar(() => apiPessoas.editarPessoa({ ...original, nome }, original), (salvo) => {
      setContas((cs) => cs.map((c) => (c.id === salvo.id ? { ...c, ...salvo } : c)));
      setUsuario((u) => ({ ...u, nome: salvo.nome }));
      showToast("Perfil atualizado.");
    });
  }

  /** Monta a sessao a partir do usuario autenticado. Mesmo caminho para quem
      acabou de digitar a senha e para quem so recarregou a pagina — se os dois
      divergissem, um deles ficaria sem carregar algo e ninguem notaria. */
  async function abrirSessao(eu, id) {
    try {
      let portaisDaConta = eu.permissoes?.portais || [];
      if (!portaisDaConta.length) throw new ErroDaApi(403, "sem_portal", SEM_PORTAL);
      const [carga, fin, indiceDeFotos] = await Promise.all([
        apiPessoas.carregar(eu),
        portaisDaConta.includes("financeiro") ? apiFinanceiro.carregar() : null,
        // Uma requisicao por tipo, so os ids: a tela sabe onde ha foto sem
        // baixar nenhuma. Os bytes vem depois, sob demanda, em `fotoDe`.
        // Falhar aqui nao impede entrar — sem indice, a tela mostra iniciais.
        Promise.all(["pessoa", "crianca", "projeto"].map((tipo) =>
          apiFotos.listarAlvos(tipo).then(
            (ids) => ids.map((id) => chaveDe(tipo, id)),
            () => [],
          ),
        )).then((listas) => new Set(listas.flat())),
      ]);
      if (id !== sessaoRef.current) return;
      if (fin && !fin.permissoes.ver) portaisDaConta = portaisDaConta.filter((p) => p !== "financeiro");
      if (!portaisDaConta.length) throw new ErroDaApi(403, "sem_portal", SEM_PORTAL);
      const menu = menuDaConta(eu.permissoes, portaisDaConta, fin?.permissoes);
      setContas(carga.pessoas);
      setProjetos(carga.projetos);
      setProjetosFinanceiros(fin?.projetos || []);
      setEixos(carga.eixos);
      setCriancas(carga.criancas);
      setEventos(carga.eventos);
      setSolicitacoes(carga.solicitacoes);
      setFichasPreenchidas(carga.fichas);
      setAtendimentos(carga.atendimentos);
      setContasFinanceiras(fin?.contasFinanceiras || []);
      setLancamentos(fin?.lancamentos || []);
      setCategorias(fin?.categorias || CATEGORIAS_VAZIAS);
      setCategoriasDetalhe(fin?.categoriasDetalhe || []);
      setPrestacao({ estado: "ok", relatorio: null });
      setAlvosComFoto(indiceDeFotos);
      // A propria foto e a unica baixada ja no login: o avatar do topo
      // (`navigation.jsx`) le `usuario.foto`, nao `fotoDe`, entao nada a
      // pediria sozinha. As demais continuam vindo sob demanda.
      const minhaChave = chaveDe("pessoa", carga.usuario.id);
      let minhaFoto;
      if (indiceDeFotos.has(minhaChave)) {
        minhaFoto = await apiFotos.baixar("pessoa", carga.usuario.id).catch(() => undefined);
        if (minhaFoto) {
          urlsDeFoto.current[minhaChave] = minhaFoto;
          fotosTentadas.current.add(minhaChave);
          setFotosRemotas({ ...urlsDeFoto.current });
        }
      }
      if (id !== sessaoRef.current) { if (minhaFoto) URL.revokeObjectURL(minhaFoto); return; }
      setAvisoLogin(null);
      setUsuario({ ...carga.usuario, foto: minhaFoto, portais: portaisDaConta, nav: menu, financeiro: fin?.permissoes || null });
      const primeiro = portaisDaConta[0];
      setPortal(primeiro);
      setSection(menu[primeiro].items[0].key);
      setProjetoAberto(null);
      setShowConfig(false);
    } catch (erro) {
      if (id === sessaoRef.current) apiPessoas.sair();
      throw erro;
    }
  }

  async function entrarPelaApi(email, senha) {
    const id = ++sessaoRef.current;
    const eu = await apiPessoas.entrar(email, senha);
    await abrirSessao(eu, id);
  }

  /* Fotos de perfil que ficaram no `localStorage` de antes desta mudanca.
     Nao sao mais lidas, mas continuariam guardadas para sempre — inclusive
     foto de crianca, visivel para quem usasse o mesmo computador depois.
     Apagar e a parte que estanca isso; quem quiser a foto de volta reenvia,
     e agora ela fica no banco. */
  useEffect(() => { esquecerPerfisLocais(); }, []);

  /* Recarregar a pagina nao desloga: o token sobrevive em `sessionStorage` e
     os dados da conta vem de novo do servidor (`GET /auth/eu`), nunca do
     navegador. Token velho, revogado ou conta inativa dao 401 e caem na tela
     de login em silencio — nao e erro, e sessao que acabou. */
  useEffect(() => {
    if (!apiPessoas.retomarTokenGuardado()) return;
    let descartado = false;
    (async () => {
      const id = ++sessaoRef.current;
      try {
        const eu = await apiPessoas.eu();
        if (!descartado) await abrirSessao(eu, id);
      } catch {
        if (!descartado) apiPessoas.sair();
      } finally {
        if (!descartado) setRetomandoSessao(false);
      }
    })();
    return () => { descartado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- so no boot
  }, []);

  function logout() {
    sessaoRef.current += 1;
    salvando.current = false;
    contasEmCriacao.current.clear();
    apiPessoas.sair();
    setUsuario(null); setPortal(null); setSection(null); setProjetoAberto(null); setFichaProjeto(null); setLancamentoAberto(null);
    setModal(null); setConfirm(null); setDesfazer(null); setToast(null);
    setOrcamentoPendente(null); setConfirmandoOrcamento(false);
    // Nada da conta que saiu fica na tela para a próxima.
    // Sem isto o navegador segura as imagens da conta que saiu pelo resto da
    // sessao — e `fotoDe` as devolveria para quem entrasse depois.
    for (const url of Object.values(urlsDeFoto.current)) URL.revokeObjectURL(url);
    urlsDeFoto.current = {};
    fotosTentadas.current = new Set();
    setFotosRemotas({}); setAlvosComFoto(new Set()); setContatos({});
    setContas([]); setProjetos([]); setProjetosFinanceiros([]); setEixos([]); setContasFinanceiras([]); setLancamentos([]);
    setAtendimentos([]); setCriancas([]); setEventos([]); setSolicitacoes([]); setFichasPreenchidas([]);
    setCategorias(CATEGORIAS_VAZIAS); setCategoriasDetalhe([]); setPrestacao({ estado: "ok", relatorio: null });
    setErroOpcoesCategoria(null);
  }

  const navegar = useCallback((p, s) => {
    if (cadastrosFinanceiros) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      setCadastrosFinanceiros(false);
    }
    setPortal(p); setSection(s); setProjetoAberto(null); setPerfilAberto(null); setFichaProjeto(null); setShowConfig(false);
  }, [cadastrosFinanceiros]);

  /* ---- fichas ---- */
  function salvarFichaEvolucao(f) {
    const { projetoId, ...valores } = f;
    executar(() => apiPessoas.salvarFicha({ modelo: "evolucao", projetoId, valores }), (ficha) => {
      setFichasPreenchidas((l) => [ficha, ...l]);
      setProjetoAberto(fichaProjeto);
      setFichaProjeto(null);
      showToast("Ficha de evolução salva.");
    });
  }
  /** Devolve `true` se gravou. A tela PRECISA disso: sem o retorno, ela
      fechava o formulario e descartava o texto antes de saber se o servidor
      aceitou — e uma sessao expirada apagava a entrevista inteira. */
  function salvarFichaPreenchida(f) {
    return executar(() => apiPessoas.salvarFicha(f), (ficha) => {
      setFichasPreenchidas((l) => [ficha, ...l]); // fichas salvas não são editáveis
      showToast("Ficha salva e associada.");
    });
  }

  /* ---- categorias financeiras ---- */
  async function atualizarOpcoesCategoria() {
    const ativa = daSessao();
    const consulta = ++consultaOpcoesRef.current;
    setErroOpcoesCategoria(null);
    try {
      const opcoes = await apiFinanceiro.buscarCategoriasAtivas();
      if (ativa() && consulta === consultaOpcoesRef.current) setCategorias(opcoes);
    } catch (erro) {
      if (ativa() && consulta === consultaOpcoesRef.current && !cancelada(erro)) setErroOpcoesCategoria(erro);
    }
  }

  async function gravarCategoria(acao, id, dados) {
    const ativa = daSessao();
    const salva = acao === "criar"
      ? await apiFinanceiro.criarCategoria(dados)
      : await apiFinanceiro.editarCategoria(id, dados);
    if (!ativa()) return null;

    if (acao === "renomear") {
      const atualizarRubrica = (lancamento) => lancamento?.categoriaId === salva.id
        ? { ...lancamento, rubrica: salva.nome }
        : lancamento;
      setLancamentos((atuais) => atuais.map(atualizarRubrica));
      setLancamentoAberto(atualizarRubrica);
    }
    setCategoriasDetalhe((atuais) => {
      const semSalva = atuais.filter((categoria) => categoria.id !== salva.id);
      return [...semSalva, salva];
    });
    atualizarOpcoesCategoria();
    return salva;
  }

  /* ---- lançamentos ---- */
  async function criarLancamento(novo) {
    if (salvando.current) return;
    salvando.current = true;
    const ativa = daSessao();
    try {
      if (novo.confirmarExcesso !== true && novo.valor < 0) {
        let detalhes = categoriasDetalhe;
        if (!detalhes.length) {
          try {
            detalhes = await apiFinanceiro.listarCategorias(true);
            if (ativa()) setCategoriasDetalhe(detalhes);
          } catch (erroCategorias) {
            // O lançamento ainda passa pela validação e autorização do servidor.
            if (erroCategorias.status !== 403) throw erroCategorias;
          }
        }
        const categoria = detalhes.find((item) => item.tipo === "saida" && item.nome.toLocaleLowerCase("pt-BR") === novo.rubrica.toLocaleLowerCase("pt-BR"));
        if (categoria) {
          const avaliacao = await avaliarExcessoOrcamento(payloadAvaliacaoLancamento({ ...novo, categoriaId: categoria.id }));
          if (devePedirConfirmacao(avaliacao)) {
            if (ativa()) setOrcamentoPendente({ novo: { ...novo, categoriaId: categoria.id }, avaliacao });
            return;
          }
        }
      }
      const { lancamento, erroComprovante } = await apiFinanceiro.criarLancamento(novo);
      if (!ativa()) return;
      setLancamentos((l) => [lancamento, ...l]);
      setOrcamentoPendente(null);
      setModal(null);
      showToast(erroComprovante ? `Lançamento registrado, mas o comprovante não foi enviado: ${mensagemDeErro(erroComprovante)}` : "Lançamento registrado.");
    } catch (erro) {
      if (ativa() && !cancelada(erro)) {
        if (erro.status === 403) { setLancamentos([]); setContasFinanceiras([]); setProjetosFinanceiros([]); }
        showToast(mensagemDeErro(erro));
      }
    } finally {
      if (ativa()) salvando.current = false;
    }
  }
  async function confirmarLancamentoExcedente() {
    if (!orcamentoPendente || confirmandoOrcamento) return;
    setConfirmandoOrcamento(true);
    try {
      await criarLancamento({ ...orcamentoPendente.novo, confirmarExcesso: true });
    } finally {
      setConfirmandoOrcamento(false);
    }
  }
  async function salvarLancamento(up) {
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
    if (!podeLancar) return;
    const id = projetoId ? Number(projetoId) : null;
    if (!id) return;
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

  /* ---- prestação de contas: o total vem do servidor ---- */
  const verPrestacao = podePrestacao && portal === "financeiro" && section === "prestacao";
  const carregarPrestacao = useCallback(async () => {
    const ativa = daSessao();
    const consulta = ++consultaPrestacaoRef.current;
    try {
      const relatorio = await apiFinanceiro.buscarPrestacaoContas(mesPrestacao);
      if (ativa() && consulta === consultaPrestacaoRef.current) setPrestacao({ estado: "ok", relatorio });
    } catch (erro) {
      if (!ativa() || consulta !== consultaPrestacaoRef.current || cancelada(erro)) return;
      setPrestacao({ estado: erro.status === 403 ? "sem_acesso" : "erro", relatorio: null });
      if (erro.status === 403) {
        setLancamentos([]); setContasFinanceiras([]); setProjetosFinanceiros([]);
        showToast("Seu perfil não tem acesso à prestação de contas. Voltamos à Home financeira.");
        navegar("financeiro", "painel");
      }
    }
  }, [mesPrestacao, navegar, showToast]);
  // Recarrega ao abrir a tela e depois de cada mudança nos lançamentos. O estado só
  // muda quando a resposta chega (depois do await): é sincronização com o servidor.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => { if (verPrestacao) carregarPrestacao(); }, [verPrestacao, lancamentos, carregarPrestacao]);

  /* ---- pessoas ---- */
  function salvarPessoa(f) {
    const original = f.id ? contas.find((c) => c.id === f.id) : null;
    executar(() => (original ? apiPessoas.editarPessoa(f, original) : apiPessoas.criarPessoa(f)), (salvo) => {
      setContas((c) => (c.some((x) => x.id === salvo.id) ? c.map((x) => (x.id === salvo.id ? { ...x, ...salvo } : x)) : [...c, salvo]));
      setUsuario((u) => (u && u.id === salvo.id ? { ...u, nome: salvo.nome, email: salvo.email, nascimento: salvo.nascimento, projetos: salvo.projetos } : u));
      setModal(null);
      showToast(`${salvo.nome} salvo.`);
    });
  }

  /* ---- crianças ---- */
  function salvarCrianca({ telefone, contato, ...c }) {
    executar(async () => {
      const salva = await apiPessoas.salvarCrianca(c);
      // O telefone é do responsável da família, não da criança: outra rota.
      // Se ela falhar, a criança já foi salva — o aviso diz isso.
      if (telefone !== undefined) {
        try { await apiPessoas.salvarTelefoneDoResponsavel(salva, contato || {}, telefone); }
        catch (erro) { if (cancelada(erro)) throw erro; return { salva, falhaTelefone: mensagemDeErro(erro) }; }
        setContatos((m) => { const { [salva.id]: _antigo, ...resto } = m; return resto; });
      }
      return { salva };
    }, ({ salva, falhaTelefone }) => {
      setCriancas((l) => (l.some((x) => x.id === salva.id) ? l.map((x) => (x.id === salva.id ? salva : x)) : [...l, salva]));
      setModal(null);
      showToast(falhaTelefone ? `${salva.nome} salva, mas o telefone não: ${falhaTelefone}` : `${salva.nome} salva.`);
    });
  }

  /* Contato e projetos da criança (matrícula), pedidos quando a ficha ou a
     edição abrem. Fica em cache por criança e é descartado ao trocar o
     telefone; sai junto com a sessão. */
  const carregarContato = useCallback((id) => {
    const sessao = sessaoRef.current;
    return apiPessoas.detalheDaCrianca(id).then((d) => {
      if (sessao !== sessaoRef.current) return null;
      setContatos((m) => ({ ...m, [id]: d }));
      return d;
    });
  }, []);
  const abrirPerfilDeCrianca = perfilAberto?.tipo === "crianca" ? perfilAberto.id : null;
  const contatoJaPedido = abrirPerfilDeCrianca != null && contatos[abrirPerfilDeCrianca] !== undefined;
  useEffect(() => {
    if (abrirPerfilDeCrianca == null || contatoJaPedido) return;
    carregarContato(abrirPerfilDeCrianca).catch(() => {});
  }, [abrirPerfilDeCrianca, contatoJaPedido, carregarContato]);

  /* ---- adicionar ao projeto ---- */
  function adicionarCriancasAoProjeto(projeto, ids) {
    executar(() => Promise.all(ids.map((id) => apiPessoas.moverCrianca(id, projeto.id))), (movidas) => {
      setCriancas((l) => l.map((c) => movidas.find((m) => m.id === c.id) || c));
      setModal(null);
      showToast(ids.length > 1 ? `${ids.length} crianças adicionadas ao projeto.` : "Criança adicionada ao projeto.");
    });
  }
  function adicionarPessoasAoProjeto(projeto, ids) {
    executar(() => Promise.all(ids.map((id) => apiPessoas.adicionarMembro(projeto.id, id))), () => {
      const vincular = (c) => (ids.includes(c.id) ? { ...c, projetos: [...new Set([...(c.projetos || []), projeto.id])] } : c);
      setContas((cs) => cs.map(vincular));
      setUsuario((u) => (u ? vincular(u) : u));
      setModal(null);
      showToast(ids.length > 1 ? `${ids.length} funcionários adicionados ao projeto.` : "Funcionário adicionado ao projeto.");
    });
  }

  /* ---- remover do projeto (com "Desfazer") ---- */
  function removerCriancaDoProjeto(crianca, projeto) {
    executar(() => apiPessoas.moverCrianca(crianca.id, null), (movida) => {
      setDesfazer({ tipo: "criancaProjeto", dados: [{ id: crianca.id, projetoId: projeto.id }] });
      setCriancas((l) => l.map((c) => (c.id === movida.id ? movida : c)));
      showToast(`${crianca.nome} saiu do projeto.`, true);
    });
  }
  function removerPessoaDoProjeto(pessoa, projeto) {
    executar(() => apiPessoas.removerMembro(projeto.id, pessoa.id), () => {
      setDesfazer({ tipo: "pessoaProjeto", dados: [{ id: pessoa.id, projetoId: projeto.id }] });
      const desvincular = (c) => (c.id === pessoa.id ? { ...c, projetos: (c.projetos || []).filter((x) => x !== projeto.id) } : c);
      setContas((cs) => cs.map(desvincular));
      setUsuario((u) => (u ? desvincular(u) : u));
      showToast(`${pessoa.nome} saiu do projeto.`, true);
    });
  }

  /* ---- fotos de perfil e capa: no banco, pela API autenticada ----

     `fotoDe` mantem a assinatura de antes, entao `Criancas`, `Pessoas`,
     `ProjetoDetalhe` e `Chamada` nao mudaram: elas continuam recebendo uma
     string de imagem. O que mudou e de onde ela vem. */

  /** Troca o object URL de uma chave e revoga o anterior. `url` nulo remove. */
  function definirFotoLocal(chave, url) {
    const anterior = urlsDeFoto.current[chave];
    if (anterior && anterior !== url) URL.revokeObjectURL(anterior);
    if (url) urlsDeFoto.current[chave] = url;
    else delete urlsDeFoto.current[chave];
    setFotosRemotas({ ...urlsDeFoto.current });
  }

  function baixarFoto(tipo, id, chave) {
    if (fotosTentadas.current.has(chave)) return;
    fotosTentadas.current.add(chave);
    const ativa = daSessao();
    apiFotos.baixar(tipo, id)
      .then((url) => {
        // Sessao trocou no meio do caminho: a imagem e da conta que saiu.
        if (ativa()) definirFotoLocal(chave, url);
        else URL.revokeObjectURL(url);
      })
      .catch(() => { /* foto apagada ou sem acesso: a tela mostra as iniciais */ });
  }

  /** Imagem do alvo, ou `undefined` enquanto nao chegou. Baixa sob demanda:
      so a foto que a tela pede, nao as duzentas de uma vez. */
  const fotoDe = (tipo, id) => {
    const chave = chaveDe(tipo, id);
    if (fotosRemotas[chave]) return fotosRemotas[chave];
    if (alvosComFoto.has(chave)) baixarFoto(tipo, id, chave);
    return undefined;
  };

  async function trocarFoto(tipo, id, arquivo, aviso = "Foto atualizada.") {
    if (!arquivo.type.startsWith("image/")) { showToast("Escolha um arquivo de imagem (PNG, JPG…)."); return; }
    const ativa = daSessao();
    let comprimida;
    try {
      comprimida = await comprimirImagem(arquivo);
    } catch { showToast("Não foi possível ler a imagem."); return; }
    try {
      await apiFotos.enviar(tipo, id, comprimida);
    } catch (erro) {
      if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
      return;
    }
    if (!ativa()) return;
    const chave = chaveDe(tipo, id);
    // Mostra a imagem que acabou de subir, sem ir buscar de volta.
    definirFotoLocal(chave, URL.createObjectURL(comprimida));
    fotosTentadas.current.add(chave);
    setAlvosComFoto((s) => new Set(s).add(chave));
    if (tipo === "pessoa" && usuario && id === usuario.id) {
      setUsuario((u) => ({ ...u, foto: urlsDeFoto.current[chave] }));
    }
    showToast(aviso);
  }

  async function apagarFoto(tipo, id, aviso = "Foto removida.") {
    const ativa = daSessao();
    try {
      await apiFotos.remover(tipo, id);
    } catch (erro) {
      if (ativa() && !cancelada(erro)) showToast(mensagemDeErro(erro));
      return;
    }
    if (!ativa()) return;
    const chave = chaveDe(tipo, id);
    definirFotoLocal(chave, null);
    fotosTentadas.current.delete(chave);
    setAlvosComFoto((s) => { const proximo = new Set(s); proximo.delete(chave); return proximo; });
    if (tipo === "pessoa" && usuario && id === usuario.id) setUsuario((u) => ({ ...u, foto: undefined }));
    showToast(aviso);
  }

  const alterarFoto = (arquivo) => trocarFoto("pessoa", usuario.id, arquivo, "Foto de perfil atualizada.");
  const removerFoto = () => apagarFoto("pessoa", usuario.id, "Foto de perfil removida.");
  const trocarFotoDoPerfil = (tipo, id, arquivo) => trocarFoto(tipo, id, arquivo);
  const removerFotoDoPerfil = (tipo, id) => apagarFoto(tipo, id);

  /* ---- galeria dos projetos e chamadas: ainda só neste navegador ---- */
  function guardarFotos(proximas, aviso) {
    if (!gravarLocal(FOTOS_KEY, proximas)) { showToast("Não coube no navegador. Remova fotos antigas e tente de novo."); return false; }
    setFotos(proximas);
    if (aviso) showToast(aviso);
    return true;
  }
  function adicionarFotosAoProjeto(projeto, itens) {
    const novas = itens.map((f, i) => ({ ...f, id: `f${Date.now()}-${i}`, projetoId: projeto.id, autor: usuario.nome }));
    return guardarFotos({ ...fotos, galeria: [...novas, ...fotos.galeria] }, novas.length > 1 ? `${novas.length} fotos adicionadas.` : "Foto adicionada.");
  }
  const removerFotoDoProjeto = (id) => guardarFotos({ ...fotos, galeria: fotos.galeria.filter((f) => f.id !== id) }, "Foto removida.");
  function finalizarChamada(projeto, criancasDoProjeto, presentesIds) {
    const nova = montarChamada({ projeto, criancas: criancasDoProjeto, presentesIds, feitaPor: usuario.nome });
    const proximas = [nova, ...chamadas];
    if (!gravarLocal(CHAMADAS_KEY, proximas)) { showToast("Não foi possível guardar a chamada neste navegador."); return; }
    setChamadas(proximas);
    showToast(`Chamada registrada: ${nova.presentes.length} presentes, ${nova.ausentes.length} ausentes.`);
  }
  const meuAniversarioNoCalendario = !!usuario && aniversariosNoCalendario.includes(usuario.id);
  function alternarMeuAniversario() {
    const proximos = meuAniversarioNoCalendario ? aniversariosNoCalendario.filter((id) => id !== usuario.id) : [...aniversariosNoCalendario, usuario.id];
    gravarLocal(ANIVERSARIO_KEY, proximos);
    setAniversariosNoCalendario(proximos);
  }

  /* ---- capa dos projetos: mesma tabela e mesmo caminho das fotos de perfil ---- */
  const alterarCapa = (projeto, arquivo) =>
    arquivo
      ? trocarFoto("projeto", projeto.id, arquivo, "Imagem de capa atualizada.")
      : apagarFoto("projeto", projeto.id, "Imagem de capa removida.");

  function criarProjeto(p) {
    executar(() => apiPessoas.criarProjeto(p), (novo) => {
      setProjetos((l) => [...l, novo]);
      if (podeFinanceiro) {
        setProjetosFinanceiros((l) => (l.some((x) => x.id === novo.id) ? l : [...l, novo]));
      }
      if (p.coordenadorId) {
        setContas((cs) => cs.map((c) => (c.id === p.coordenadorId ? { ...c, projetos: [...new Set([...(c.projetos || []), novo.id])] } : c)));
      }
      setModal(null);
      showToast("Projeto criado.");
    });
  }

  function salvarProjeto(p) {
    const original = projetos.find((x) => x.id === p.id) || projetosFinanceiros.find((x) => x.id === p.id);
    executar(() => apiPessoas.salvarProjeto(p, original), (salvo) => {
      setProjetos((l) => l.map((x) => (x.id === salvo.id ? salvo : x)));
      setProjetosFinanceiros((l) => l.map((x) => (x.id === salvo.id ? { ...x, ...salvo } : x)));
      if (p.coordenadorId) {
        setContas((cs) => cs.map((c) => (c.id === p.coordenadorId ? { ...c, projetos: [...new Set([...(c.projetos || []), p.id])] } : c)));
      }
      setProjetoAberto((a) => (a && a.id === salvo.id ? salvo : a));
      setModal(null);
      showToast("Configurações do projeto salvas.");
    });
  }

  /* ---- solicitações ---- */
  function solicitarAcesso(acesso, justificativa) {
    executar(() => apiPessoas.solicitarAcesso(acesso, justificativa), (nova) => {
      setSolicitacoes((s) => [nova, ...s]);
      showToast("Solicitação enviada à administração.");
    });
  }
  function aprovarSolicitacao(s) {
    executar(() => apiPessoas.aprovarSolicitacao(s.id), (aprovada) => {
      setSolicitacoes((list) => list.map((x) => (x.id === aprovada.id ? aprovada : x)));
      showToast(`Acesso ${PERFIS[s.acesso === "psicologia" ? "psicologo" : s.acesso]?.label || s.acesso} liberado para ${s.nome}.`);
    });
  }
  function recusarSolicitacao(s) {
    executar(() => apiPessoas.recusarSolicitacao(s.id), (recusada) => {
      setSolicitacoes((list) => list.map((x) => (x.id === recusada.id ? recusada : x)));
      showToast("Solicitação recusada.");
    });
  }

  /* ---- calendário e atendimentos ---- */
  function criarEvento(e) {
    executar(() => apiPessoas.criarEvento(e), (novo) => {
      setEventos((l) => [...l, novo]);
      setModal(null);
      showToast("Evento criado.");
    });
  }
  function criarAtendimento(a) {
    executar(() => apiPessoas.criarAtendimento(a), (novo) => {
      setAtendimentos((l) => [novo, ...l]);
      setModal(null);
      showToast("Atendimento registrado.");
    });
  }

  /* ---- exclusões ---- */
  async function confirmarExclusao() {
    const { tipo, alvo } = confirm;
    const ativa = daSessao();
    try {
      if (tipo === "lancamento") await apiFinanceiro.excluirLancamento(alvo.id);
      else if (tipo === "pessoa") {
        if (alvo.id === usuario.id) { setConfirm(null); showToast("Você não pode remover a própria conta."); return; }
        await apiPessoas.definirAtivo(alvo.id, false);
      } else if (tipo === "evento") await apiPessoas.cancelarEvento(alvo.id);
    } catch (erro) {
      if (!ativa() || cancelada(erro)) return;
      setConfirm(null);
      showToast(mensagemDeErro(erro));
      return;
    }
    if (!ativa()) return;
    setDesfazer({ tipo, dados: [alvo] });
    if (tipo === "lancamento") {
      setLancamentos((l) => l.filter((x) => x.id !== alvo.id));
      setLancamentoAberto(null);
      showToast("Lançamento excluído.", true);
    } else if (tipo === "pessoa") {
      setContas((c) => c.filter((x) => x.id !== alvo.id));
      showToast(`${alvo.nome} removido.`, true);
    } else if (tipo === "evento") {
      setEventos((l) => l.filter((x) => x.id !== alvo.id));
      showToast("Evento excluído.", true);
    }
    setConfirm(null);
  }
  async function undo() {
    if (!desfazer) return;
    const { tipo, dados } = desfazer;
    const [alvo] = dados;
    const ativa = daSessao();
    try {
      if (tipo === "lancamento") {
        const restaurado = await apiFinanceiro.restaurarLancamento(alvo.id);
        if (ativa()) setLancamentos((l) => [...l, restaurado].sort((a, b) => a.id - b.id));
      } else if (tipo === "pessoa") {
        await apiPessoas.definirAtivo(alvo.id, true);
        if (ativa()) setContas((c) => [...c, alvo]);
      } else if (tipo === "evento") {
        const reativado = await apiPessoas.reativarEvento(alvo.id);
        if (ativa()) setEventos((l) => [...l, reativado]);
      } else if (tipo === "criancaProjeto") {
        const movida = await apiPessoas.moverCrianca(alvo.id, alvo.projetoId);
        if (ativa()) setCriancas((l) => l.map((c) => (c.id === movida.id ? movida : c)));
      } else if (tipo === "pessoaProjeto") {
        await apiPessoas.adicionarMembro(alvo.projetoId, alvo.id);
        const revincular = (c) => (c.id === alvo.id ? { ...c, projetos: [...new Set([...(c.projetos || []), alvo.projetoId])] } : c);
        if (ativa()) { setContas((cs) => cs.map(revincular)); setUsuario((u) => (u ? revincular(u) : u)); }
      }
    } catch (erro) {
      if (!ativa() || cancelada(erro)) return;
      setDesfazer(null);
      showToast(mensagemDeErro(erro));
      return;
    }
    if (!ativa()) return;
    setDesfazer(null); setToast(null);
  }

  if (transparenciaPublica) return (
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: col.n900, background: col.secSoft, minHeight: "100vh" }}>
      <GlobalStyle />
      <TransparenciaPublica />
    </div>
  );

  if (!usuario) return (
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", minHeight: "100vh" }}>
      <GlobalStyle />
      {retomandoSessao ? (
        <div role="status" style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: col.n600 }}>
          Retomando sua sessão…
        </div>
      ) : (
        <LoginScreen onLoginApi={entrarPelaApi} aviso={avisoLogin} tema={tema} onAlternarTema={alternarTema} />
      )}
    </div>
  );

  // Caminho no topo (ex.: Administrativo > Home > Projeto): cada etapa anterior é um atalho para voltar
  const menuAtual = nav[portal];
  const itemAtual = (menuAtual ?? NAV[portal]).items.find((i) => i.key === section);
  const abrirProjetoDaFicha = () => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); };
  const donoDoPerfil = perfilAberto ? (perfilAberto.tipo === "crianca" ? criancas : contas).find((x) => x.id === perfilAberto.id) : null;
  const crumbs = showConfig
    ? [{ label: "Configurações" }]
    : donoDoPerfil
      ? [
          { label: nav[portal].label, onClick: () => navegar(portal, nav[portal].items[0].key) },
          { label: itemAtual?.label || "", onClick: () => navegar(portal, section) },
          { label: donoDoPerfil.nome },
        ]
    : [
        { label: NAV[portal].label, onClick: menuAtual && (() => navegar(portal, menuAtual.items[0].key)) },
        { label: itemAtual?.label || "", onClick: (!secaoCadastros || podeAdministrarCategorias) ? () => navegar(portal, section) : undefined },
        ...(cadastrosFinanceiros ? [{ label: "Financeiro" }] : []),
        ...(fichaProjeto
          ? [{ label: fichaProjeto.nome, onClick: abrirProjetoDaFicha }, { label: "Nova ficha de evolução" }]
          : projetoAberto
            ? [
                { label: projetoAberto.nome, onClick: () => setAbaProjeto("lancamentos") },
                { label: ROTULO_DAS_ABAS[abaProjeto] || ROTULO_DAS_ABAS.lancamentos },
              ]
            : []),
      ];

  const comCapa = (p) => {
    const imagem = p ? fotoDe("projeto", p.id) : undefined;
    return imagem ? { ...p, imagem } : p;
  };
  const projetosComCapa = projetos.map(comCapa);
  const projetosPorId = new Map(projetos.map((p) => [p.id, p]));
  const projetosFinanceirosComCapa = projetosFinanceiros.map((p) => {
    const meta = projetosPorId.get(p.id);
    return comCapa({
      ...p,
      coordenador: p.coordenador || meta?.coordenador || "A definir",
      coordenadorId: p.coordenadorId ?? meta?.coordenadorId ?? null,
      inicio: p.inicio || meta?.inicio || "",
      status: p.status || meta?.status || (p.ativo === false ? "Encerrado" : "Em andamento"),
    });
  });
  const projetosDoUsuario = projetosComCapa.filter((p) => (usuario.projetos || []).includes(p.id));
  // Quem só vê o financeiro (tesouraria, diretoria) vê o calendário de lançamentos de todos os projetos.
  const projetosCalendario = gestao || !perm.verCriancas ? projetosComCapa : projetosDoUsuario;
  const idsCalendario = projetosCalendario.map((p) => p.id);
  const eventosCalendario = [
    ...eventos,
    ...atendimentos.map((a) => ({ id: `at${a.id}`, data: a.dataISO, titulo: `Atendimento — ${a.crianca}`, projetoId: a.projetoId, tipo: "atendimento" })),
    ...(podeFinanceiro ? lancamentos.map((l) => ({ id: `lc${l.id}`, data: l.dataISO, titulo: l.descricao, projetoId: l.projetoId, tipo: "lancamento" })) : []),
  ].filter((e) => idsCalendario.includes(e.projetoId));

  const contasNoCalendario = contas.filter((c) => aniversariosNoCalendario.includes(c.id));
  // Bolinha vermelha no menu "Calendário": há algo marcado para hoje entre os itens que o usuário deixou visíveis
  const hojeIsoApp = isoDe(new Date());
  // Some quando o usuário abre o calendário e volta se aparecer algo novo para hoje.
  const itensHoje = [...eventosCalendario, ...eventosAniversario(criancas, contasNoCalendario, [new Date().getFullYear()])]
    .filter((e) => e.data === hojeIsoApp && !calOcultos.includes(chaveFiltro(e)));
  const assinaturaHoje = itensHoje.length ? `${hojeIsoApp}#${itensHoje.map((e) => e.id).sort().join(",")}` : "";
  const eventoHoje = assinaturaHoje !== "" && calVisto[usuario.id] !== assinaturaHoje;

  const projetoAbertoComCapa = comCapa(projetoAberto);
  const fichaPessoa = (p) => ({ ...p, papeis: papeisPermitidos });
  const novaPessoa = (papel, projetosIniciais = []) => ({ nome: "", email: "", papel, projetos: projetosIniciais });
  const tecnicos = contas.filter((p) => p.papeis.some((x) => x === "psicologo" || x === "educador" || x === "coordenacao")).map((p) => p.nome);

  return (
    <DensityContext.Provider value={{ density, setDensity }}>
    <div className="mdca-root" style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: col.n900, minHeight: "100vh", background: col.secSoft }}>
      <GlobalStyle />
      <div className="app-shell" style={{ display: "flex", height: "100vh" }}>
        <Sidebar collapsed={collapsed} portais={portais} nav={nav} portal={portal} section={section} onNavigate={navegar} pendentes={pendentes} eventoHoje={eventoHoje} />
        <div className="app-shell-body" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Topbar
            crumbs={crumbs} collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)}
            usuario={usuario} pendentes={pendentes} onLogout={logout}
            onVerSolicitacoes={perm.administrar ? () => navegar("administrativo", "solicitacoes") : undefined}
            onAbrirPerfil={() => { setConfigTab("perfil"); setShowConfig(true); }}
            onAbrirConfig={() => { setConfigTab("preferencias"); setShowConfig(true); }}
            tema={tema} onAlternarTema={alternarTema}
          />

          <div className="app-shell-main" style={{ flex: 1, overflowY: "auto" }}>
            {!showConfig && (portal === "financeiro" || (secaoCadastros && podeAdministrarCategorias)) && erroOpcoesCategoria && erroOpcoesCategoria.status !== 403 && (
              <ErrorBanner message="Categoria salva. Não foi possível atualizar as opções de lançamento." onRetry={atualizarOpcoesCategoria} />
            )}
            {showConfig && (
              <ConfiguracoesScreen
                usuario={usuario} aba={configTab} onMudarAba={setConfigTab}
                onSalvarPerfil={salvarPerfil}
                density={density} onMudarDensidade={setDensity}
                tema={tema} onMudarTema={setTema}
                onAlterarFoto={alterarFoto} onRemoverFoto={removerFoto}
                notificacoes={usuario.notificacoesEmail ?? true}
                onToggleNotificacoes={() => setUsuario((u) => ({ ...u, notificacoesEmail: !(u.notificacoesEmail ?? true) }))}
                onTrocarSenha={trocarSenha}
                aniversarioNoCalendario={meuAniversarioNoCalendario} onToggleAniversario={alternarMeuAniversario}
              />
            )}
            {/* ---------------- FINANCEIRO ---------------- */}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "painel" && (
              <Suspense fallback={<div role="status" style={{ padding: sp.s5, color: col.n500 }}>Carregando o painel…</div>}>
                <PainelFinanceiro
                  nome={usuario.nome}
                  demonstrativo={false}
                  lancamentos={lancamentos}
                  projetos={projetosFinanceirosComCapa}
                  contasFinanceiras={contasFinanceiras}
                  carregarResumoPatrimonio={apiFinanceiro.carregarResumoPatrimonio}
                  onVerLancamentos={() => navegar("financeiro", "lancamentos")}
                  onAbrirLancamento={setLancamentoAberto}
                />
              </Suspense>
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "lancamentos" && (
              <LancamentosScreen lancamentos={lancamentos} projetos={projetosFinanceirosComCapa} categorias={categorias} contasFinanceiras={contasFinanceiras} podeLancar={podeLancar} onOpen={setLancamentoAberto} onNovo={() => setModal({ tipo: "lancamento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "projetos" && (
              <ProjetosScreen projetos={projetosFinanceirosComCapa} lancamentos={lancamentos} pessoas={contas} onAbrir={setProjetoAberto} onNovo={() => setModal({ tipo: "projeto" })} onToast={showToast} podeCriar={gestao} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "inventario" && (
              <InventarioScreen projetos={projetosFinanceirosComCapa} lancamentos={lancamentos} podeLancar={podeLancar} podeAdministrar={podeAdministrarCategorias} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "patrimonio" && (
              <PatrimonioScreen projetos={projetosFinanceirosComCapa} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "doacoes" && (
              <DoacoesScreen projetos={projetosFinanceirosComCapa} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "transparencia" && (
              <TransparenciaPublica podeAdministrar={podeAdministrarCategorias} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "orcamento" && (
              <OrcamentoScreen projetos={projetosFinanceirosComCapa} podeEditar={podeLancar} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && !donoDoPerfil && section === "prestacao" && (
              <PrestacaoContasScreen
                lancamentos={lancamentos} permitido={podePrestacao && prestacao.estado !== "sem_acesso"} onToast={showToast}
                relatorio={prestacao.relatorio || { itens: [] }}
                mes={mesPrestacao} onMudarMes={setMesPrestacao}
                onVoltarHome={() => navegar("financeiro", "painel")}
                // Sem relatório ainda, e sem erro: a primeira carga está a caminho.
                estado={prestacao.estado === "ok" && !prestacao.relatorio ? "carregando" : prestacao.estado}
                onTentarNovamente={() => { setPrestacao({ estado: "ok", relatorio: null }); carregarPrestacao(); }}
                solicitado={false}
                textoSemAcesso="Seu perfil não inclui a prestação de contas. Para ter acesso, fale com quem administra o sistema."
              />
            )}
            {!showConfig && !fichaProjeto && portal === "financeiro" && !projetoAberto && section === "auditoria" && (
              <AuditoriaScreen key={usuario.id} permitido={usuario.financeiro?.administrar === true} />
            )}
            {/* ---------------- ADMINISTRATIVO ---------------- */}
            {!showConfig && !fichaProjeto && !projetoAberto && !donoDoPerfil && secaoCadastros && (
              cadastrosFinanceiros || !podeAdministrarCategorias ? (
                <CategoriasScreen key={usuario.id} permitido={podeAdministrarCategorias && erroOpcoesCategoria?.status !== 403} onGravar={gravarCategoria} />
              ) : (
                <div style={{ display: "grid", gap: sp.s4, padding: sp.s5 }}>
                  <PageHeader title="Cadastros e padrões" />
                  <a href={ENDERECO_CADASTROS_FINANCEIROS} className="mdca-focus" style={{ ...type.destaque, color: col.g700, justifySelf: "start" }}>Financeiro</a>
                </div>
              )
            )}
            {!showConfig && !fichaProjeto && !projetoAberto && !donoDoPerfil && portal === "administrativo" && section === "acessos-financeiros" && (
              <AcessosFinanceirosScreen key={usuario.id} contas={contas} usuarioId={usuario.id} permitido={podeAdministrarCategorias} />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "painel" && (
              <PainelAdm nome={usuario.nome} projetos={gestao ? projetosComCapa : projetosDoUsuario} onAbrirProjeto={setProjetoAberto} onNovoProjeto={gestao ? () => setModal({ tipo: "projeto" }) : undefined} onAlterarCapa={gestao ? alterarCapa : undefined} />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "pessoas" && (
              <PessoasScreen
                pessoas={contas} projetos={projetosComCapa} onToast={showToast} fotoDe={fotoDe} onAbrir={(p) => setPerfilAberto({ tipo: "pessoa", id: p.id })}
                onNova={perm.administrar ? () => setModal({ tipo: "pessoa", payload: novaPessoa("educador") }) : undefined}
                onEditar={perm.administrar ? (p) => setModal({ tipo: "pessoa", payload: p }) : undefined}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "funcionarios" && (
              <EquipeScreen
                titulo="Funcionários" perfis={["financeiro", "administrativo"]} mostrarPerfil botao="Cadastrar funcionário"
                pessoas={contas} projetos={projetosComCapa} onToast={showToast} fotoDe={fotoDe} onAbrir={(p) => setPerfilAberto({ tipo: "pessoa", id: p.id })}
                onNova={perm.administrar ? () => setModal({ tipo: "pessoa", payload: novaPessoa("educador") }) : undefined}
                onEditar={perm.administrar ? (p) => setModal({ tipo: "pessoa", payload: p }) : undefined}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "psicologos" && (
              <EquipeScreen
                titulo="Psicólogos" perfis={["psicologo"]} botao="Cadastrar psicólogo"
                pessoas={contas} projetos={projetosComCapa} onToast={showToast} fotoDe={fotoDe} onAbrir={(p) => setPerfilAberto({ tipo: "pessoa", id: p.id })}
                onNova={perm.administrar ? () => setModal({ tipo: "pessoa", payload: novaPessoa("psicologo") }) : undefined}
                onEditar={perm.administrar ? (p) => setModal({ tipo: "pessoa", payload: p }) : undefined}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "criancas" && (
              <CriancasScreen
                criancas={criancas} projetos={projetosComCapa} onToast={showToast} fotoDe={fotoDe} onAbrir={perm.verCriancas ? (c) => setPerfilAberto({ tipo: "crianca", id: c.id }) : undefined}
                onNova={gestao ? () => setModal({ tipo: "crianca" }) : undefined}
                onEditar={gestao ? (c) => setModal({ tipo: "crianca", payload: c }) : undefined}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "administrativo" && !projetoAberto && !donoDoPerfil && section === "solicitacoes" && (
              <SolicitacoesScreen solicitacoes={solicitacoes} onAprovar={aprovarSolicitacao} onRecusar={recusarSolicitacao} onToast={showToast} />
            )}

            {/* ---------------- PSICOLOGIA ---------------- */}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && !donoDoPerfil && section === "atendimentos" && (
              <AtendimentosScreen atendimentos={atendimentos} projetos={projetosComCapa} onNovo={() => setModal({ tipo: "atendimento" })} onToast={showToast} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && !donoDoPerfil && section === "anamnese" && (
              <AnamneseScreen
                criancas={criancas}
                projetos={projetosComCapa}
                fichas={fichasPreenchidas}
                onSalvar={salvarFichaPreenchida}
                onToast={showToast}
              />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && !donoDoPerfil && section === "meusprojetos" && (
              <ProjetosScreen titulo="Meus projetos" projetos={projetosDoUsuario} lancamentos={podeFinanceiro ? lancamentos : []} pessoas={contas} onAbrir={setProjetoAberto} onToast={showToast} podeCriar={false} />
            )}
            {!showConfig && !fichaProjeto && portal === "psicologia" && !projetoAberto && !donoDoPerfil && section === "acesso" && (
              <SolicitarAcessoScreen usuario={usuario} solicitacoes={solicitacoes} onSolicitar={solicitarAcesso} />
            )}

            {/* ---------------- CALENDÁRIO E FICHAS ---------------- */}
            {!showConfig && !fichaProjeto && !projetoAberto && !donoDoPerfil && section === "calendario" && (
              <>
              <MarcarCalendarioVisto assinatura={assinaturaHoje} onVisto={marcarCalendarioVisto} />
              <CalendarioScreen eventos={eventosCalendario} projetos={projetosCalendario} criancas={criancas} pessoas={contasNoCalendario} ocultos={calOcultos} onMudarOcultos={mudarCalOcultos} onNovo={perm.verCriancas ? () => setModal({ tipo: "evento" }) : undefined} />
              </>
            )}
            {!showConfig && !fichaProjeto && !projetoAberto && !donoDoPerfil && section === "fichas" && (
              <FichasScreen fichas={fichasPreenchidas.filter((f) => f.modelo !== "evolucao" && f.modelo !== "anamnese")} criancas={criancas} pessoas={contas} onSalvar={salvarFichaPreenchida} onToast={showToast} />
            )}

            {/* ---------------- FICHA DE EVOLUÇÃO ---------------- */}
            {!showConfig && fichaProjeto && (
              <FichaEvolucaoScreen
                projeto={fichaProjeto} programas={projetos.map((p) => p.nome)} tecnicos={tecnicos}
                onVoltarPainel={() => { setFichaProjeto(null); setProjetoAberto(null); }}
                onVoltarProjeto={() => { setProjetoAberto(fichaProjeto); setFichaProjeto(null); }}
                onSalvar={salvarFichaEvolucao}
              />
            )}

            {/* ---------------- PERFIL DE CRIANÇA / FUNCIONÁRIO ---------------- */}
            {!showConfig && !fichaProjeto && !projetoAberto && donoDoPerfil && (() => {
              const { tipo, id } = perfilAberto;
              const alvoDe = (f) => FICHAS.find((m) => m.key === f.modelo)?.alvo;
              const doDono = fichasPreenchidas.filter((f) => f.modelo !== "evolucao" && alvoDe(f) === tipo && (f.alvos || []).includes(id));
              const contato = tipo === "crianca" ? contatos[id] : undefined;
              // Criança está em vários projetos: valem as matrículas ativas e,
              // enquanto não chegam, o vínculo antigo (`projetoId`).
              const idsDeProjeto = new Set([...(contato?.projetosIds || []), ...(donoDoPerfil.projetoId != null ? [donoDoPerfil.projetoId] : [])]);
              const projetosDoDono = tipo === "crianca"
                ? projetos.filter((p) => idsDeProjeto.has(p.id))
                : projetos.filter((p) => (donoDoPerfil.projetos || []).includes(p.id));
              const podeTrocarFoto = tipo === "crianca" ? gestao : perm.administrar || id === usuario.id;
              const podeEditar = tipo === "crianca" ? gestao : perm.administrar;
              return (
                <PerfilScreen
                  tipo={tipo} dono={contato ? { ...donoDoPerfil, telefoneResponsavel: contato.telefone } : donoDoPerfil} projetosDoDono={projetosDoDono} fichas={doDono}
                  fotos={fotosDaPessoa(fotos.galeria, tipo, id)} foto={fotoDe(tipo, id)}
                  podeTrocarFoto={podeTrocarFoto} onTrocarFoto={(arq) => trocarFotoDoPerfil(tipo, id, arq)} onRemoverFoto={() => removerFotoDoPerfil(tipo, id)}
                  onEditar={podeEditar ? () => setModal({ tipo: tipo === "crianca" ? "crianca" : "pessoa", payload: donoDoPerfil }) : undefined}
                  onVoltar={() => setPerfilAberto(null)} voltarRotulo={`Voltar para ${itemAtual?.label?.toLowerCase() || "a lista"}`}
                />
              );
            })()}

            {/* ---------------- DETALHE DE PROJETO ---------------- */}
            {!showConfig && !fichaProjeto && projetoAbertoComCapa && (
              <ProjetoDetalhe
                projeto={projetoAbertoComCapa} aba={abaProjeto} onMudarAba={setAbaProjeto}
                lancamentos={podeFinanceiro ? lancamentos : []}
                contasFinanceiras={contasFinanceiras}
                pessoas={contas} atendimentos={atendimentos}
                criancas={perm.verCriancas ? criancas : null} eventos={eventos}
                onAdicionarCrianca={gestao ? (p) => setModal({ tipo: "addCriancaProjeto", payload: p }) : undefined}
                onAdicionarFuncionario={gestao ? (p) => setModal({ tipo: "addFuncionarioProjeto", payload: p }) : undefined}
                onAdicionarEvento={perm.verCriancas ? (p) => setModal({ tipo: "evento", payload: p }) : undefined}
                onRemoverCrianca={gestao ? removerCriancaDoProjeto : undefined}
                onRemoverFuncionario={gestao ? removerPessoaDoProjeto : undefined}
                onRemoverEvento={perm.verCriancas ? (e) => setConfirm({ tipo: "evento", alvo: e }) : undefined}
                onVoltar={() => setProjetoAberto(null)}
                onAbrirLancamento={setLancamentoAberto}
                onNovoLancamento={podeLancar ? (p) => setModal({ tipo: "lancamento", payload: p }) : undefined}
                onNovaFicha={portal === "administrativo" && perm.preencherFichas ? setFichaProjeto : undefined}
                galeria={fotos.galeria.filter((f) => f.projetoId === projetoAberto.id)} fotoDe={fotoDe}
                podeFotos={perm.verCriancas} podeRemoverFoto={(f) => gestao || f.autor === usuario.nome}
                onAdicionarFotos={adicionarFotosAoProjeto} onRemoverFoto={removerFotoDoProjeto}
                chamadas={chamadas.filter((c) => c.projetoId === projetoAberto.id)}
                onFazerChamada={perm.verCriancas ? finalizarChamada : undefined}
                onConfigurar={gestao ? (p) => setModal({ tipo: "configProjeto", payload: p }) : undefined}
                onToast={showToast}
                podeLancar={podeLancar}
              />
            )}
          </div>
        </div>

        {lancamentoAberto && (
          <SidePanelLancamento
            record={lancamentoAberto} projetos={projetosFinanceirosComCapa} categorias={categorias} contasFinanceiras={contasFinanceiras} podeEditar={podeLancar}
            onClose={() => setLancamentoAberto(null)} onSave={salvarLancamento}
            onProjetoEscolhido={garantirContas} onBaixarComprovante={baixarComprovante}
            onRequestDelete={(r) => setConfirm({ tipo: "lancamento", alvo: r })}
          />
        )}

        {modal?.tipo === "lancamento" && (
          <NovoLancamentoModal projetos={projetosFinanceirosComCapa} categorias={categorias} contasFinanceiras={contasFinanceiras} projetoInicial={modal.payload} onProjetoEscolhido={garantirContas} onCancel={() => setModal(null)} onCreate={criarLancamento} />
        )}
        {orcamentoPendente && (
          <AlertaExcessoOrcamento
            avaliacao={orcamentoPendente.avaliacao}
            gravando={confirmandoOrcamento}
            onCancel={() => { if (!confirmandoOrcamento) setOrcamentoPendente(null); }}
            onConfirm={confirmarLancamentoExcedente}
          />
        )}
        {modal?.tipo === "pessoa" && (
          <NovaPessoaModal projetos={projetosComCapa} pessoa={modal.payload} papeis={fichaPessoa(modal.payload).papeis} rotuloPapel={ROTULO_PAPEL} onCancel={() => setModal(null)} onSave={salvarPessoa} />
        )}
        {modal?.tipo === "crianca" && (
          <NovaCriancaModal carregarContato={carregarContato} crianca={modal.payload} projetoInicial={modal.projetoInicial} onCancel={() => setModal(null)} onSave={salvarCrianca} />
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
            itens={contas.filter((p) => !(p.projetos || []).includes(modal.payload.id)).map((p) => ({ id: p.id, nome: p.nome, sub: ROTULO_PAPEL[p.papel] || PERFIS[p.perfil]?.label }))}
            vazio="Todos os funcionários cadastrados já estão neste projeto."
            rotuloCriar={perm.administrar ? "Cadastrar novo funcionário neste projeto" : undefined}
            onCriarNovo={perm.administrar ? () => setModal({ tipo: "pessoa", payload: novaPessoa("educador", [modal.payload.id]) }) : undefined}
            onCancel={() => setModal(null)} onConfirm={(ids) => adicionarPessoasAoProjeto(modal.payload, ids)}
          />
        )}
        {modal?.tipo === "projeto" && (
          <NovoProjetoModal eixos={eixos} pessoas={contas} onCancel={() => setModal(null)} onCreate={criarProjeto} />
        )}
        {modal?.tipo === "configProjeto" && (
          <ConfigProjetoModal projeto={comCapa(modal.payload)} pessoas={contas} onCancel={() => setModal(null)} onSave={salvarProjeto} onToast={showToast} />
        )}
        {modal?.tipo === "evento" && (
          <NovoEventoModal projetos={modal.payload ? [modal.payload] : projetosCalendario} onCancel={() => setModal(null)} onCreate={criarEvento} />
        )}
        {modal?.tipo === "atendimento" && (
          <NovoAtendimentoModal
            projetos={projetosDoUsuario} usuario={usuario}
            onCancel={() => setModal(null)}
            onCreate={criarAtendimento}
          />
        )}

        {confirm && (
          <Modal
            title={confirm.tipo === "lancamento" ? "Excluir este lançamento?" : confirm.tipo === "evento" ? `Excluir o evento "${confirm.alvo.titulo}"?` : `Remover ${confirm.alvo.nome}?`}
            message={confirm.tipo === "evento" ? "O evento sai do calendário. Você poderá desfazer logo em seguida." : confirm.tipo === "lancamento" ? "O lançamento sai da lista e dos totais. Você poderá desfazer logo em seguida." : "A pessoa perde o acesso ao sistema (o cadastro e o histórico ficam). Você poderá desfazer logo em seguida."}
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
      input:focus, select:focus, textarea:focus { outline: none; border-color: ${col.g400} !important; box-shadow: 0 0 0 2px ${col.g100}; }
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
      @media print {
        :root, :root[data-theme="light"], :root[data-theme="dark"] {
          ${cssVars(PALETA_CLARA)}
          --c-sec: #FFFFFF;
          --c-secSoft: #FFFFFF;
          color-scheme: light;
        }
        html, body, #root, .mdca-root {
          background: #FFFFFF !important;
          color: #141715 !important;
          height: auto !important;
          min-height: 0 !important;
          overflow: visible !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .app-shell, .app-shell-body, .app-shell-main {
          display: block !important;
          height: auto !important;
          overflow: visible !important;
        }
        .app-sidebar, .app-topbar {
          display: none !important;
        }
      }
    `}</style>
  );
}
