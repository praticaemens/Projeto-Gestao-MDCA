import { useState } from "react";
import { Modal } from "../design-system/Modal.jsx";
import { Field, Input, Select } from "../design-system/Field.jsx";
import { RUBRICAS, STATUS_LANCAMENTO } from "../data/seed.js";
import { hoje } from "../lib/format.js";

/**
 * Modais de criação/edição. Todos usam Modal do design system.
 * Regras 7.2 e 13: rótulo em cima, verbo no infinitivo, erro
 * que diz o que fazer.
 */

export function NovoLancamentoModal({ projetos, projetoInicial, onCancel, onCreate }) {
  const [f, setF] = useState({
    descricao: "",
    tipo: "saida",
    valor: "",
    rubrica: RUBRICAS[0],
    status: "Pago",
    projetoId: projetoInicial?.id ? String(projetoInicial.id) : "",
  });
  const [erro, setErro] = useState(false);
  const valorNum = Number(String(f.valor).replace(",", "."));
  const valorInvalido = f.valor.trim() === "" || Number.isNaN(valorNum);

  function submit() {
    if (!f.descricao.trim() || valorInvalido || !f.projetoId) {
      setErro(true);
      return;
    }
    onCreate({
      id: Date.now(),
      data: hoje(),
      descricao: f.descricao.trim(),
      rubrica: f.rubrica,
      status: f.status,
      valor: f.tipo === "saida" ? -Math.abs(valorNum) : Math.abs(valorNum),
      projetoId: Number(f.projetoId),
    });
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal
      title="Novo lançamento"
      onCancel={onCancel}
      onConfirm={submit}
      confirmLabel="Registrar lançamento"
      variant="primario"
      size="large"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <Field
          label="Projeto"
          error={erro && !f.projetoId ? "Todo lançamento precisa estar vinculado a um projeto." : undefined}
        >
          {({ id, ...aria }) => (
            <Select id={id} value={f.projetoId} onChange={set("projetoId")} error={erro && !f.projetoId} {...aria}>
              <option value="">Selecione o projeto</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Descrição"
          error={erro && !f.descricao.trim() ? "Informe uma descrição." : undefined}
        >
          {({ id, ...aria }) => (
            <Input id={id} value={f.descricao} onChange={set("descricao")} placeholder="Ex.: Compra de material" error={erro && !f.descricao.trim()} {...aria} />
          )}
        </Field>
        <div style={{ display: "flex", gap: "var(--space-3)" }}>
          <Field label="Tipo">
            {({ id, ...aria }) => (
              <Select id={id} value={f.tipo} onChange={set("tipo")} {...aria}>
                <option value="saida">Gasto</option>
                <option value="entrada">Ganho</option>
              </Select>
            )}
          </Field>
          <Field label="Valor (R$)" error={erro && valorInvalido ? "Informe um valor." : undefined}>
            {({ id, ...aria }) => (
              <Input
                id={id}
                value={f.valor}
                mono
                onChange={(e) => setF({ ...f, valor: e.target.value.replace(/[^0-9,]/g, "") })}
                placeholder="0,00"
                inputMode="decimal"
                error={erro && valorInvalido}
                {...aria}
              />
            )}
          </Field>
        </div>
        <div style={{ display: "flex", gap: "var(--space-3)" }}>
          <Field label="Rubrica">
            {({ id, ...aria }) => (
              <Select id={id} value={f.rubrica} onChange={set("rubrica")} {...aria}>
                {RUBRICAS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Status">
            {({ id, ...aria }) => (
              <Select id={id} value={f.status} onChange={set("status")} {...aria}>
                {STATUS_LANCAMENTO.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export function NovaPessoaModal({ projetos, pessoa, onCancel, onSave }) {
  const [f, setF] = useState(
    pessoa || { nome: "", email: "", perfil: "psicologo", projetos: [] }
  );
  const [erro, setErro] = useState(false);

  function submit() {
    if (!f.nome.trim() || !f.email.trim()) {
      setErro(true);
      return;
    }
    onSave({
      ...f,
      id: f.id || Date.now(),
      nome: f.nome.trim(),
      email: f.email.trim(),
      senha: f.senha || "mdca",
      acessos: f.acessos || [f.perfil === "psicologo" ? "psicologia" : f.perfil],
    });
  }

  return (
    <Modal
      title={pessoa ? "Editar pessoa" : "Cadastrar pessoa"}
      onCancel={onCancel}
      onConfirm={submit}
      confirmLabel={pessoa ? "Salvar pessoa" : "Cadastrar pessoa"}
      variant="primario"
      size="large"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <Field label="Nome" error={erro && !f.nome.trim() ? "Informe o nome." : undefined}>
          {({ id, ...aria }) => (
            <Input id={id} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} error={erro && !f.nome.trim()} {...aria} />
          )}
        </Field>
        <Field label="E-mail" error={erro && !f.email.trim() ? "Informe o e-mail." : undefined}>
          {({ id, ...aria }) => (
            <Input
              id={id}
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              placeholder="pessoa@mdca.org.br"
              error={erro && !f.email.trim()}
              {...aria}
            />
          )}
        </Field>
        <Field label="Perfil de acesso">
          {({ id, ...aria }) => (
            <Select
              id={id}
              value={f.perfil}
              onChange={(e) =>
                setF({
                  ...f,
                  perfil: e.target.value,
                  acessos: [e.target.value === "psicologo" ? "psicologia" : e.target.value],
                })
              }
              {...aria}
            >
              <option value="financeiro">Financeiro</option>
              <option value="administrativo">Administrativo</option>
              <option value="psicologo">Psicólogo</option>
            </Select>
          )}
        </Field>
        <div className="ds-field">
          <label className="ds-field__label">
            Projetos relacionados <span className="ds-field__optional">(opcional)</span>
          </label>
          <div
            style={{
              border: "1px solid var(--border-strong)",
              borderRadius: "var(--radius-2)",
              padding: "var(--space-3)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2)",
            }}
          >
            {projetos.map((p) => (
              <label
                key={p.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2)",
                  cursor: "pointer",
                  fontSize: "var(--font-size-compact)",
                  color: "var(--text-secondary)",
                }}
              >
                <input
                  type="checkbox"
                  className="ds-check"
                  checked={f.projetos.includes(p.id)}
                  onChange={() =>
                    setF({
                      ...f,
                      projetos: f.projetos.includes(p.id)
                        ? f.projetos.filter((x) => x !== p.id)
                        : [...f.projetos, p.id],
                    })
                  }
                />
                {p.nome}
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function NovoProjetoModal({ onCancel, onCreate }) {
  const [nome, setNome] = useState("");
  const [coordenador, setCoordenador] = useState("");
  const [erro, setErro] = useState(false);
  return (
    <Modal
      title="Novo projeto"
      onCancel={onCancel}
      onConfirm={() => {
        if (!nome.trim()) { setErro(true); return; }
        onCreate({
          id: Date.now(),
          nome: nome.trim(),
          coordenador: coordenador.trim() || "A definir",
          status: "Em andamento",
          inicio: hoje(),
        });
      }}
      confirmLabel="Criar projeto"
      variant="primario"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <Field label="Nome do projeto" error={erro && !nome.trim() ? "Informe o nome." : undefined}>
          {({ id, ...aria }) => (
            <Input id={id} autoFocus value={nome} onChange={(e) => setNome(e.target.value)} error={erro && !nome.trim()} {...aria} />
          )}
        </Field>
        <Field label="Coordenação" optional>
          {({ id, ...aria }) => (
            <Input id={id} value={coordenador} onChange={(e) => setCoordenador(e.target.value)} {...aria} />
          )}
        </Field>
      </div>
    </Modal>
  );
}

export function NovoAtendimentoModal({ projetos, usuario, onCancel, onCreate }) {
  const [f, setF] = useState({ crianca: "", projetoId: "", tipo: "Individual", status: "Agendado" });
  const [erro, setErro] = useState(false);
  return (
    <Modal
      title="Registrar atendimento"
      onCancel={onCancel}
      variant="primario"
      confirmLabel="Registrar atendimento"
      onConfirm={() => {
        if (!f.crianca.trim() || !f.projetoId) { setErro(true); return; }
        onCreate({
          id: Date.now(),
          data: hoje(),
          crianca: f.crianca.trim(),
          psicologo: usuario.nome,
          projetoId: Number(f.projetoId),
          tipo: f.tipo,
          status: f.status,
        });
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <Field
          label="Criança ou adolescente"
          help="Use primeiro nome e iniciais em telas compartilháveis (regra 13)."
          error={erro && !f.crianca.trim() ? "Informe o primeiro nome e as iniciais." : undefined}
        >
          {({ id, ...aria }) => (
            <Input
              id={id}
              value={f.crianca}
              onChange={(e) => setF({ ...f, crianca: e.target.value })}
              placeholder="Ex.: Ana L. S."
              error={erro && !f.crianca.trim()}
              {...aria}
            />
          )}
        </Field>
        <Field label="Projeto" error={erro && !f.projetoId ? "Selecione o projeto." : undefined}>
          {({ id, ...aria }) => (
            <Select id={id} value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })} error={erro && !f.projetoId} {...aria}>
              <option value="">Selecione o projeto</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </Select>
          )}
        </Field>
        <div style={{ display: "flex", gap: "var(--space-3)" }}>
          <Field label="Tipo">
            {({ id, ...aria }) => (
              <Select id={id} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })} {...aria}>
                <option>Individual</option>
                <option>Familiar</option>
                <option>Grupo</option>
              </Select>
            )}
          </Field>
          <Field label="Status">
            {({ id, ...aria }) => (
              <Select id={id} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} {...aria}>
                <option>Agendado</option>
                <option>Concluído</option>
              </Select>
            )}
          </Field>
        </div>
      </div>
    </Modal>
  );
}
