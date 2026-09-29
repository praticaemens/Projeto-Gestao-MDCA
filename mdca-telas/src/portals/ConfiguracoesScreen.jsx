import { useState } from "react";
import { Card } from "../design-system/Card.jsx";
import { Button } from "../design-system/Button.jsx";
import { PageHeader } from "../design-system/PageHeader.jsx";
import { Field, Input } from "../design-system/Field.jsx";
import { Toggle } from "../design-system/Toggle.jsx";
import { PerfilTag, Tag } from "../design-system/Tag.jsx";
import { ErrorBanner } from "../design-system/EmptyState.jsx";
import { Icon } from "../design-system/Icon.jsx";

/**
 * Preferências ficam no menu do avatar (tema/densidade), mas
 * repetimos aqui num painel completo com controle explícito.
 */
export function ConfiguracoesScreen({
  usuario,
  aba,
  onMudarAba,
  onSalvarPerfil,
  theme,
  onMudarTheme,
  density,
  onMudarDensidade,
  notificacoes,
  onToggleNotificacoes,
  onTrocarSenha,
}) {
  const [nome, setNome] = useState(usuario.nome);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [erroSenha, setErroSenha] = useState(null);

  function salvarSenha() {
    if (!senhaAtual || !senhaNova) { setErroSenha("Preencha os dois campos."); return; }
    const ok = onTrocarSenha(senhaAtual, senhaNova);
    if (!ok) { setErroSenha("Senha atual incorreta."); return; }
    setErroSenha(null);
    setSenhaAtual(""); setSenhaNova("");
  }

  const abas = [
    { key: "perfil", label: "Perfil" },
    { key: "preferencias", label: "Preferências" },
  ];

  return (
    <div className="ds-page" style={{ maxWidth: 720 }}>
      <PageHeader title="Configurações" subtitle="Sua conta e preferências de exibição" />

      <div role="tablist" aria-label="Configurações" className="ds-tabs">
        {abas.map((a) => (
          <button
            key={a.key}
            role="tab"
            aria-selected={aba === a.key}
            onClick={() => onMudarAba(a.key)}
            className="ds-tabs__item"
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "perfil" && (
        <Card pad>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <Field label="Nome de exibição">
              {({ id, ...aria }) => (
                <Input id={id} value={nome} onChange={(e) => setNome(e.target.value)} {...aria} />
              )}
            </Field>
            <Field label="E-mail">
              {({ id, ...aria }) => (
                <Input id={id} disabled value={usuario.email} readOnly {...aria} />
              )}
            </Field>
            <div className="ds-field">
              <label className="ds-field__label">Perfil de acesso</label>
              <div style={{ display: "flex", gap: "var(--space-2)" }}>
                <PerfilTag perfil={usuario.perfil} />
                {usuario.superior && <Tag tone="accent" label="ADM superior" />}
              </div>
            </div>
            <div>
              <Button
                variant="primario"
                onClick={() => onSalvarPerfil(nome)}
                disabled={!nome.trim() || nome === usuario.nome}
              >
                Salvar perfil
              </Button>
            </div>
          </div>
        </Card>
      )}

      {aba === "preferencias" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <Card>
            <SettingRow
              title="Tema"
              description="Segue as preferências do sistema por padrão. A escolha manual sobrescreve e fica salva."
            >
              <div className="ds-seg" role="tablist" aria-label="Tema">
                {[
                  { key: "light",  icon: "sun",     label: "Claro" },
                  { key: "system", icon: "monitor", label: "Sistema" },
                  { key: "dark",   icon: "moon",    label: "Escuro" },
                ].map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    className="ds-seg__item"
                    aria-pressed={theme === o.key ? "true" : "false"}
                    onClick={() => onMudarTheme(o.key)}
                  >
                    <Icon name={o.icon} size={14} /> {o.label}
                  </button>
                ))}
              </div>
            </SettingRow>
            <hr className="ds-divider" />
            <SettingRow
              title="Densidade da interface"
              description="Compacta cabe mais linhas na tela; padrão dá mais espaço para os alvos de toque."
            >
              <div className="ds-seg" role="tablist" aria-label="Densidade">
                <button
                  type="button"
                  className="ds-seg__item"
                  aria-pressed={density === "padrao" ? "true" : "false"}
                  onClick={() => onMudarDensidade("padrao")}
                >
                  <Icon name="rows-3" size={14} /> Padrão
                </button>
                <button
                  type="button"
                  className="ds-seg__item"
                  aria-pressed={density === "compacta" ? "true" : "false"}
                  onClick={() => onMudarDensidade("compacta")}
                >
                  <Icon name="rows-2" size={14} /> Compacta
                </button>
              </div>
            </SettingRow>
            <hr className="ds-divider" />
            <SettingRow
              title="Notificações por e-mail"
              description="Receber um resumo quando houver pendências no seu portal."
            >
              <Toggle
                checked={notificacoes}
                onChange={onToggleNotificacoes}
                label="Notificações por e-mail"
              />
            </SettingRow>
          </Card>

          <Card pad>
            <h2 className="ds-t3" style={{ margin: "0 0 4px" }}>Trocar senha</h2>
            <p className="ds-caption" style={{ margin: "0 0 16px" }}>
              Confirme a senha atual para definir uma nova.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              {erroSenha && <ErrorBanner message={erroSenha} onRetry={salvarSenha} />}
              <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
                <Field label="Senha atual">
                  {({ id, ...aria }) => (
                    <Input
                      id={id}
                      type="password"
                      autoComplete="current-password"
                      value={senhaAtual}
                      onChange={(e) => setSenhaAtual(e.target.value)}
                      {...aria}
                    />
                  )}
                </Field>
                <Field label="Nova senha">
                  {({ id, ...aria }) => (
                    <Input
                      id={id}
                      type="password"
                      autoComplete="new-password"
                      value={senhaNova}
                      onChange={(e) => setSenhaNova(e.target.value)}
                      {...aria}
                    />
                  )}
                </Field>
              </div>
              <div>
                <Button variant="secundario" icon="key" onClick={salvarSenha}>Atualizar senha</Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function SettingRow({ title, description, children }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-5)",
        padding: "var(--space-4) var(--space-5)",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 420 }}>
        <span className="ds-destaque">{title}</span>
        {description && <span className="ds-caption">{description}</span>}
      </div>
      {children}
    </div>
  );
}
