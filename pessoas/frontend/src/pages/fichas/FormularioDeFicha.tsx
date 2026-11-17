import { useState, type FormEvent } from "react";
import { Button, Card, ErrorBanner, Field, Input, Select } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useCriarFicha } from "@/api/fichas";
import { ErroDaApi } from "@/types/api";
import type { Crianca } from "@/types/crianca";
import type { Projeto } from "@/types/projeto";
import type { Usuario } from "@/types/usuario";
import { chaveDaCelula, type Campo, type ModeloDeFicha } from "./modelos";

type Valores = Record<string, unknown>;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function vazio(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.values(v as Record<string, string>).every((x) => !x);
  return false;
}

/** Validação básica: obrigatório, data válida e número. O backend confere de novo. */
export function validarCampos(modelo: ModeloDeFicha, valores: Valores): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const secao of modelo.secoes) {
    for (const c of secao.campos) {
      const v = valores[c.k];
      if (c.obrigatorio && vazio(v)) {
        erros[c.k] = "Preencha este campo.";
      } else if (c.tipo === "data" && !vazio(v)) {
        if (typeof v !== "string" || !DATA_ISO.test(v) || Number.isNaN(Date.parse(v))) {
          erros[c.k] = "Informe uma data válida.";
        }
      } else if (c.tipo === "numero" && !vazio(v) && !(Number(v) >= 0)) {
        erros[c.k] = "Informe um número, sem sinal negativo.";
      }
    }
  }
  return erros;
}

/** Só vai para a API o que foi preenchido; número vai como número. */
export function montarValores(modelo: ModeloDeFicha, valores: Valores): Valores {
  const saida: Valores = {};
  for (const secao of modelo.secoes) {
    for (const c of secao.campos) {
      const v = valores[c.k];
      if (vazio(v)) continue;
      saida[c.k] = c.tipo === "numero" ? Number(v) : v;
    }
  }
  return saida;
}

function CampoDeFormulario({
  campo,
  valor,
  erro,
  aoMudar,
}: {
  campo: Campo;
  valor: unknown;
  erro?: string;
  aoMudar: (v: unknown) => void;
}) {
  const classe = `fichas-campo fichas-campo--${campo.w}`;
  const rotulo = campo.label;
  const opcional = !campo.obrigatorio;

  if (campo.tipo === "opcao") {
    return (
      <fieldset className={`${classe} fichas-grupo`}>
        <legend className="ds-field__label">{rotulo}</legend>
        <div className="fichas-opcoes">
          {campo.opcoes.map((o) => (
            <label key={o} className="fichas-opcao">
              <input type="radio" name={campo.k} checked={valor === o} onChange={() => aoMudar(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (campo.tipo === "multi") {
    const marcados = Array.isArray(valor) ? (valor as string[]) : [];
    return (
      <fieldset className={`${classe} fichas-grupo`}>
        <legend className="ds-field__label">{rotulo}</legend>
        <div className="fichas-opcoes">
          {campo.opcoes.map((o) => (
            <label key={o} className="fichas-opcao">
              <input
                type="checkbox"
                checked={marcados.includes(o)}
                onChange={(e) => aoMudar(e.target.checked ? [...marcados, o] : marcados.filter((x) => x !== o))}
              />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (campo.tipo === "grade") {
    const celulas = (valor && typeof valor === "object" ? valor : {}) as Record<string, string>;
    return (
      <fieldset className={`${classe} fichas-grupo`}>
        <legend className="ds-field__label">{rotulo}</legend>
        <div className="fichas-grade" style={{ gridTemplateColumns: `auto repeat(${campo.colunas.length}, 1fr)` }}>
          <span />
          {campo.colunas.map((col) => (
            <span key={col} className="ds-caption ds-text-secondary">
              {col}
            </span>
          ))}
          {campo.linhas.map((linha) => (
            <GradeLinha key={linha} campo={campo} linha={linha} celulas={celulas} aoMudar={aoMudar} />
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <div className={classe}>
      <Field label={rotulo} optional={opcional} error={erro}>
        {(p) =>
          campo.tipo === "area" ? (
            <textarea
              className="ds-input"
              rows={campo.linhas}
              value={typeof valor === "string" ? valor : ""}
              onChange={(e) => aoMudar(e.target.value)}
              {...p}
            />
          ) : (
            <Input
              type={campo.tipo === "texto" ? "text" : campo.tipo === "numero" ? "number" : "date"}
              min={campo.tipo === "numero" ? 0 : undefined}
              value={typeof valor === "string" || typeof valor === "number" ? valor : ""}
              onChange={(e) => aoMudar(e.target.value)}
              error={!!erro}
              {...p}
            />
          )
        }
      </Field>
    </div>
  );
}

function GradeLinha({
  campo,
  linha,
  celulas,
  aoMudar,
}: {
  campo: Extract<Campo, { tipo: "grade" }>;
  linha: string;
  celulas: Record<string, string>;
  aoMudar: (v: unknown) => void;
}) {
  return (
    <>
      <span className="ds-caption">{linha}</span>
      {campo.colunas.map((col) => {
        const chave = chaveDaCelula(linha, col);
        return (
          <Input
            key={chave}
            aria-label={`${campo.label}: ${linha}, ${col}`}
            value={celulas[chave] ?? ""}
            onChange={(e) => aoMudar({ ...celulas, [chave]: e.target.value })}
          />
        );
      })}
    </>
  );
}

interface Props {
  modelo: ModeloDeFicha;
  criancas: Crianca[];
  projetos: Projeto[];
  /** Só vem preenchido para quem pode ver a equipe. */
  pessoas: Usuario[];
  criancaInicial?: number;
  projetoInicial?: number;
  pessoaInicial?: number;
  onCancelar: () => void;
  onSalvo: () => void;
}

export function FormularioDeFicha({
  modelo,
  criancas,
  projetos,
  pessoas,
  criancaInicial,
  projetoInicial,
  pessoaInicial,
  onCancelar,
  onSalvo,
}: Props) {
  const criar = useCriarFicha();
  const avisar = useAviso();
  const [valores, setValores] = useState<Valores>({});
  const [projetoId, setProjetoId] = useState(
    modelo.alvo === "projeto" && projetoInicial !== undefined ? String(projetoInicial) : "",
  );
  const [alvos, setAlvos] = useState<number[]>(
    modelo.alvo === "crianca" && criancaInicial !== undefined
      ? [criancaInicial]
      : modelo.alvo === "pessoa" && pessoaInicial !== undefined
        ? [pessoaInicial]
        : [],
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [semAcesso, setSemAcesso] = useState(false);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const novos = validarCampos(modelo, valores);
    if (modelo.alvo === "projeto" && !projetoId) novos.dono = "Escolha o projeto da ficha.";
    if (modelo.alvo !== "projeto" && alvos.length === 0) {
      novos.dono = modelo.alvo === "crianca" ? "Escolha ao menos uma criança." : "Escolha a pessoa da ficha.";
    }
    setErros(novos);
    if (Object.keys(novos).length > 0) return;

    criar.mutate(
      {
        modelo: modelo.chave,
        projetoId: modelo.alvo === "projeto" ? Number(projetoId) : undefined,
        alvos: modelo.alvo === "projeto" ? [] : alvos,
        valores: montarValores(modelo, valores),
      },
      {
        onSuccess: () => {
          avisar("Ficha salva.");
          onSalvo();
        },
        onError: (erro) => {
          if (erro instanceof ErroDaApi && erro.semPermissao) setSemAcesso(true);
          else avisar("Não foi possível salvar a ficha. Confira os campos e tente de novo.", "erro");
        },
      },
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="fichas-form">
      <p className="ds-body ds-text-secondary">{modelo.descricao}</p>
      {modelo.alvo === "projeto" && (
        <p className="ds-caption ds-text-secondary">
          Conteúdo psicossocial (RN08): depois de salva, só a psicologia consegue ler esta ficha. Ela não pode ser
          editada nem excluída; para corrigir, preencha uma nova.
        </p>
      )}
      {semAcesso && <ErrorBanner message="Você não tem acesso para preencher esta ficha (sem acesso a esta ficha)." />}

      <Card pad>
        <h2 className="ds-t2">
          {modelo.alvo === "projeto" ? "Projeto" : modelo.alvo === "crianca" ? "Criança" : "Pessoa"}
        </h2>
        {modelo.alvo === "projeto" && (
          <Field label="Projeto" error={erros.dono}>
            {(p) => (
              <Select value={projetoId} onChange={(e) => setProjetoId(e.target.value)} error={!!erros.dono} {...p}>
                <option value="">Selecione</option>
                {projetos.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.nome}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {modelo.alvo === "pessoa" && (
          <Field label="Pessoa" error={erros.dono}>
            {(p) => (
              <Select
                value={alvos[0] ?? ""}
                onChange={(e) => setAlvos(e.target.value ? [Number(e.target.value)] : [])}
                error={!!erros.dono}
                {...p}
              >
                <option value="">Selecione</option>
                {pessoas.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {modelo.alvo === "crianca" && (
          <fieldset className="fichas-grupo">
            <legend className="ds-field__label">Crianças</legend>
            <div className="fichas-opcoes">
              {criancas.map((c) => (
                <label key={c.id} className="fichas-opcao">
                  <input
                    type="checkbox"
                    checked={alvos.includes(c.id)}
                    onChange={(e) => setAlvos(e.target.checked ? [...alvos, c.id] : alvos.filter((x) => x !== c.id))}
                  />
                  {c.nome}
                </label>
              ))}
            </div>
            {erros.dono && (
              <span className="ds-field__error" role="alert">
                {erros.dono}
              </span>
            )}
          </fieldset>
        )}
      </Card>

      {modelo.secoes.map((secao) => (
        <Card key={secao.titulo} pad>
          <h2 className="ds-t2">{secao.titulo}</h2>
          <div className="fichas-grid">
            {secao.campos.map((c) => (
              <CampoDeFormulario
                key={c.k}
                campo={c}
                valor={valores[c.k]}
                erro={erros[c.k]}
                aoMudar={(v) => setValores((atual) => ({ ...atual, [c.k]: v }))}
              />
            ))}
          </div>
        </Card>
      ))}

      <div className="ds-page__actions">
        <Button variant="secundario" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={criar.isPending}>
          Salvar ficha
        </Button>
      </div>
    </form>
  );
}
