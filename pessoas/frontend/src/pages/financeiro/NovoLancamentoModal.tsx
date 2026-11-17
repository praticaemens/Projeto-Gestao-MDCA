import { useState } from "react";
import { Modal } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { ErroDaApi } from "@/types/api";
import type { ContaFinanceira, OpcoesFinanceiro, ProjetoFinanceiro } from "@/types/financeiro";
import { useAnexarComprovante, useCriarLancamento } from "@/api/financeiro";
import { CamposDeLancamento } from "./CamposDeLancamento";
import { CampoComprovante } from "./CampoComprovante";
import { corpoDoLancamento, faltando, type CamposDoLancamento } from "./modelo";

/** Hoje local em ISO. `toISOString()` daria o dia de ontem à noite, em UTC. */
function hojeISO(): string {
  const agora = new Date();
  const fuso = agora.getTimezoneOffset() * 60_000;
  return new Date(agora.getTime() - fuso).toISOString().slice(0, 10);
}

function iniciais(opcoes: OpcoesFinanceiro | undefined): CamposDoLancamento {
  return {
    tipo: "saida",
    status: opcoes?.statusCadastro.saida[0] ?? "",
    descricao: "",
    valorTexto: "",
    rubrica: "",
    dataISO: hojeISO(),
    vencimentoISO: "",
    projetoId: "",
    fonteRecurso: "",
    contaFinanceiraId: "",
    contato: "",
    formaPagamento: "",
    observacoes: "",
  };
}

/**
 * Registrar lançamento.
 *
 * O comprovante vai em DUAS chamadas: o lançamento grava primeiro (POST), o
 * arquivo depois (PUT .../comprovante). Se a segunda falhar, a primeira
 * continua valendo — o lançamento existe, só ficou sem anexo. O aviso diz
 * isso com todas as letras, porque o contrário (sumir o lançamento) é pior e
 * porque ficar calado faria a pessoa lançar de novo e duplicar.
 */
export function NovoLancamentoModal({
  projetos,
  contas,
  opcoes,
  onFechar,
}: {
  projetos: ProjetoFinanceiro[];
  contas: ContaFinanceira[];
  opcoes: OpcoesFinanceiro | undefined;
  onFechar: () => void;
}) {
  const avisar = useAviso();
  const criar = useCriarLancamento();
  const anexar = useAnexarComprovante();
  const [campos, setCampos] = useState<CamposDoLancamento>(() => iniciais(opcoes));
  const [comprovante, setComprovante] = useState<File | null>(null);
  const [tentou, setTentou] = useState(false);

  const faltas = faltando(campos, contas, opcoes);
  const mostrar = tentou ? faltas : new Set<keyof CamposDoLancamento>();
  const salvando = criar.isPending || anexar.isPending;

  async function registrar() {
    if (faltas.size > 0) {
      setTentou(true);
      return;
    }
    try {
      const salvo = await criar.mutateAsync(corpoDoLancamento(campos, opcoes));
      if (comprovante) {
        try {
          await anexar.mutateAsync({ id: salvo.id, arquivo: comprovante });
        } catch {
          avisar("Lançamento registrado, mas o comprovante não subiu. Anexe pela edição.", "erro");
          onFechar();
          return;
        }
      }
      avisar("Lançamento registrado.");
      onFechar();
    } catch (e) {
      avisar(
        e instanceof ErroDaApi && e.semPermissao
          ? "Você não tem permissão para lançar."
          : "Não foi possível registrar. Tente de novo.",
        "erro",
      );
    }
  }

  return (
    <Modal
      title="Novo lançamento financeiro"
      confirmLabel={salvando ? "Registrando…" : "Registrar lançamento"}
      variant="primario"
      width={700}
      confirmDisabled={salvando}
      onCancel={onFechar}
      onConfirm={() => void registrar()}
    >
      <CamposDeLancamento
        campos={campos}
        mudar={(parcial) => setCampos((atual) => ({ ...atual, ...parcial }))}
        faltas={mostrar}
        projetos={projetos}
        contas={contas}
        opcoes={opcoes}
        podeTrocarTipo
      />
      <CampoComprovante arquivo={comprovante} aoEscolher={setComprovante} />
    </Modal>
  );
}
