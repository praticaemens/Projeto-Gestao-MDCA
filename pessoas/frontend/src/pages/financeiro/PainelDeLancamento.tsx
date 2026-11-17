import { useState } from "react";
import { Button, IconButton, Modal } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { ErroDaApi } from "@/types/api";
import type {
  ContaFinanceira,
  Lancamento,
  OpcoesFinanceiro,
  ProjetoFinanceiro,
} from "@/types/financeiro";
import {
  baixarComprovante,
  useAnexarComprovante,
  useEditarLancamento,
  useExcluirLancamento,
  useRemoverComprovante,
} from "@/api/financeiro";
import { CamposDeLancamento } from "./CamposDeLancamento";
import { CampoComprovante } from "./CampoComprovante";
import { camposDoLancamento, faltando, mudancas, type CamposDoLancamento } from "./modelo";
import { emReais } from "./formatar";

/**
 * Painel lateral do lançamento: ver e, para quem pode, editar.
 *
 * Quem não tem `lancar` abre o mesmo painel em leitura — ver o detalhe não é
 * privilégio de quem escreve, e esconder o painel faria a coluna de valor
 * virar a única informação disponível. Quem autoriza é o backend; isto aqui
 * só evita oferecer um botão que daria 403.
 */
export function PainelDeLancamento({
  lancamento,
  projetos,
  contas,
  opcoes,
  podeEditar,
  onFechar,
}: {
  lancamento: Lancamento;
  projetos: ProjetoFinanceiro[];
  contas: ContaFinanceira[];
  opcoes: OpcoesFinanceiro | undefined;
  podeEditar: boolean;
  onFechar: () => void;
}) {
  const avisar = useAviso();
  const editar = useEditarLancamento();
  const anexar = useAnexarComprovante();
  const removerAnexo = useRemoverComprovante();
  const excluir = useExcluirLancamento();

  const originais = camposDoLancamento(lancamento);
  const [campos, setCampos] = useState<CamposDoLancamento>(originais);
  const [novoComprovante, setNovoComprovante] = useState<File | null>(null);
  const [tentou, setTentou] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  const faltas = faltando(campos, contas, opcoes, lancamento.contaFinanceiraId);
  const mostrar = tentou ? faltas : new Set<keyof CamposDoLancamento>();
  const ocupado =
    editar.isPending || anexar.isPending || removerAnexo.isPending || excluir.isPending;

  async function salvar() {
    if (faltas.size > 0) {
      setTentou(true);
      return;
    }
    const diff = mudancas(originais, campos, opcoes);
    try {
      if (Object.keys(diff).length > 0) {
        await editar.mutateAsync({ id: lancamento.id, mudancas: diff });
      }
      if (novoComprovante) {
        await anexar.mutateAsync({ id: lancamento.id, arquivo: novoComprovante });
      }
      avisar("Lançamento atualizado.");
      onFechar();
    } catch (e) {
      avisar(
        e instanceof ErroDaApi && e.semPermissao
          ? "Você não tem permissão para editar."
          : "Não foi possível salvar. Tente de novo.",
        "erro",
      );
    }
  }

  async function baixar() {
    if (!lancamento.comprovante) return;
    try {
      await baixarComprovante(lancamento.id, lancamento.comprovante.nome);
    } catch {
      avisar("Não foi possível baixar o comprovante.", "erro");
    }
  }

  return (
    <>
      <div className="ds-panel" role="dialog" aria-modal="true" aria-label="Lançamento">
        <div className="ds-panel__head">
          <div>
            <h2 className="ds-t2">{lancamento.descricao}</h2>
            <p className="ds-body ds-text-secondary">
              {emReais(lancamento.valor)} · {lancamento.conta}
            </p>
          </div>
          <IconButton icon="x" label="Fechar" onClick={onFechar} />
        </div>

        <div className="ds-panel__body">
          <CamposDeLancamento
            campos={campos}
            mudar={(parcial) => setCampos((atual) => ({ ...atual, ...parcial }))}
            faltas={mostrar}
            projetos={projetos}
            contas={contas}
            opcoes={opcoes}
            somenteLeitura={!podeEditar}
            contaAtual={lancamento.contaFinanceiraId}
          />

          <CampoComprovante
            arquivo={novoComprovante}
            aoEscolher={setNovoComprovante}
            desabilitado={!podeEditar}
          >
            {lancamento.comprovante && (
              <div className="fin-comprovante__atual">
                <button type="button" className="ds-link-btn" onClick={() => void baixar()}>
                  {lancamento.comprovante.nome} · baixar
                </button>
                {podeEditar && (
                  <button
                    type="button"
                    className="ds-link-btn ds-link-btn--destrutivo"
                    onClick={() =>
                      removerAnexo.mutate(lancamento.id, {
                        onSuccess: () => avisar("Comprovante removido."),
                        onError: () => avisar("Não foi possível remover.", "erro"),
                      })
                    }
                  >
                    Remover
                  </button>
                )}
              </div>
            )}
          </CampoComprovante>
        </div>

        {podeEditar && (
          <div className="ds-panel__foot">
            <Button variant="destrutivo" onClick={() => setConfirmandoExclusao(true)}>
              Excluir
            </Button>
            <Button variant="primario" disabled={ocupado} onClick={() => void salvar()}>
              {ocupado ? "Salvando…" : "Salvar alteração"}
            </Button>
          </div>
        )}
      </div>

      {confirmandoExclusao && (
        <Modal
          title="Excluir lançamento?"
          message={`"${lancamento.descricao}" sai da listagem e dos totais. O registro fica no histórico e a tesouraria pode restaurá-lo.`}
          confirmLabel="Excluir"
          onCancel={() => setConfirmandoExclusao(false)}
          onConfirm={() =>
            excluir.mutate(lancamento.id, {
              onSuccess: () => {
                avisar("Lançamento excluído.");
                onFechar();
              },
              onError: () => avisar("Não foi possível excluir.", "erro"),
            })
          }
        />
      )}
    </>
  );
}
