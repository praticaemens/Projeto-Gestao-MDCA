import { useState } from "react";
import { LogoLetreiro, LogoMonograma } from "../design-system/Logo.jsx";
import { Button } from "../design-system/Button.jsx";
import { Field, Input } from "../design-system/Field.jsx";
import { PerfilTag } from "../design-system/Tag.jsx";
import { ErrorBanner } from "../design-system/EmptyState.jsx";
import { Icon } from "../design-system/Icon.jsx";

/**
 * Login. Cada portal exige a conta correspondente (regra 8:
 * "a barra lateral mostra somente o que o perfil pode acessar").
 *
 * Tom (regra 13): mensagens diretas, sem exclamação nem emoji.
 */
export function LoginScreen({ contas, onLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(null);

  function entrar(e) {
    e.preventDefault();
    const conta = contas.find(
      (c) => c.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!conta) {
      setErro("Não encontramos uma conta com este e-mail.");
      return;
    }
    if (conta.senha !== senha) {
      setErro("Senha incorreta. Confira e tente novamente.");
      return;
    }
    setErro(null);
    onLogin(conta);
  }

  return (
    <div className="ds-login">
      <div className="ds-login__inner">
        <div className="ds-login__badge">
          <LogoMonograma size={56} />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 20, color: "var(--text-primary)" }}>
              MDCA
            </div>
            <div className="ds-compact ds-text-secondary" style={{ marginTop: 4 }}>
              Cada portal exige a conta correspondente
            </div>
          </div>
        </div>

        <div
          className="ds-card ds-card--pad"
          style={{ width: "100%" }}
        >
          {mode === "login" && (
            <form onSubmit={entrar} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              {erro && <ErrorBanner message={erro} onRetry={() => setErro(null)} />}
              <Field label="E-mail">
                {({ id, ...aria }) => (
                  <Input
                    id={id}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@mdca.org.br"
                    error={!!erro}
                    {...aria}
                  />
                )}
              </Field>
              <Field label="Senha">
                {({ id, ...aria }) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="••••••••"
                    error={!!erro}
                    {...aria}
                  />
                )}
              </Field>
              <Button variant="primario" type="submit" full>
                Entrar
              </Button>
              <button
                type="button"
                onClick={() => setMode("recover")}
                className="ds-link-btn"
                style={{ alignSelf: "center" }}
              >
                Esqueci minha senha
              </button>
            </form>
          )}
          {mode === "recover" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <p className="ds-compact ds-text-secondary" style={{ margin: 0 }}>
                Informe seu e-mail para receber o link de redefinição.
              </p>
              <Field label="E-mail">
                {({ id, ...aria }) => (
                  <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} {...aria} />
                )}
              </Field>
              <Button variant="primario" full onClick={() => setMode("sent")}>
                Enviar link de recuperação
              </Button>
              <button type="button" onClick={() => setMode("login")} className="ds-link-btn" style={{ alignSelf: "center" }}>
                Voltar para o login
              </button>
            </div>
          )}
          {mode === "sent" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", alignItems: "center", textAlign: "center" }}>
              <Icon name="check-circle" size={28} weight="fill" style={{ color: "var(--accent-primary)" }} />
              <p className="ds-body ds-text-secondary" style={{ margin: 0 }}>
                Se o e-mail estiver cadastrado, o link chega em instantes.
              </p>
              <Button variant="secundario" full onClick={() => setMode("login")}>
                Voltar para o login
              </Button>
            </div>
          )}
        </div>

        <div className="ds-card ds-card--pad" style={{ width: "100%" }}>
          <div className="ds-label" style={{ marginBottom: "var(--space-3)" }}>
            Contas para teste · senha mdca
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {contas.slice(0, 3).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setEmail(c.email);
                  setSenha("mdca");
                  setErro(null);
                  setMode("login");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "var(--space-3)",
                  padding: "8px 10px",
                  borderRadius: "var(--radius-2)",
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-canvas)",
                  cursor: "pointer",
                  textAlign: "left",
                  color: "var(--text-secondary)",
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--font-size-compact)",
                }}
              >
                <span>{c.email}</span>
                <PerfilTag perfil={c.perfil} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
