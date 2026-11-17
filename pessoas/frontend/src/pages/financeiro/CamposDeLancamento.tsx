import { Field, Input, Select } from "@/components/ui";
import type { ContaFinanceira, OpcoesFinanceiro, ProjetoFinanceiro } from "@/types/financeiro";
import {
  contasDoProjeto,
  ehPendente,
  type CamposDoLancamento,
} from "./modelo";

/**
 * Os campos do lançamento, compartilhados entre "Novo lançamento" e a edição
 * no painel lateral. Um só lugar para a regra de qual data aparece, qual
 * conta serve e de onde vêm as listas.
 *
 * Toda lista (status, categoria, fonte, forma de pagamento) vem de
 * `GET /opcoes`, nunca de constante aqui dentro: foi o defeito apontado na
 * revisão do PR #13, quando o formulário oferecia categoria que o banco não
 * tinha e o lançamento quebrava no servidor.
 */
export function CamposDeLancamento({
  campos,
  mudar,
  faltas,
  projetos,
  contas,
  opcoes,
  somenteLeitura = false,
  podeTrocarTipo = false,
  contaAtual,
}: {
  campos: CamposDoLancamento;
  mudar: (parcial: Partial<CamposDoLancamento>) => void;
  faltas: Set<keyof CamposDoLancamento>;
  projetos: ProjetoFinanceiro[];
  contas: ContaFinanceira[];
  opcoes: OpcoesFinanceiro | undefined;
  somenteLeitura?: boolean;
  podeTrocarTipo?: boolean;
  /** Conta já gravada no lançamento, para não sumir da lista na edição. */
  contaAtual?: number;
}) {
  const pendente = ehPendente(campos.status, opcoes);
  const projetoId = campos.projetoId === "" ? null : Number(campos.projetoId);
  const contasServem = contasDoProjeto(contas, projetoId, contaAtual);
  const categorias = opcoes?.categorias[campos.tipo] ?? [];
  const statusPossiveis = opcoes?.statusCadastro[campos.tipo] ?? [];

  const saida = campos.tipo === "saida";
  const rotuloData = pendente
    ? saida
      ? "Data de vencimento"
      : "Data prevista de recebimento"
    : saida
      ? "Data do pagamento"
      : "Data do recebimento";
  const rotuloForma = saida
    ? pendente
      ? "Forma de pagamento prevista"
      : "Forma de pagamento"
    : pendente
      ? "Forma de recebimento prevista"
      : "Forma de recebimento";

  /** Trocar o tipo zera o que é específico dele: categoria, status e forma. */
  function trocarTipo(tipo: "entrada" | "saida") {
    mudar({
      tipo,
      status: opcoes?.statusCadastro[tipo][0] ?? "",
      rubrica: "",
      formaPagamento: "",
      vencimentoISO: "",
    });
  }

  return (
    <div className="fin-form">
      {podeTrocarTipo && (
        <div className="fin-form__tipo" role="group" aria-label="Tipo de lançamento">
          <button
            type="button"
            className={saida ? "is-ativo" : ""}
            aria-pressed={saida}
            onClick={() => trocarTipo("saida")}
          >
            Saída
          </button>
          <button
            type="button"
            className={!saida ? "is-ativo" : ""}
            aria-pressed={!saida}
            onClick={() => trocarTipo("entrada")}
          >
            Entrada
          </button>
        </div>
      )}

      <div className="fin-form__grade">
        <Field label="Descrição" optional>
          {(c) => (
            <Input
              {...c}
              value={campos.descricao}
              disabled={somenteLeitura}
              onChange={(e) => mudar({ descricao: e.target.value })}
              placeholder={saida ? "Ex.: Materiais para oficina" : "Ex.: Doação para o projeto"}
            />
          )}
        </Field>

        <Field
          label="Valor (R$)"
          error={faltas.has("valorTexto") ? "Informe um valor maior que zero." : undefined}
        >
          {(c) => (
            <Input
              {...c}
              mono
              inputMode="decimal"
              value={campos.valorTexto}
              disabled={somenteLeitura}
              error={faltas.has("valorTexto")}
              onChange={(e) => mudar({ valorTexto: e.target.value.replace(/[^0-9,]/g, "") })}
              placeholder="0,00"
            />
          )}
        </Field>

        <Field
          label="Categoria"
          error={faltas.has("rubrica") ? "Selecione uma categoria." : undefined}
        >
          {(c) => (
            <Select
              {...c}
              value={campos.rubrica}
              disabled={somenteLeitura}
              error={faltas.has("rubrica")}
              onChange={(e) => mudar({ rubrica: e.target.value })}
            >
              <option value="">Selecione a categoria</option>
              {/* A categoria já gravada entra na lista mesmo se foi desativada
                  depois, senão editar outro campo trocaria a categoria sozinho. */}
              {[...new Set([...categorias, campos.rubrica].filter(Boolean))].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Projeto" optional>
          {(c) => (
            <Select
              {...c}
              value={campos.projetoId}
              disabled={somenteLeitura}
              onChange={(e) => mudar({ projetoId: e.target.value, contaFinanceiraId: "" })}
            >
              <option value="">Financeiro geral (sem projeto)</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Situação">
          {(c) => (
            <Select
              {...c}
              value={campos.status}
              disabled={somenteLeitura}
              onChange={(e) => mudar({ status: e.target.value })}
            >
              {[...new Set([...statusPossiveis, campos.status].filter(Boolean))].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label={rotuloData}
          error={
            faltas.has("dataISO") || faltas.has("vencimentoISO") ? "Informe a data." : undefined
          }
        >
          {(c) => (
            <Input
              {...c}
              type="date"
              value={(pendente ? campos.vencimentoISO : campos.dataISO) || ""}
              disabled={somenteLeitura}
              error={faltas.has("dataISO") || faltas.has("vencimentoISO")}
              onChange={(e) =>
                mudar(pendente ? { vencimentoISO: e.target.value } : { dataISO: e.target.value })
              }
            />
          )}
        </Field>

        <Field
          label="Fonte de recursos"
          error={faltas.has("fonteRecurso") ? "Selecione a fonte de recursos." : undefined}
        >
          {(c) => (
            <Select
              {...c}
              value={campos.fonteRecurso}
              disabled={somenteLeitura}
              error={faltas.has("fonteRecurso")}
              onChange={(e) => mudar({ fonteRecurso: e.target.value })}
            >
              <option value="">Selecione a fonte</option>
              {(opcoes?.fontesRecurso ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label={saida ? "Conta de saída" : "Conta de entrada"}
          error={
            faltas.has("contaFinanceiraId")
              ? contasServem.length === 0
                ? "Este projeto ainda não tem conta financeira."
                : "Selecione uma conta deste projeto."
              : undefined
          }
          help={
            contasServem.length > 0 && projetoId === null
              ? "Contas do financeiro geral."
              : undefined
          }
        >
          {(c) => (
            <Select
              {...c}
              value={campos.contaFinanceiraId}
              disabled={somenteLeitura}
              error={faltas.has("contaFinanceiraId")}
              onChange={(e) => mudar({ contaFinanceiraId: e.target.value })}
            >
              <option value="">Selecione a conta</option>
              {contasServem.map((conta) => (
                <option key={conta.id} value={conta.id}>
                  {conta.nome}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label={rotuloForma}
          error={faltas.has("formaPagamento") ? "Selecione a forma." : undefined}
        >
          {(c) => (
            <Select
              {...c}
              value={campos.formaPagamento}
              disabled={somenteLeitura}
              error={faltas.has("formaPagamento")}
              onChange={(e) => mudar({ formaPagamento: e.target.value })}
            >
              <option value="">Selecione a forma</option>
              {(opcoes?.formasPagamento ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label={saida ? "Fornecedor ou favorecido" : "Doador ou origem"} optional>
          {(c) => (
            <Input
              {...c}
              value={campos.contato}
              disabled={somenteLeitura}
              onChange={(e) => mudar({ contato: e.target.value })}
              placeholder={saida ? "Nome de quem recebeu" : "Nome de quem contribuiu"}
            />
          )}
        </Field>
      </div>

      <Field label="Observações" optional>
        {(c) => (
          <textarea
            {...c}
            className="ds-input fin-form__texto"
            rows={3}
            value={campos.observacoes}
            disabled={somenteLeitura}
            onChange={(e) => mudar({ observacoes: e.target.value })}
            placeholder="Detalhes úteis para a prestação de contas"
          />
        )}
      </Field>
    </div>
  );
}
