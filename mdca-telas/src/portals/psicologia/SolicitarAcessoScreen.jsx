import { useState } from "react";
import { Card } from "../../design-system/Card.jsx";
import { Button } from "../../design-system/Button.jsx";
import { PageHeader } from "../../design-system/PageHeader.jsx";
import { Field, Input, Select } from "../../design-system/Field.jsx";
import { Tag } from "../../design-system/Tag.jsx";
import { EmptyState } from "../../design-system/EmptyState.jsx";
import { PERFIS } from "../../data/seed.js";

export function SolicitarAcessoScreen({ usuario, solicitacoes, onSolicitar }) {
  const [acesso, setAcesso] = useState("financeiro");
  const [justificativa, setJustificativa] = useState("");
  const minhas = solicitacoes.filter((s) => s.email === usuario.email);
  const pendente = minhas.some((s) => s.status === "Pendente");

  return (
    <div className="ds-page" style={{ maxWidth: 720 }}>
      <PageHeader
        title="Solicitar acesso"
        subtitle="Psicologia · o pedido vai para a conta ADM superior"
      />
      <Card pad>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <p className="ds-body ds-text-secondary" style={{ margin: 0, maxWidth: 520 }}>
            Seu perfil dá acesso ao portal de psicologia. Para ver o portal financeiro
            ou o administrativo, a coordenação precisa aprovar.
          </p>
          <Field label="Portal">
            {({ id, ...aria }) => (
              <Select id={id} value={acesso} onChange={(e) => setAcesso(e.target.value)} {...aria}>
                <option value="financeiro">Financeiro</option>
                <option value="administrativo">Administrativo</option>
              </Select>
            )}
          </Field>
          <Field label="Justificativa" optional>
            {({ id, ...aria }) => (
              <Input
                id={id}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder="Ex.: preciso conferir gastos do projeto de acolhimento"
                {...aria}
              />
            )}
          </Field>
          <div>
            <Button
              variant="primario"
              icon="key"
              disabled={pendente}
              onClick={() => {
                onSolicitar(acesso, justificativa);
                setJustificativa("");
              }}
            >
              {pendente ? "Você já tem um pedido pendente" : "Enviar solicitação"}
            </Button>
          </div>
        </div>
      </Card>

      <div>
        <h2 className="ds-t3" style={{ margin: "0 0 var(--space-3)" }}>Meus pedidos</h2>
        <Card>
          {minhas.length === 0 ? (
            <EmptyState title="Você ainda não pediu acesso a outro portal." />
          ) : (
            minhas.map((s, i) => (
              <div
                key={s.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px var(--space-5)",
                  borderTop: i === 0 ? "none" : "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div className="ds-compact ds-text-primary">
                    Acesso {PERFIS[s.acesso]?.label || s.acesso}
                  </div>
                  <div className="ds-caption">
                    Pedido em {s.data}
                    {s.justificativa ? ` · ${s.justificativa}` : ""}
                  </div>
                </div>
                <Tag label={s.status} />
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
