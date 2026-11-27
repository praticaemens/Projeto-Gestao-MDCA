import { useRef, useState } from "react";
import { col, type, sp, radius, shadow } from "../../design/tokens.js";
import { Button, Field, PageHeader, Avatar, Card } from "../../components/ui.jsx";
import { inputStyle } from "../../components/inputStyle.js";
import { Tag, PerfilTag } from "../../components/status.jsx";
import { ErrorBanner } from "../../components/feedback.jsx";
import { Toggle, SettingRow } from "../../components/controls.jsx";
import { Camera, Trash2, Sun, Moon, Rows3, Rows2, KeyRound } from "lucide-react";

export function ConfiguracoesScreen({ usuario, aba, onMudarAba, onSalvarPerfil, density, onMudarDensidade, tema, onMudarTema, onAlterarFoto, onRemoverFoto, notificacoes, onToggleNotificacoes, onTrocarSenha, aniversarioNoCalendario = false, onToggleAniversario }) {
  const fotoInputRef = useRef(null);
  const [nome, setNome] = useState(usuario.nome);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [erroSenha, setErroSenha] = useState(null);

  async function salvarSenha() {
    if (!senhaAtual || !senhaNova) { setErroSenha("Preencha os dois campos."); return; }
    // Devolve a mensagem de erro do servidor, ou nada quando trocou.
    const falha = await onTrocarSenha(senhaAtual, senhaNova);
    if (falha) { setErroSenha(falha); return; }
    setErroSenha(null);
    setSenhaAtual(""); setSenhaNova("");
  }

  const abas = [
    { key: "perfil", label: "Perfil" },
    { key: "preferencias", label: "Preferências" },
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5, maxWidth: 720 }}>
      <PageHeader title="Configurações" subtitle="Sua conta e preferências de exibição" />

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => onMudarAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "perfil" && (
        <Card padding={sp.s5}>
          <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: sp.s4, flexWrap: "wrap" }}>
              <Avatar nome={usuario.nome} foto={usuario.foto} size={88} borda={3} />
              <div style={{ display: "flex", flexDirection: "column", gap: sp.s2 }}>
                <input ref={fotoInputRef} type="file" accept="image/*" hidden onChange={(e) => { const arq = e.target.files?.[0]; if (arq) onAlterarFoto(arq); e.target.value = ""; }} />
                <div style={{ display: "flex", gap: sp.s2, flexWrap: "wrap" }}>
                  <Button variant="secundario" icon={Camera} onClick={() => fotoInputRef.current?.click()}>{usuario.foto ? "Trocar foto" : "Adicionar foto"}</Button>
                  {usuario.foto && <Button variant="destrutivo" icon={Trash2} onClick={onRemoverFoto}>Remover foto</Button>}
                </div>
                <span style={{ ...type.legenda, color: col.n500 }}>JPG ou PNG, até 5 MB. A foto é recortada em formato quadrado.</span>
              </div>
            </div>
            <Field label="Nome de exibição">
              <input className="mdca-focus" style={inputStyle(false)} value={nome} onChange={(e) => setNome(e.target.value)} />
            </Field>
            <Field label="E-mail">
              <input disabled style={{ ...inputStyle(false), background: col.n50, color: col.n500 }} value={usuario.email} readOnly />
            </Field>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s1 }}>
              <label style={{ ...type.destaque, color: col.n900 }}>Perfil de acesso</label>
              <div style={{ display: "flex", gap: sp.s2 }}>
                <PerfilTag perfil={usuario.perfil} />
                {usuario.superior && <Tag label="ADM superior" tone={{ bg: col.g50, text: col.g700, border: col.g100 }} />}
              </div>
            </div>
            <div><Button variant="primario" onClick={() => onSalvarPerfil(nome.trim())} disabled={!nome.trim() || nome.trim() === usuario.nome}>Salvar perfil</Button></div>
          </div>
        </Card>
      )}

      {aba === "preferencias" && (
        <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
          <Card>
            <SettingRow title="Aparência" description="Escolha entre o tema claro e o escuro. A escolha fica salva neste navegador.">
              <div style={{ display: "flex", gap: 4, background: col.secSoft, borderRadius: radius.r2, padding: 3 }}>
                {[{ v: "light", rotulo: "Claro", I: Sun }, { v: "dark", rotulo: "Escuro", I: Moon }].map(({ v, rotulo, I }) => (
                  <button key={v} className="mdca-focus" aria-pressed={tema === v} onClick={() => onMudarTema(v)} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: tema === v ? col.n0 : "transparent", boxShadow: tema === v ? shadow.s1 : "none", ...type.corpoCompacto, color: tema === v ? col.n900 : col.n500 }}>
                    <I size={14} /> {rotulo}
                  </button>
                ))}
              </div>
            </SettingRow>
            <div style={{ borderTop: `1px solid ${col.n100}` }} />
            <SettingRow title="Densidade da interface" description="Compacta cabe mais linhas na tela; padrão dá mais espaço para os alvos de toque.">
              <div style={{ display: "flex", gap: 4, background: col.secSoft, borderRadius: radius.r2, padding: 3 }}>
                <button className="mdca-focus" onClick={() => onMudarDensidade("padrao")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "padrao" ? col.n0 : "transparent", boxShadow: density === "padrao" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "padrao" ? col.n900 : col.n500 }}>
                  <Rows3 size={14} /> Padrão
                </button>
                <button className="mdca-focus" onClick={() => onMudarDensidade("compacta")} style={{ display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: radius.r1, background: density === "compacta" ? col.n0 : "transparent", boxShadow: density === "compacta" ? shadow.s1 : "none", ...type.corpoCompacto, color: density === "compacta" ? col.n900 : col.n500 }}>
                  <Rows2 size={14} /> Compacta
                </button>
              </div>
            </SettingRow>
            <div style={{ borderTop: `1px solid ${col.n100}` }} />
            <SettingRow title="Notificações por e-mail" description="Receber um resumo quando houver pendências no seu portal.">
              <Toggle checked={notificacoes} onChange={onToggleNotificacoes} />
            </SettingRow>
            {onToggleAniversario && (
              <>
                <div style={{ borderTop: `1px solid ${col.n100}` }} />
                <SettingRow title="Meu aniversário no calendário geral" description="Mostra seu nome e o dia do seu aniversário no calendário. Fica desativado até você ligar.">
                  <Toggle checked={aniversarioNoCalendario} onChange={onToggleAniversario} />
                </SettingRow>
              </>
            )}
          </Card>

          <Card padding={sp.s5}>
            <h3 style={{ ...type.t3, color: col.n900, margin: "0 0 4px" }}>Trocar senha</h3>
            <p style={{ ...type.legenda, color: col.n500, margin: "0 0 16px" }}>Confirme a senha atual para definir uma nova.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: sp.s4 }}>
              {erroSenha && <ErrorBanner message={erroSenha} onRetry={salvarSenha} />}
              <div style={{ display: "flex", gap: sp.s3, flexWrap: "wrap" }}>
                <Field label="Senha atual">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
                </Field>
                <Field label="Nova senha">
                  <input className="mdca-focus" type="password" autoComplete="off" style={inputStyle(false)} value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} />
                </Field>
              </div>
              <div><Button variant="secundario" icon={KeyRound} onClick={salvarSenha}>Atualizar senha</Button></div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
