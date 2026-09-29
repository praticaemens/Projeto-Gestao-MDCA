import { useEffect, useMemo, useState } from "react";

import "./design-system/components.css";
import "./shell/shell.css";

import { LoginScreen } from "./shell/LoginScreen.jsx";
import { Sidebar } from "./shell/Sidebar.jsx";
import { Topbar } from "./shell/Topbar.jsx";

import { Modal } from "./design-system/Modal.jsx";
import { Toast } from "./design-system/Toast.jsx";

import { PainelFinanceiro } from "./portals/financeiro/PainelFinanceiro.jsx";
import { LancamentosScreen } from "./portals/financeiro/LancamentosScreen.jsx";
import { ProjetosScreen } from "./portals/financeiro/ProjetosScreen.jsx";
import { ProjetoDetalhe } from "./portals/financeiro/ProjetoDetalhe.jsx";
import { PrestacaoContasScreen } from "./portals/financeiro/PrestacaoContasScreen.jsx";
import { LancamentoPanel } from "./portals/financeiro/LancamentoPanel.jsx";

import { PainelAdm } from "./portals/administrativo/PainelAdm.jsx";
import { PessoasScreen } from "./portals/administrativo/PessoasScreen.jsx";
import { SolicitacoesScreen } from "./portals/administrativo/SolicitacoesScreen.jsx";

import { AtendimentosScreen } from "./portals/psicologia/AtendimentosScreen.jsx";
import { SolicitarAcessoScreen } from "./portals/psicologia/SolicitarAcessoScreen.jsx";

import { ConfiguracoesScreen } from "./portals/ConfiguracoesScreen.jsx";

import {
  NovoLancamentoModal,
  NovaPessoaModal,
  NovoProjetoModal,
  NovoAtendimentoModal,
} from "./portals/modals.jsx";

import { useHashRoute, navigate } from "./lib/router.js";
import { useTheme, useDensity } from "./lib/theme.js";
import { hoje } from "./lib/format.js";
import {
  CONTAS_INICIAIS,
  PROJETOS_INICIAIS,
  LANCAMENTOS_INICIAIS,
  ATENDIMENTOS_INICIAIS,
  NAV,
  PERFIS,
} from "./data/seed.js";

/**
 * MDCA · plataforma de gestão.
 *
 * A rota vive no hash (regra 8: "Toda tela tem endereço próprio.
 * Voltar do navegador funciona sempre, inclusive fechando painéis
 * e modais").
 *
 * Estados globais aqui, telas em src/portals/, primitivos em
 * src/design-system/ (regra 14.3: biblioteca compartilhada).
 */
// Chave de seção (NAV) que lista projetos em cada portal — psicologia usa
// "meusprojetos" (escopo restrito), os demais usam "projetos".
function secaoProjetos(portal) {
  return portal === "psicologia" ? "meusprojetos" : "projetos";
}

export default function App() {
  const [contas, setContas] = useState(CONTAS_INICIAIS);
  const [usuario, setUsuario] = useState(null);
  const [collapsed, setCollapsed] = useState(false);

  const [projetos, setProjetos] = useState(PROJETOS_INICIAIS);
  const [lancamentos, setLancamentos] = useState(LANCAMENTOS_INICIAIS);
  const [atendimentos, setAtendimentos] = useState(ATENDIMENTOS_INICIAIS);
  const [solicitacoes, setSolicitacoes] = useState([]);

  const [lancamentoAberto, setLancamentoAberto] = useState(null);
  const [modal, setModal] = useState(null); // { tipo, payload }
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [desfazer, setDesfazer] = useState(null);

  const [showConfig, setShowConfig] = useState(false);
  const [configTab, setConfigTab] = useState("perfil");

  const [theme, setTheme] = useTheme();
  const [density, setDensity] = useDensity();

  const route = useHashRoute();

  // Rota inicial ao logar
  useEffect(() => {
    if (!usuario) return;
    if (route.portal && usuario.acessos.includes(route.portal)) return;
    const primeiro = usuario.acessos[0];
    if (primeiro) navigate(primeiro, NAV[primeiro].items[0].key);
  }, [usuario, route.portal]);

  // Toast auto-fecha em 4 s (regra 7.4)
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (message, undo) => setToast({ message, undo: !!undo });

  const portais = usuario ? usuario.acessos : [];
  const ehAdm = usuario?.acessos.includes("administrativo");
  const podeFinanceiro = usuario?.acessos.includes("financeiro");
  const pendentes = solicitacoes.filter((s) => s.status === "Pendente").length;

  const projetosDoUsuario = useMemo(
    () => projetos.filter((p) => (usuario?.projetos || []).includes(p.id)),
    [projetos, usuario]
  );

  // Psicologia só enxerga os projetos em que está alocado (regra 8: acesso
  // por projeto); financeiro/administrativo enxergam todos.
  const projetoAberto = useMemo(() => {
    if (!route.id) return null;
    const escopo = route.portal === "psicologia" ? projetosDoUsuario : projetos;
    return escopo.find((p) => String(p.id) === route.id) || null;
  }, [route.id, route.portal, projetos, projetosDoUsuario]);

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
    navigate(primeiro, NAV[primeiro].items[0].key);
    setShowConfig(false);
  }
  function logout() {
    setUsuario(null);
    setLancamentoAberto(null);
    window.location.hash = "";
  }

  function navegar(p, s) {
    navigate(p, s);
    setShowConfig(false);
  }

  function abrirProjeto(p) {
    navigate(route.portal, secaoProjetos(route.portal), p.id);
  }
  function voltarProjetos() {
    navigate(route.portal, secaoProjetos(route.portal));
  }

  function buscarGlobal(query) {
    const q = query.trim().toLowerCase();
    if (!q) return;

    const projetosBusca = ehAdm || podeFinanceiro ? projetos : projetosDoUsuario;
    const projetoAlvo = projetosBusca.find((p) => p.nome.toLowerCase().includes(q));
    if (projetoAlvo) {
      abrirProjeto(projetoAlvo);
      setShowConfig(false);
      return;
    }

    if (ehAdm) {
      const pessoaAlvo = contas.find(
        (c) => c.nome.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)
      );
      if (pessoaAlvo) {
        navigate("administrativo", "pessoas", null, { pes_q: pessoaAlvo.nome });
        setShowConfig(false);
        return;
      }
    }

    if (podeFinanceiro || ehAdm) {
      const lancamentoAlvo = lancamentos.find((l) => l.descricao.toLowerCase().includes(q));
      if (lancamentoAlvo) {
        navigate("financeiro", "lancamentos", null, { lanc_q: lancamentoAlvo.descricao });
        setShowConfig(false);
        return;
      }
    }

    showToast(`Nada encontrado para "${query}".`);
  }

  /* ---- lançamentos ---- */
  function criarLancamento(novo) {
    setLancamentos((l) => [novo, ...l]);
    setModal(null);
    showToast("Lançamento registrado.");
  }
  function salvarLancamento(up) {
    setLancamentos((l) => l.map((x) => (x.id === up.id ? up : x)));
    setLancamentoAberto(null);
    showToast("Alterações salvas.");
  }

  /* ---- pessoas ---- */
  function salvarPessoa(p) {
    setContas((c) =>
      c.some((x) => x.id === p.id) ? c.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...c, p]
    );
    setModal(null);
    showToast(`${p.nome} salvo.`);
  }

  /* ---- solicitações ---- */
  function solicitarAcesso(acesso, justificativa) {
    setSolicitacoes((s) => [
      {
        id: Date.now(),
        data: hoje(),
        nome: usuario.nome,
        email: usuario.email,
        acesso,
        justificativa,
        status: "Pendente",
      },
      ...s,
    ]);
    showToast("Solicitação enviada à coordenação administrativa.");
  }
  function aprovarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Aprovado" } : x)));
    setContas((cs) =>
      cs.map((c) =>
        c.email === s.email && !c.acessos.includes(s.acesso)
          ? { ...c, acessos: [...c.acessos, s.acesso] }
          : c
      )
    );
    showToast(`Acesso ${PERFIS[s.acesso]?.label || s.acesso} liberado para ${s.nome}.`);
  }
  function recusarSolicitacao(s) {
    setSolicitacoes((list) => list.map((x) => (x.id === s.id ? { ...x, status: "Recusado" } : x)));
    showToast("Solicitação recusada.");
  }

  /* ---- exclusões ---- */
  function confirmarExclusao() {
    const { tipo, alvo } = confirm;
    if (tipo === "lancamento") {
      setDesfazer({ tipo, dados: [alvo] });
      setLancamentos((l) => l.filter((x) => x.id !== alvo.id));
      setLancamentoAberto(null);
      showToast("Lançamento excluído.", true);
    } else if (tipo === "pessoa") {
      setDesfazer({ tipo, dados: [alvo] });
      setContas((c) => c.filter((x) => x.id !== alvo.id));
      showToast(`${alvo.nome} removido.`, true);
    }
    setConfirm(null);
  }
  function undo() {
    if (!desfazer) return;
    if (desfazer.tipo === "lancamento") {
      setLancamentos((l) => [...l, ...desfazer.dados].sort((a, b) => a.id - b.id));
    }
    if (desfazer.tipo === "pessoa") {
      setContas((c) => [...c, ...desfazer.dados]);
    }
    setDesfazer(null);
    setToast(null);
  }

  if (!usuario) return <LoginScreen contas={contas} onLogin={login} />;

  const portal = route.portal || usuario.acessos[0];
  const section = route.section || NAV[portal]?.items[0]?.key;

  const crumbs = showConfig
    ? ["Configurações"]
    : [
        NAV[portal]?.label || "",
        NAV[portal]?.items.find((i) => i.key === section)?.label || "",
        ...(projetoAberto ? [projetoAberto.nome] : []),
      ].filter(Boolean);

  return (
    <>
      <a href="#/" className="skip-link">Pular para o conteúdo</a>
      <div className="shell">
        <Sidebar
          collapsed={collapsed}
          portais={portais}
          portal={portal}
          section={section}
          onNavigate={navegar}
        />

        <div className="shell__main">
          <Topbar
            crumbs={crumbs}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            usuario={usuario}
            pendentes={ehAdm ? pendentes : 0}
            onLogout={logout}
            onVerSolicitacoes={ehAdm ? () => navegar("administrativo", "solicitacoes") : undefined}
            onAbrirPerfil={() => { setConfigTab("perfil"); setShowConfig(true); }}
            onAbrirConfig={() => { setConfigTab("preferencias"); setShowConfig(true); }}
            onBuscar={buscarGlobal}
            theme={theme}
            onChangeTheme={setTheme}
            density={density}
            onChangeDensity={setDensity}
          />

          <main id="conteudo" className="shell__content">
            {showConfig && (
              <ConfiguracoesScreen
                usuario={usuario}
                aba={configTab}
                onMudarAba={setConfigTab}
                onSalvarPerfil={(nome) => { atualizarConta(usuario.id, { nome }); showToast("Perfil atualizado."); }}
                theme={theme}
                onMudarTheme={setTheme}
                density={density}
                onMudarDensidade={setDensity}
                notificacoes={usuario.notificacoesEmail ?? true}
                onToggleNotificacoes={() =>
                  atualizarConta(usuario.id, {
                    notificacoesEmail: !(usuario.notificacoesEmail ?? true),
                  })
                }
                onTrocarSenha={trocarSenha}
              />
            )}

            {/* Financeiro */}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "painel" && (
              <PainelFinanceiro
                lancamentos={lancamentos}
                projetos={projetos}
                onVerLancamentos={() => navegar("financeiro", "lancamentos")}
                onAbrirProjeto={abrirProjeto}
              />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "lancamentos" && (
              <LancamentosScreen
                lancamentos={lancamentos}
                projetos={projetos}
                onOpen={setLancamentoAberto}
                onNovo={() => setModal({ tipo: "lancamento" })}
                onToast={showToast}
              />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen
                projetos={projetos}
                lancamentos={lancamentos}
                pessoas={contas}
                onAbrir={abrirProjeto}
                onNovo={() => setModal({ tipo: "projeto" })}
                onToast={showToast}
                podeCriar={ehAdm}
              />
            )}
            {!showConfig && portal === "financeiro" && !projetoAberto && section === "prestacao" && (
              <PrestacaoContasScreen
                lancamentos={lancamentos}
                permitido={ehAdm}
                onToast={showToast}
                solicitado={solicitacoes.some(
                  (s) => s.email === usuario.email && s.acesso === "administrativo" && s.status === "Pendente"
                )}
                onSolicitar={() => solicitarAcesso("administrativo", "Acesso à prestação de contas")}
              />
            )}

            {/* Administrativo */}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "painel" && (
              <PainelAdm
                pessoas={contas}
                projetos={projetos}
                solicitacoes={solicitacoes}
                onIrSolicitacoes={() => navegar("administrativo", "solicitacoes")}
                onIrPessoas={() => navegar("administrativo", "pessoas")}
              />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "pessoas" && (
              <PessoasScreen
                pessoas={contas}
                projetos={projetos}
                onToast={showToast}
                onNova={() => setModal({ tipo: "pessoa" })}
                onEditar={(p) => setModal({ tipo: "pessoa", payload: p })}
                onExcluir={(p) => setConfirm({ tipo: "pessoa", alvo: p })}
              />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "solicitacoes" && (
              <SolicitacoesScreen
                solicitacoes={solicitacoes}
                onAprovar={aprovarSolicitacao}
                onRecusar={recusarSolicitacao}
                onToast={showToast}
              />
            )}
            {!showConfig && portal === "administrativo" && !projetoAberto && section === "projetos" && (
              <ProjetosScreen
                urlNs="aproj"
                projetos={projetos}
                lancamentos={lancamentos}
                pessoas={contas}
                onAbrir={abrirProjeto}
                onNovo={() => setModal({ tipo: "projeto" })}
                onToast={showToast}
                podeCriar
              />
            )}

            {/* Psicologia */}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "atendimentos" && (
              <AtendimentosScreen
                atendimentos={atendimentos}
                projetos={projetos}
                usuario={usuario}
                onNovo={() => setModal({ tipo: "atendimento" })}
                onToast={showToast}
              />
            )}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "meusprojetos" && (
              <ProjetosScreen
                urlNs="mproj"
                projetos={projetosDoUsuario}
                lancamentos={podeFinanceiro || ehAdm ? lancamentos : []}
                pessoas={contas}
                onAbrir={abrirProjeto}
                onToast={showToast}
                podeCriar={false}
              />
            )}
            {!showConfig && portal === "psicologia" && !projetoAberto && section === "acesso" && (
              <SolicitarAcessoScreen
                usuario={usuario}
                solicitacoes={solicitacoes}
                onSolicitar={solicitarAcesso}
              />
            )}

            {/* Detalhe do projeto */}
            {!showConfig && projetoAberto && (
              <ProjetoDetalhe
                projeto={projetoAberto}
                lancamentos={podeFinanceiro || ehAdm ? lancamentos : []}
                pessoas={contas}
                atendimentos={atendimentos}
                onVoltar={voltarProjetos}
                onAbrirLancamento={setLancamentoAberto}
                onNovoLancamento={(p) => setModal({ tipo: "lancamento", payload: p })}
                onToast={showToast}
                podeLancar={podeFinanceiro}
              />
            )}
          </main>
        </div>

        {lancamentoAberto && (
          <LancamentoPanel
            record={lancamentoAberto}
            projetos={projetos}
            podeEditar={podeFinanceiro}
            onClose={() => setLancamentoAberto(null)}
            onSave={salvarLancamento}
            onRequestDelete={(r) => setConfirm({ tipo: "lancamento", alvo: r })}
          />
        )}

        {modal?.tipo === "lancamento" && (
          <NovoLancamentoModal
            projetos={projetos}
            projetoInicial={modal.payload}
            onCancel={() => setModal(null)}
            onCreate={criarLancamento}
          />
        )}
        {modal?.tipo === "pessoa" && (
          <NovaPessoaModal
            projetos={projetos}
            pessoa={modal.payload}
            onCancel={() => setModal(null)}
            onSave={salvarPessoa}
          />
        )}
        {modal?.tipo === "projeto" && (
          <NovoProjetoModal
            onCancel={() => setModal(null)}
            onCreate={(p) => {
              setProjetos((l) => [...l, p]);
              setModal(null);
              showToast("Projeto criado.");
            }}
          />
        )}
        {modal?.tipo === "atendimento" && (
          <NovoAtendimentoModal
            projetos={projetosDoUsuario.length ? projetosDoUsuario : projetos}
            usuario={usuario}
            onCancel={() => setModal(null)}
            onCreate={(a) => {
              setAtendimentos((l) => [a, ...l]);
              setModal(null);
              showToast("Atendimento registrado.");
            }}
          />
        )}

        {confirm && (
          <Modal
            title={
              confirm.tipo === "lancamento"
                ? "Excluir este lançamento?"
                : `Remover ${confirm.alvo.nome}?`
            }
            message="A ação não pode ser desfeita."
            confirmLabel={confirm.tipo === "lancamento" ? "Excluir" : "Remover"}
            onCancel={() => setConfirm(null)}
            onConfirm={confirmarExclusao}
          />
        )}

        <Toast toast={toast} onUndo={undo} />
      </div>
    </>
  );
}
